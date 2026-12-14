<?php
/**
 * Plugin Name: Actualidad Almanzora para Astro
 * Description: El gestor de Actualidad Almanzora para la web en Astro: datos de cada noticia en la API, portada, ajustes y publicidad.
 * Version: 1.2.0
 * Requires PHP: 8.1
 */

namespace Almanzora\Astro;
defined('ABSPATH') || exit;

require_once __DIR__ . '/inc/noticia.php';
require_once __DIR__ . '/inc/seguridad.php';
require_once __DIR__ . '/inc/menu.php';
require_once __DIR__ . '/inc/ediciones.php';
require_once __DIR__ . '/inc/vista-previa.php';
require_once __DIR__ . '/inc/portal.php';
require_once __DIR__ . '/inc/publicidad.php';
require_once __DIR__ . '/inc/estadisticas.php';
require_once __DIR__ . '/inc/estadisticas-panel.php';
require_once __DIR__ . '/inc/contacto.php';
require_once __DIR__ . '/inc/asistente.php';
require_once __DIR__ . '/inc/medios.php';
require_once __DIR__ . '/inc/medios-ia.php';
require_once __DIR__ . '/inc/paginas.php';
if (defined('WP_CLI') && WP_CLI) {
    require_once __DIR__ . '/inc/portal-cli.php';
    require_once __DIR__ . '/inc/paginas-cli.php';
}
