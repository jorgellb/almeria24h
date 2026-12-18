<?php
/**
 * Plugin Name: Almanzora: candado de Access
 * Description: Comprueba el pase de Cloudflare Access antes de que cargue ningún plugin.
 *
 * Los plugins obligatorios (mu-plugins) se cargan antes que los demás, que se cargan
 * por orden alfabético: así ningún otro plugin llega a ejecutarse para quien no ha
 * pasado Access (auditoría del 18-dic-2026, hallazgo 22). El candado está en el plugin
 * almanzora-astro (inc/acceso.php); esto solo lo carga antes. Lo escribe
 * wordpress/cms/desplegar.sh. Si el plugin no está (a mitad de un despliegue), el
 * candado lo pone el propio plugin al cargarse.
 */

defined('ABSPATH') || exit;

$almanzora_candado = WP_CONTENT_DIR . '/plugins/almanzora-astro/inc/acceso.php';
if (is_readable($almanzora_candado)) {
    require_once $almanzora_candado;
}
unset($almanzora_candado);
