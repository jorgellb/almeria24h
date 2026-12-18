#!/bin/bash
# Despliega el plugin, el tema y la configuración en el gestor (cms).
# Uso, desde cualquier carpeta del repo: wordpress/cms/desplegar.sh
# SERVIDOR es la entrada SSH (por defecto `almanzora`, el definitivo).
# Sustituye las carpetas del plugin y del tema dentro del contenedor, comprueba
# la sintaxis de todo el PHP antes de cambiar nada, pone al día la configuración de Apache
# y aplica configurar.php con wp-cli.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
SERVIDOR=${SERVIDOR:-almanzora}
VERSION=$(git rev-parse --short HEAD)$([ -z "$(git status --porcelain -- wordpress)" ] || echo '+cambios')

# El código viaja por la entrada estándar; las órdenes, como argumento de ssh.
REMOTO=$(cat <<'FIN'
set -euo pipefail
# El contenedor del gestor, sin atarse a un servidor: Coolify lo llama wordpress-<uuid del servicio>.
C=$(docker ps --format '{{.Names}}' | grep -E '^wordpress-[a-z0-9]{24}$' || true)
[ "$(wc -w <<< "$C")" = 1 ] || { echo "No hay un único contenedor wordpress-<uuid> en marcha: ${C:-ninguno}" >&2; exit 1; }
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
tar xzf - -C "$D"
install -D -m 700 "$D/cms/wp.sh" /root/migracion-almanzora/wp.sh
install -D -m 700 "$D/cms/mantenimiento.sh" /root/migracion-almanzora/mantenimiento.sh
# La rutina semanal (actualizaciones y verificación): sus unidades, solo si cambian.
RECARGAR=no
for u in almanzora-mantenimiento.service almanzora-mantenimiento.timer; do
  cmp -s "$D/cms/systemd/$u" "/etc/systemd/system/$u" || { install -m 644 "$D/cms/systemd/$u" "/etc/systemd/system/$u"; RECARGAR=si; }
done
[ "$RECARGAR" = no ] || { systemctl daemon-reload; systemctl enable --now almanzora-mantenimiento.timer > /dev/null 2>&1; }
PARTES="plugins/almanzora-astro:almanzora-astro themes/almanzora-sin-cabeza:almanzora-sin-cabeza"
# Primero se copian y se comprueban las dos partes; solo si todo compila se sustituyen.
for parte in $PARTES; do
  destino=/var/www/html/wp-content/${parte%%:*}
  docker exec "$C" rm -rf "$destino.nuevo"
  docker cp "$D/${parte##*:}" "$C:$destino.nuevo"
  docker exec "$C" sh -c "chown -R 33:33 '$destino.nuevo'; for f in \$(find '$destino.nuevo' -name '*.php'); do salida=\$(php -l \"\$f\" 2>&1) || { echo \"\$salida\"; exit 1; }; done"
done
for parte in $PARTES; do
  destino=/var/www/html/wp-content/${parte%%:*}
  docker exec "$C" sh -c "rm -rf '$destino.viejo'; if [ -d '$destino' ]; then mv '$destino' '$destino.viejo'; fi; mv '$destino.nuevo' '$destino'; rm -rf '$destino.viejo'"
done
# El cargador de WP Cerber no carga nada (el plugin no existe en ninguna parte) y se quita.
docker exec "$C" rm -f /var/www/html/wp-content/mu-plugins/aaa-wp-cerber.php
# El candado de Access, antes que ningún plugin: el cargador obligatorio, comprobado y en su sitio.
docker exec "$C" mkdir -p /var/www/html/wp-content/mu-plugins
docker cp "$D/cms/mu-plugins/000-almanzora-acceso.php" "$C:/var/www/html/wp-content/mu-plugins/000-almanzora-acceso.php.nuevo"
docker exec "$C" sh -c "cd /var/www/html/wp-content/mu-plugins && php -l 000-almanzora-acceso.php.nuevo > /dev/null && chown 33:33 000-almanzora-acceso.php.nuevo && mv 000-almanzora-acceso.php.nuevo 000-almanzora-acceso.php"
# Apache: IP del visitante, audios y lo que no se sirve nunca. El fichero está montado suelto:
# se escribe encima (con mv, el contenedor seguiría viendo el viejo) y se recarga sin cortar.
# Coolify guarda su copia y es la que pone al redesplegar el servicio: se le da la nueva.
CONF=/etc/apache2/conf-enabled/zz-almanzora-audios.conf
FUERA=$(docker inspect "$C" --format "{{range .Mounts}}{{if eq .Destination \"$CONF\"}}{{.Source}}{{end}}{{end}}")
[ -n "$FUERA" ] || { echo "El servicio no monta $CONF (ver compose.yaml)" >&2; exit 1; }
if ! cmp -s "$D/cms/apache/zz-almanzora-audios.conf" "$FUERA"; then
  cp "$FUERA" "$D/antes.conf"
  cat "$D/cms/apache/zz-almanzora-audios.conf" > "$FUERA"
  if ! docker exec "$C" apache2ctl -t 2> "$D/apache.txt"; then
    cat "$D/antes.conf" > "$FUERA"; cat "$D/apache.txt" >&2; exit 1
  fi
fi
# Recarga, copia en Coolify y comprobación van en todos los despliegues: si uno se quedó a
# medias, el siguiente lo arregla.
docker exec "$C" apache2ctl graceful 2> /dev/null
HUELLA=$(printf %s "$(cat "$FUERA")" | md5sum | cut -d' ' -f1)
EN_COOLIFY=$(docker exec coolify php artisan tinker --execute="\$f = App\\Models\\LocalFileVolume::where('mount_path', '$CONF')->sole(); \$f->loadStorageOnServer(); echo md5(rtrim(\$f->fresh()->content));")
[[ "$EN_COOLIFY" == *"$HUELLA"* ]] || { echo "Coolify no tiene la configuración de Apache al día: un redespliegue pondría la vieja" >&2; exit 1; }
for _ in 1 2 3 4 5; do
  CODIGO=$(docker exec "$C" curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/wp-content/uploads/no-existe.php)
  [ "$CODIGO" = 403 ] && break
  sleep 1
done
[ "$CODIGO" = 403 ] || { echo "Apache no bloquea el PHP de uploads (responde $CODIGO)" >&2; exit 1; }
echo "Apache al día, recargado y comprobado"
/root/migracion-almanzora/wp.sh eval-file - < "$D/cms/configurar.php"
FIN
)
# Las pantallas de publicidad y de estadísticas se compilan antes de copiar; si
# falla alguna, no se despliega nada.
npm run --silent build:publicidad
npm run --silent build:estadisticas
tar czf - -C wordpress almanzora-astro almanzora-sin-cabeza cms/configurar.php cms/wp.sh cms/apache \
  cms/mantenimiento.sh cms/mu-plugins cms/systemd | ssh "$SERVIDOR" "$REMOTO"
echo "desplegado $VERSION"
