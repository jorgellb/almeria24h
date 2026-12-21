<?php
/**
 * Plugin Name: Actualidad Almanzora para Astro
 * Description: El gestor de Actualidad Almanzora para la web en Astro: datos de cada noticia en la API, portada, ajustes y publicidad.
 * Version: 1.2.0
 * Requires PHP: 8.1
 */

namespace Almanzora\Astro;
defined('ABSPATH') || exit;

require_once __DIR__ . '/inc/acceso.php';
require_once __DIR__ . '/inc/noticia.php';
require_once __DIR__ . '/inc/entrevista.php';
require_once __DIR__ . '/inc/seguridad.php';
require_once __DIR__ . '/inc/menu.php';
require_once __DIR__ . '/inc/ediciones.php';
require_once __DIR__ . '/inc/vista-previa.php';
require_once __DIR__ . '/inc/portal.php';
require_once __DIR__ . '/inc/publicidad.php';
require_once __DIR__ . '/inc/publicidad-api.php';
require_once __DIR__ . '/inc/estadisticas.php';
require_once __DIR__ . '/inc/estadisticas-informe.php';
require_once __DIR__ . '/inc/estadisticas-panel.php';
require_once __DIR__ . '/inc/correo.php';
require_once __DIR__ . '/inc/contacto.php';
require_once __DIR__ . '/inc/asistente.php';
require_once __DIR__ . '/inc/medios-video.php';
require_once __DIR__ . '/inc/medios.php';
require_once __DIR__ . '/inc/medios-ia.php';
require_once __DIR__ . '/inc/paginas.php';
require_once __DIR__ . '/inc/audios.php';
require_once __DIR__ . '/inc/original.php';
require_once __DIR__ . '/inc/seo.php';
require_once __DIR__ . '/inc/seo-panel.php';
require_once __DIR__ . '/inc/seo-motor.php';
require_once __DIR__ . '/inc/temas.php';
require_once __DIR__ . '/inc/purga.php';
require_once __DIR__ . '/inc/indexnow.php';
require_once __DIR__ . '/inc/foto-destacada.php';
require_once __DIR__ . '/inc/seccion.php';

// El estilo del lateral de ACF en el editor (antes, el snippet 7 de Code Snippets).
add_action('admin_enqueue_scripts', function (string $pantalla) {
    if ($pantalla === 'post.php' || $pantalla === 'post-new.php') {
        wp_enqueue_style('almanzora-escritorio', plugins_url('escritorio.css', __FILE__), [], (string) filemtime(__DIR__ . '/escritorio.css'));
    }
});

if (defined('WP_CLI') && WP_CLI) {
    require_once __DIR__ . '/inc/portal-cli.php';
    require_once __DIR__ . '/inc/paginas-cli.php';
    require_once __DIR__ . '/inc/original-cli.php';
    require_once __DIR__ . '/inc/seo-cli.php';
}
