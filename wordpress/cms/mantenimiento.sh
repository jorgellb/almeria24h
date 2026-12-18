#!/bin/bash
# Rutina semanal del gestor (auditoría de seguridad del 18-dic-2026, hallazgo 7).
#
# El escritorio de WordPress no instala ni actualiza nada (DISALLOW_FILE_MODS, en
# almanzora-astro/inc/seguridad.php): una sesión robada no puede subir un plugin. Las
# actualizaciones las hace esto, con wp-cli, que no está sujeto a esa regla:
#   1. versiones menores del núcleo (las de seguridad), plugins, temas y traducciones;
#   2. que los ficheros del núcleo y de los plugins públicos son los publicados;
#   3. que el gestor sigue contestando y no hay errores graves de PHP.
# Si ha cambiado algo o falla algo, manda un resumen a la dirección de administración
# de WordPress (Ajustes → Generales), por el mismo correo que el resto del gestor.
# Todo queda además en el diario: journalctl -u almanzora-mantenimiento.
#
# La lanza el temporizador almanzora-mantenimiento.timer (docs/servidor-nuevo.md).
# wordpress/cms/desplegar.sh la deja en /root/migracion-almanzora/. A mano:
#   bash /root/migracion-almanzora/mantenimiento.sh
set -uo pipefail
WP=/root/migracion-almanzora/wp.sh
C=$(docker ps --format '{{.Names}}' | grep -E '^wordpress-[a-z0-9]{24}$' || true)
[ "$(wc -w <<< "$C")" = 1 ] || { echo "No hay un único contenedor wordpress-<uuid> en marcha: ${C:-ninguno}" >&2; exit 1; }

# No a la vez que el motor SEO, que exporta el gestor con wp-cli.
exec 9> /run/seo-motor.lock
flock -w 1800 9 || { echo "El motor SEO lleva media hora ocupado: se deja para la próxima" >&2; exit 1; }

INFORME=$(mktemp)
trap 'rm -f "$INFORME"' EXIT
FALLOS=0
apunta() { printf '%s\n' "$*" | tee -a "$INFORME"; }
falla() { FALLOS=$((FALLOS + 1)); apunta "FALLA: $*"; }
versiones() {
  bash "$WP" core version
  bash "$WP" plugin list --fields=name,version --format=csv | tail -n +2
  bash "$WP" theme list --fields=name,version --format=csv | tail -n +2
}

ANTES=$(versiones) || falla "no se han podido leer las versiones"
EMPIEZA=$(date -u +%Y-%m-%dT%H:%M:%SZ)

for orden in "core update --minor" "core update-db" "plugin update --all" "theme update --all" \
  "language core update" "language plugin update --all" "language theme update --all"; do
  # shellcheck disable=SC2086 # la orden va en trozos a propósito
  salida=$(bash "$WP" $orden 2>&1) || falla "wp $orden: $(tail -3 <<< "$salida")"
done

DESPUES=$(versiones) || falla "no se han podido leer las versiones después"
CAMBIOS=$(diff <(sort <<< "$ANTES") <(sort <<< "$DESPUES") | grep '^[<>]' || true)
if [ -n "$CAMBIOS" ]; then
  apunta "Versiones (< antes, > después; para volver a una: wp.sh plugin install NOMBRE --version=X --force):"
  apunta "$CAMBIOS"
fi

salida=$(bash "$WP" core verify-checksums 2>&1) || falla "el núcleo no coincide con el publicado: $(tail -5 <<< "$salida")"
# Los plugins propios y los de pago no tienen sumas publicadas: se saltan solos.
salida=$(bash "$WP" plugin verify-checksums --all 2>&1) || falla "algún plugin no coincide con el publicado: $(tail -8 <<< "$salida")"

for _ in 1 2 3 4 5 6; do
  CODIGO=$(docker exec "$C" curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/wp-json/almanzora/v1/menu)
  [ "$CODIGO" = 200 ] && break
  sleep 10
done
[ "$CODIGO" = 200 ] || falla "el gestor no contesta bien a la web: /wp-json/almanzora/v1/menu da $CODIGO"
GRAVES=$(docker logs --since "$EMPIEZA" "$C" 2>&1 | grep -c "PHP Fatal" || true)
[ "$GRAVES" = 0 ] || falla "$GRAVES errores graves de PHP desde que empezó la rutina (docker logs del gestor)"

if [ -z "$CAMBIOS" ] && [ "$FALLOS" = 0 ]; then
  echo "Todo al día y verificado; sin cambios, no se manda correo"
  exit 0
fi
ASUNTO="Mantenimiento semanal del gestor: $([ "$FALLOS" = 0 ] && echo 'actualizado y verificado' || echo "$FALLOS problemas")"
# El texto viaja por la entrada estándar de wp eval-file, nunca como argumento. El asunto
# lo escribe esta rutina (sin comillas); el informe va tal cual en un nowdoc.
{
  printf '<?php\n$texto = <<<'"'"'INFORME_DEL_MANTENIMIENTO'"'"'\n'
  printf 'Rutina semanal del gestor de Actualidad Almanzora (%s).\n\n' "$(date '+%d-%m-%Y %H:%M')"
  cat "$INFORME"
  printf '\nINFORME_DEL_MANTENIMIENTO;\n'
  printf '$ok = wp_mail(get_option("admin_email"), "%s", $texto);\n' "$ASUNTO"
  printf 'echo $ok ? "correo enviado\\n" : "el correo no ha salido\\n";\n'
} | bash "$WP" eval-file - || falla "no se ha podido mandar el resumen"
exit $((FALLOS > 0))
