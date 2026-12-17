#!/bin/bash
# wp-cli contra la copia, con la imagen oficial; sin imprimir credenciales. Uso: cms-wpcli.sh [seco|real]
set -euo pipefail
MODE=${1:-seco}
W=wordpress-v23z2qomfrwqlvvjvqm5nja0
ENVF=$(mktemp); chmod 600 "$ENVF"; trap 'shred -u "$ENVF"' EXIT
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' $W | grep -E '^WORDPRESS_DB_' > "$ENVF"
wp() { docker run --rm --user 33:33 --network v23z2qomfrwqlvvjvqm5nja0 --volumes-from $W --env-file "$ENVF" -w /var/www/html wordpress:cli-php8.5 wp --skip-plugins --skip-themes "$@"; }
DRY=--dry-run; [ "$MODE" = real ] && DRY=
SKIP='TCJR0_independent_analytics_*,TCJR0_itsec_logs,cerber_*,TCJR0_actionscheduler_*'
# Fotos y audios: los sirve el gestor (cms). Los enlaces a noticias siguen en www, donde estará Astro.
for pair in \
  'https://www.actualidadalmanzora.es/wp-content/|https://cms.actualidadalmanzora.es/wp-content/' \
  'http://www.actualidadalmanzora.es/wp-content/|https://cms.actualidadalmanzora.es/wp-content/' \
  'https://actualidadalmanzora.es/wp-content/|https://cms.actualidadalmanzora.es/wp-content/' \
  'https:\/\/www.actualidadalmanzora.es\/wp-content\/|https:\/\/cms.actualidadalmanzora.es\/wp-content\/' ; do
  from=${pair%%|*}; to=${pair#*|}
  echo "== $from"
  wp search-replace "$from" "$to" --all-tables-with-prefix --skip-tables="$SKIP" --skip-columns=guid --report-changed-only --format=count $DRY
done
if [ "$MODE" = real ]; then
  wp option update home 'https://cms.actualidadalmanzora.es'
  wp option update siteurl 'https://cms.actualidadalmanzora.es'
  wp option update blog_public 0
fi
wp option get home; wp option get siteurl; wp option get blog_public
