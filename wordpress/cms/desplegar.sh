#!/bin/bash
# Despliega el plugin, el tema y la configuración en el gestor (cms).
# Uso, desde cualquier carpeta del repo: wordpress/cms/desplegar.sh
# SERVIDOR es la entrada SSH (por defecto `almanzora`, el definitivo).
# Sustituye las carpetas del plugin y del tema dentro del contenedor, comprueba
# la sintaxis de todo el PHP antes de cambiar nada y aplica configurar.php con wp-cli.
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
# Seguridad: Solid Security Pro, la misma versión que en producción, desde la copia del Plesk.
# El cargador de WP Cerber no carga nada (el plugin no existe en ninguna parte) y se quita.
SOLID=/root/migracion-almanzora/httpdocs/wp-content/plugins/ithemes-security-pro
if ! docker exec "$C" test -d /var/www/html/wp-content/plugins/ithemes-security-pro; then
  grep -q 'Version: 9.0.8' "$SOLID/ithemes-security-pro.php" || { echo "Solid Security de la copia no es la 9.0.8"; exit 1; }
  docker cp "$SOLID" "$C:/var/www/html/wp-content/plugins/ithemes-security-pro"
  docker exec "$C" chown -R 33:33 /var/www/html/wp-content/plugins/ithemes-security-pro
  echo "Solid Security copiado"
fi
docker exec "$C" rm -f /var/www/html/wp-content/mu-plugins/aaa-wp-cerber.php
/root/migracion-almanzora/wp.sh plugin activate ithemes-security-pro
/root/migracion-almanzora/wp.sh eval-file - < "$D/cms/configurar.php"
FIN
)
# Las pantallas de publicidad y de estadísticas se compilan antes de copiar; si
# falla alguna, no se despliega nada.
npm run --silent build:publicidad
npm run --silent build:estadisticas
tar czf - -C wordpress almanzora-astro almanzora-sin-cabeza cms/configurar.php cms/wp.sh | ssh "$SERVIDOR" "$REMOTO"
echo "desplegado $VERSION"
