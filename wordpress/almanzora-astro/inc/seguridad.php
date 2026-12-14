<?php
/**
 * Lo que la API no debe enseñar a quien no tiene sesión.
 *
 * WordPress lista en público a todos los usuarios (nombres de acceso incluidos),
 * y PublishPress Authors añade a cada noticia el ID y el slug de su autor. Para
 * la web basta con el nombre que se muestra. Con sesión (el escritorio, el
 * editor de bloques) todo sigue igual.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

// Los términos de autor de PublishPress llevan como slug el nombre de usuario.
const RUTAS_CON_SESION = ['/wp/v2/users', '/wp/v2/ppma_author'];

add_filter('rest_endpoints', function (array $rutas): array {
    if (is_user_logged_in()) {
        return $rutas;
    }
    foreach (array_keys($rutas) as $ruta) {
        if (array_filter(RUTAS_CON_SESION, fn ($cerrada) => str_starts_with($ruta, $cerrada))) {
            unset($rutas[$ruta]);
        }
    }
    return $rutas;
});

add_filter('rest_prepare_post', function ($respuesta) {
    if (is_user_logged_in() || !$respuesta instanceof \WP_REST_Response) {
        return $respuesta;
    }
    $datos = $respuesta->get_data();
    if (isset($datos['authors']) && is_array($datos['authors'])) {
        $datos['authors'] = array_map(function ($autor) {
            $nombre = is_array($autor) ? ($autor['display_name'] ?? '') : ($autor->display_name ?? '');
            return ['display_name' => (string) $nombre];
        }, $datos['authors']);
        $respuesta->set_data($datos);
    }
    return $respuesta;
}, 20);

// El oEmbed enlaza al archivo del autor, cuya dirección lleva su nombre de usuario.
add_filter('oembed_response_data', function (array $datos): array {
    unset($datos['author_url']);
    return $datos;
});
