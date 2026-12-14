<?php
/**
 * El menú principal para Astro: GET /wp-json/almanzora/v1/menu.
 *
 * Sale del menú asignado a la ubicación «principal» del tema sin cabeza, con
 * los elementos de primer nivel en su orden. Astro lo cruza con sus secciones
 * por el slug de la página o de la categoría.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Respuesta pública que Astro y Cloudflare pueden guardar un minuto. */
function respuesta_publica($datos): \WP_REST_Response
{
    $respuesta = new \WP_REST_Response($datos);
    $respuesta->header('Cache-Control', 'public, max-age=60');
    return $respuesta;
}

function elementos_menu(): array
{
    $menu = get_nav_menu_locations()['principal'] ?? 0;
    $items = $menu ? (wp_get_nav_menu_items($menu) ?: []) : [];
    $elementos = [];
    foreach ($items as $item) {
        if ((int) $item->menu_item_parent !== 0 || !empty($item->_invalid)) {
            continue;
        }
        $tipo = 'custom';
        $slug = null;
        if ($item->object === 'page') {
            $pagina = get_post((int) $item->object_id);
            if (!$pagina || $pagina->post_status !== 'publish') {
                continue;
            }
            $tipo = 'page';
            $slug = $pagina->post_name;
        } elseif ($item->object === 'category') {
            $categoria = get_term((int) $item->object_id, 'category');
            if (!$categoria instanceof \WP_Term) {
                continue;
            }
            $tipo = 'category';
            $slug = $categoria->slug;
        }
        $elementos[] = [
            'titulo' => texto_limpio($item->title) ?? '',
            'tipo' => $tipo,
            'objetoId' => (int) $item->object_id,
            'slug' => $slug,
            'url' => (string) $item->url,
        ];
    }
    return $elementos;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/menu', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => fn () => respuesta_publica(['elementos' => elementos_menu()]),
    ]);
});
