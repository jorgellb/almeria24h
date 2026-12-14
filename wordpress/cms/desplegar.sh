#!/bin/bash
# Despliega el plugin, el tema y la configuración en el gestor (cms) de galeon.
# Uso, desde cualquier carpeta del repo: wordpress/cms/desplegar.sh
# Sustituye las carpetas del plugin y del tema dentro del contenedor, comprueba
# la sintaxis de todo el PHP antes de cambiar nada y aplica configurar.php con wp-cli.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
SERVIDOR=${SERVIDOR:-galeon}
VERSION=$(git rev-parse --short HEAD)$([ -z "$(git status --porcelain -- wordpress)" ] || echo '+cambios')

# El código viaja por la entrada estándar; las órdenes, como argumento de ssh.
REMOTO=$(cat <<'FIN'
set -euo pipefail
C=wordpress-v23z2qomfrwqlvvjvqm5nja0
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
tar xzf - -C "$D"
install -m 700 "$D/cms/wp.sh" /root/migracion-almanzora/wp.sh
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
/root/migracion-almanzora/wp.sh eval-file - < "$D/cms/configurar.php"
FIN
)
tar czf - -C wordpress almanzora-astro almanzora-sin-cabeza cms/configurar.php cms/wp.sh | ssh "$SERVIDOR" "$REMOTO"
echo "desplegado $VERSION"
