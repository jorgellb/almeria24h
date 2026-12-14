<?php
/**
 * wp almanzora paginas convertir: pasa a bloques las páginas especiales hechas
 * con Elementor (ver inc/paginas.php). Sin --guardar solo dice qué pasaría.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

\WP_CLI::add_command('almanzora paginas', new class {
    /**
     * Convierte en bloques las páginas de Elementor que tienen equivalente.
     *
     * ## OPTIONS
     *
     * [--guardar]
     * : Guarda los cambios. Sin esto no se toca nada.
     *
     * [--id=<id>]
     * : Solo esa página. Sin esto, todas las publicadas.
     */
    public function convertir(array $args, array $opciones): void
    {
        $guardar = !empty($opciones['guardar']);
        $ids = isset($opciones['id'])
            ? [(int) $opciones['id']]
            : get_posts(['post_type' => 'page', 'post_status' => 'publish', 'numberposts' => -1, 'fields' => 'ids', 'orderby' => 'ID', 'order' => 'DESC']);
        $cuenta = [];
        foreach ($ids as $id) {
            $resultado = convertir_pagina((int) $id, $guardar);
            $cuenta[$resultado] = ($cuenta[$resultado] ?? 0) + 1;
            \WP_CLI::line(sprintf('%d %s %s', $id, get_post_field('post_name', (int) $id), $resultado));
        }
        ksort($cuenta);
        $resumen = implode(', ', array_map(fn ($r, $n) => "$r $n", array_keys($cuenta), $cuenta));
        \WP_CLI::line(($guardar ? 'Guardado. ' : 'Sin guardar (prueba). ') . ($resumen ?: 'ninguna página'));
    }
});
