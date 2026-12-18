<?php
/**
 * El campo `almanzora` de cada noticia en la API: lo que Astro necesita de los
 * campos ACF y de Rank Math, con una forma fija y solo con lo que es público.
 *
 * No se abren los grupos de ACF enteros: así la forma no cambia si alguien toca
 * un grupo en el escritorio, y no sale nada que no deba verse.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Texto sin etiquetas y con las entidades decodificadas; null si queda vacío. */
function texto_limpio($valor): ?string
{
    if (!is_string($valor)) {
        return null;
    }
    $texto = trim(html_entity_decode(wp_strip_all_tags($valor), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    return $texto === '' ? null : $texto;
}

/** Resuelve las variables de Rank Math (%title%, %sep%…) si las hay. */
function resolver_variables_seo(?string $texto, int $id): ?string
{
    if ($texto === null || !str_contains($texto, '%') || !class_exists('\RankMath\Helper')) {
        return $texto;
    }
    return texto_limpio(\RankMath\Helper::replace_vars($texto, get_post($id)));
}

function datos_noticia(int $id): array
{
    $meta = fn (string $clave) => texto_limpio(get_post_meta($id, $clave, true));

    // ACF guarda la relación como lista de IDs en texto; se conservan el orden y los válidos.
    $guardadas = get_post_meta($id, 'posts_relacionados', true);
    $guardadas = is_array($guardadas) ? $guardadas : (is_numeric($guardadas) ? [$guardadas] : []);
    $relacionadas = [];
    foreach ($guardadas as $valor) {
        $n = (int) $valor;
        if ($n > 0 && $n !== $id && !in_array($n, $relacionadas, true)) {
            $relacionadas[] = $n;
        }
    }

    $robots = get_post_meta($id, 'rank_math_robots', true);

    return [
        'entradilla' => $meta('entradilla_noticia') ?? $meta('entradilla_portada'),
        'firma' => $meta('autor_de_la_noticia') ?? $meta('autor'),
        // El recuadro «Entrevista» de cms manda; el campo de la web de siempre queda de respaldo (inc/entrevista.php).
        'entrevistado' => $meta('almanzora_entrevistado') ?? $meta('entrevistado'),
        'entrevistadoCargo' => $meta('almanzora_entrevistado_cargo'),
        'relacionadas' => array_slice($relacionadas, 0, 12),
        // El crédito de la foto principal (Medios → Crédito), para el «Foto: …» de la noticia.
        'fotoCredito' => credito_de((int) get_post_thumbnail_id($id)),
        // Su sitio en «Entradas → Ordenar» (Post Types Order): la web ordena por él (src/lib/ordenEditorial.ts).
        'orden' => (int) get_post_field('menu_order', $id),
        // El ALT de la foto principal en esta noticia, revisado (fase 7 del plan SEO): manda sobre el del adjunto.
        'altDestacada' => $meta('_almanzora_alt_destacada'),
        'seo' => [
            'titulo' => resolver_variables_seo($meta('rank_math_title'), $id),
            'descripcion' => resolver_variables_seo($meta('rank_math_description'), $id),
            'noindex' => is_array($robots) && in_array('noindex', $robots, true),
        ],
    ];
}

/**
 * Lo que se publica en la API. Con una noticia protegida por contraseña se
 * hace como WordPress con el contenido: los textos no salen hasta que se da
 * la contraseña.
 */
function datos_publicos(\WP_Post $post): array
{
    $datos = datos_noticia($post->ID);
    if (post_password_required($post)) {
        $datos['entradilla'] = null;
        $datos['entrevistado'] = null;
        $datos['entrevistadoCargo'] = null;
        $datos['seo']['descripcion'] = null;
    }
    return $datos;
}

add_action('rest_api_init', function () {
    $texto = ['type' => ['string', 'null']];
    register_rest_field('post', 'almanzora', [
        'get_callback' => function (array $datos) {
            $post = get_post((int) $datos['id']);
            return $post ? datos_publicos($post) : null;
        },
        'schema' => [
            'description' => 'Datos de la noticia para la web pública (ACF y Rank Math).',
            'type' => 'object',
            'context' => ['view', 'edit'],
            'readonly' => true,
            'properties' => [
                'entradilla' => $texto,
                'firma' => $texto,
                'entrevistado' => $texto,
                'entrevistadoCargo' => $texto,
                'relacionadas' => ['type' => 'array', 'items' => ['type' => 'integer']],
                'fotoCredito' => $texto,
                'orden' => ['type' => 'integer', 'description' => 'Posición en «Entradas → Ordenar»: menor, antes.'],
                'altDestacada' => $texto,
                'seo' => [
                    'type' => 'object',
                    'properties' => ['titulo' => $texto, 'descripcion' => $texto, 'noindex' => ['type' => 'boolean']],
                ],
            ],
        ],
    ]);
});
