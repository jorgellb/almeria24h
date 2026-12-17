#!/bin/bash
# Pasa la copia al volumen del servicio y ajusta wp-config. Se ejecuta en galeon.
set -euo pipefail
V=/var/lib/docker/volumes/v23z2qomfrwqlvvjvqm5nja0_wordpress-files/_data
SRC=/root/migracion-almanzora/httpdocs
test -f "$SRC/wp-config.php" && test -d "$V"
rsync -a --delete "$SRC/" "$V/"
chown -R 33:33 "$V"
python3 /root/migracion-almanzora/cms-wpconfig.py "$V/wp-config.php"
php_lint=$(docker run --rm -v "$V/wp-config.php:/w.php:ro" wordpress:php8.5-apache php -l /w.php)
echo "$php_lint"
du -sh "$V"; find "$V/wp-content/uploads" -type f | wc -l
