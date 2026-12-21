<?php
/**
 * El aviso de foto destacada pequeña en el editor de noticias (foto-destacada.js).
 * Solo en el editor de bloques y solo para las noticias: el aviso mira el ancho de la foto
 * que la redacción elige y lo compara con los 1.200 px que pide Google Discover.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

add_action('enqueue_block_editor_assets', function (): void {
    $pantalla = function_exists('get_current_screen') ? get_current_screen() : null;
    if (!$pantalla || $pantalla->post_type !== 'post') {
        return;
    }
    $fichero = dirname(__DIR__) . '/foto-destacada.js';
    wp_enqueue_script(
        'almanzora-foto-destacada',
        plugins_url('foto-destacada.js', dirname(__DIR__) . '/almanzora-astro.php'),
        ['wp-data', 'wp-notices', 'wp-core-data', 'wp-editor'],
        (string) filemtime($fichero),
        true
    );
});
