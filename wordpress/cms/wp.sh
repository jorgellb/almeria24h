#!/bin/bash
# wp-cli contra el gestor (cms) en galeon. Uso: wp.sh <orden de wp-cli…>.
# desplegar.sh lo instala en /root/migracion-almanzora/wp.sh. No imprime credenciales:
# las variables del contenedor pasan por un fichero temporal que se destruye al salir.
set -euo pipefail
W=wordpress-v23z2qomfrwqlvvjvqm5nja0
ENVF=$(mktemp); chmod 600 "$ENVF"; trap 'shred -u "$ENVF"' EXIT
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' $W | grep -E '^(WORDPRESS_DB_|ALMANZORA_)' > "$ENVF"
docker run --rm -i --user 33:33 --network v23z2qomfrwqlvvjvqm5nja0 --volumes-from $W --env-file "$ENVF" -w /var/www/html \
  -e HTTP_HOST=cms.actualidadalmanzora.es wordpress:cli-php8.5 wp --url=https://cms.actualidadalmanzora.es "$@" 2> >(grep -vE "^(Warning|Deprecated|PHP (Warning|Deprecated|Notice))" >&2)
