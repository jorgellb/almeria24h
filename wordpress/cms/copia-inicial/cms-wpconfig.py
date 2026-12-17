# Ajusta el wp-config.php de la copia (galeon): base de datos desde las variables de
# Coolify y modo seguro de copia. No imprime ningún valor secreto.
import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
if "Copia de trabajo en galeon" in s:
    print("ya ajustado"); sys.exit(0)
repl = {
    "DB_NAME": "define( 'DB_NAME', getenv( 'WORDPRESS_DB_NAME' ) ?: 'aa_zora' );",
    "DB_USER": "define( 'DB_USER', getenv( 'WORDPRESS_DB_USER' ) );",
    "DB_PASSWORD": "define( 'DB_PASSWORD', getenv( 'WORDPRESS_DB_PASSWORD' ) );",
    "DB_HOST": "define( 'DB_HOST', getenv( 'WORDPRESS_DB_HOST' ) ?: 'mariadb' );",
}
for k, v in repl.items():
    s, n = re.subn(r"^define\(\s*'" + k + r"'\s*,.*\);[^\n]*$", lambda m, v=v: v, s, flags=re.M)
    assert n == 1, (k, n)
marker = '/* Add any custom values between this line and the "stop editing" line. */'
assert s.count(marker) == 1
block = marker + """

/* Copia de trabajo en galeon (cms.actualidadalmanzora.es), 14-dic-2026. */
// Detrás del proxy de Coolify: el navegador llega por HTTPS aunque aquí entre por HTTP.
if ( isset( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) && false !== strpos( $_SERVER['HTTP_X_FORWARDED_PROTO'], 'https' ) ) {
	$_SERVER['HTTPS'] = 'on';
}
define( 'WP_ENVIRONMENT_TYPE', 'staging' );
// Mientras sea una copia: sin tareas programadas (p. ej. «Podcast automático») y sin correos.
define( 'DISABLE_WP_CRON', true );
define( 'WPMS_DO_NOT_SEND', true );
"""
s = s.replace(marker, block, 1)
open(p, "w", encoding="utf-8").write(s)
print("wp-config ajustado")
