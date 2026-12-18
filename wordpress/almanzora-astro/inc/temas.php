<?php
/**
 * Temas (fase 9 del plan SEO, 18-dic): los asuntos con archivo propio de verdad
 * —Palomares, El Algarrobico, Villaricos, el puerto de Garrucha, el hospital La
 * Inmaculada, el agua— que la redacción marca en cada noticia, como una categoría.
 *
 * La web pinta /tema/<slug> con la presentación que la redacción escribe en la
 * DESCRIPCIÓN del tema (Entradas → Temas) y, debajo, la cronología de sus
 * noticias, que crece sola con cada noticia que se marca. Mientras la
 * descripción esté vacía, la página no existe (404): nada se publica sin texto
 * de la redacción.
 *
 * En WordPress no tienen archivo propio (public false): la página es la de la web.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const TAXONOMIA_TEMA = 'almanzora_tema';

add_action('init', function () {
    register_taxonomy(TAXONOMIA_TEMA, ['post'], [
        'labels' => [
            'name' => 'Temas',
            'singular_name' => 'Tema',
            'menu_name' => 'Temas',
            'all_items' => 'Todos los temas',
            'edit_item' => 'Editar tema',
            'view_item' => 'Ver tema',
            'update_item' => 'Guardar tema',
            'add_new_item' => 'Añadir tema',
            'new_item_name' => 'Nombre del tema',
            'search_items' => 'Buscar temas',
            'not_found' => 'No hay temas.',
            'back_to_items' => '← Volver a los temas',
        ],
        'description' => 'Asuntos con página propia en la web. La descripción es la presentación de la página: sin ella, la página no sale.',
        'public' => false,
        'publicly_queryable' => false,
        'show_ui' => true,
        'show_in_menu' => true,
        'show_in_nav_menus' => false,
        'show_tagcloud' => false,
        'show_admin_column' => true,
        // La caja del editor y la consulta de la web van por la API.
        'show_in_rest' => true,
        'rest_base' => 'temas',
        // Casillas, como las categorías: un tema se elige, no se escribe.
        'hierarchical' => true,
        'rewrite' => false,
        'query_var' => false,
        'capabilities' => [
            'manage_terms' => 'manage_categories',
            'edit_terms' => 'manage_categories',
            'delete_terms' => 'manage_categories',
            'assign_terms' => 'edit_posts',
        ],
    ]);
});

/** Una línea bajo el campo de descripción, para que se sepa qué hace. */
add_action(TAXONOMIA_TEMA . '_edit_form_fields', function () {
    echo '<tr class="form-field"><th></th><td><p class="description">La descripción es la presentación de la página del tema en la web (/tema/…). Mientras esté vacía, la página no se publica. Debajo saldrán, solas, las noticias marcadas con este tema.</p></td></tr>';
});
