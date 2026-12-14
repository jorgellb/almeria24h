<?php
/**
 * Cuadernillos (aa_edicion) y flipbooks (aal_flipbook) para Astro.
 *
 * Los dos tipos son privados en WordPress (public=false), así que no salen en
 * /wp/v2. Aquí se publica solo lo que pintan las páginas especiales.
 *   GET /wp-json/almanzora/v1/cuadernillos
 *   GET /wp-json/almanzora/v1/flipbooks
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Una URL http(s) válida, o null. */
function url_o_nulo($valor): ?string
{
    $url = is_string($valor) ? esc_url_raw(trim($valor), ['http', 'https']) : '';
    return $url === '' ? null : $url;
}

function cuadernillos(): array
{
    $posts = get_posts([
        'post_type' => 'aa_edicion',
        'post_status' => 'publish',
        'numberposts' => -1,
        'orderby' => ['menu_order' => 'ASC', 'date' => 'DESC'],
    ]);
    $lista = [];
    foreach ($posts as $post) {
        // Protegido: ni su enlace ni su portada salen. Se mira el post y no la
        // cookie del visitante, porque esta respuesta se guarda en cachés públicas.
        if ($post->post_password !== '') {
            continue;
        }
        $url = url_o_nulo(get_post_meta($post->ID, '_aae_url', true));
        if ($url === null) {
            continue; // Sin destino no hay nada que enlazar.
        }
        $colecciones = wp_get_post_terms($post->ID, 'aa_coleccion', ['fields' => 'slugs']);
        $lista[] = [
            'id' => $post->ID,
            'titulo' => texto_limpio($post->post_title) ?? '',
            'url' => $url,
            'tipo' => texto_limpio(get_post_meta($post->ID, '_aae_tipo', true)) ?? '',
            'cta' => texto_limpio(get_post_meta($post->ID, '_aae_cta', true)) ?? '',
            'nuevaPestana' => (string) get_post_meta($post->ID, '_aae_nueva_pestana', true) === '1',
            'portada' => get_the_post_thumbnail_url($post, 'large') ?: null,
            'colecciones' => is_array($colecciones) ? array_values($colecciones) : [],
            'orden' => (int) $post->menu_order,
        ];
    }
    return $lista;
}

function flipbooks(): array
{
    $posts = get_posts(['post_type' => 'aal_flipbook', 'post_status' => 'publish', 'numberposts' => -1]);
    // Uno protegido por contraseña no da su PDF (se mira el post, no la cookie: ver arriba).
    $posts = array_filter($posts, fn (\WP_Post $post) => $post->post_password === '');
    return array_map(function (\WP_Post $post) {
        $ajustes = get_post_meta($post->ID, '_aalfb_settings', true);
        $ajustes = is_array($ajustes) ? $ajustes : [];
        return [
            'id' => $post->ID,
            'titulo' => texto_limpio($post->post_title) ?? '',
            'slug' => $post->post_name,
            'pdf' => url_o_nulo($ajustes['pdf_url'] ?? null),
            'enlace' => url_o_nulo($ajustes['share_url'] ?? null),
        ];
    }, array_values($posts));
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/cuadernillos', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => fn () => respuesta_publica(cuadernillos()),
    ]);
    register_rest_route('almanzora/v1', '/flipbooks', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => fn () => respuesta_publica(flipbooks()),
    ]);
});
