<?php
/**
 * Configuración del gestor como código. La ejecuta desplegar.sh con wp-cli
 * (`wp eval-file`), y se vuelve a ejecutar después de cada importación de la
 * base: el día del cambio el volcado nuevo pisa todo lo hecho a mano.
 *
 * Es idempotente: solo cambia lo que no está ya como debe, y dice qué ha hecho.
 */

defined('ABSPATH') || exit;

function almanzora_paso(string $texto): void
{
    echo $texto, PHP_EOL;
}

$plugin = 'almanzora-astro/almanzora-astro.php';
if (!is_plugin_active($plugin)) {
    $error = activate_plugin($plugin);
    almanzora_paso(is_wp_error($error) ? 'ERROR al activar el plugin: ' . $error->get_error_message() : 'plugin activado');
} else {
    almanzora_paso('plugin ya activo');
}

if (get_stylesheet() !== 'almanzora-sin-cabeza') {
    switch_theme('almanzora-sin-cabeza');
    almanzora_paso('tema sin cabeza activado');
} else {
    almanzora_paso('tema ya activo');
}

$menu = wp_get_nav_menu_object('Principal');
$ubicaciones = get_nav_menu_locations();
if (!$menu) {
    almanzora_paso('AVISO: no existe el menú «Principal»');
} elseif (($ubicaciones['principal'] ?? 0) !== $menu->term_id) {
    $ubicaciones['principal'] = $menu->term_id;
    set_theme_mod('nav_menu_locations', $ubicaciones);
    almanzora_paso('menú «Principal» asignado a la ubicación principal');
} else {
    almanzora_paso('menú ya asignado');
}
