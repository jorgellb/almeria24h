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
    // Rank Math registra sus variables en la web y en el escritorio, no en la API: sin esto
    // «Noticias de %title% %sep% %sitename%» llegaba como «Noticias de» (26-dic).
    $variables = function_exists('rank_math') && isset(rank_math()->variables) ? rank_math()->variables : null;
    if (is_object($variables) && method_exists($variables, 'setup')) {
        $variables->setup();
    }
    return texto_limpio(\RankMath\Helper::replace_vars($texto, get_post($id)));
}

/**
 * Los nombres de quien firma en PublishPress. El campo `authors` de ese plugin prepara además
 * su foto, su correo y sus enlaces: 180 ms en cada lista de 100 noticias (medido el 26-dic).
 *
 * @return list<string>
 */
function autores_de(int $id): array
{
    $terminos = get_the_terms($id, 'author');
    $terminos = is_array($terminos) ? $terminos : [];
    // Con varios, el orden es el que puso la redacción, y ese solo lo sabe PublishPress.
    if (count($terminos) > 1 && function_exists('get_post_authors')) {
        $nombres = array_map(fn ($a) => $a->display_name ?? '', get_post_authors($id));
    } else {
        $nombres = array_map(fn ($t) => $t->name, $terminos);
    }
    return array_values(array_filter(array_map(__NAMESPACE__ . '\\texto_limpio', $nombres)));
}

/**
 * El arranque de la noticia, para las que no tienen entradilla: las mismas 55 palabras que
 * `excerpt.rendered`, sin el «[…]» del final. Pasa solo por lo que cambia el texto (bloques,
 * comillas, párrafos) y no por los filtros de todos los plugins: el mismo resultado en las
 * 1.761 noticias publicadas, en menos de la mitad de tiempo (comparado el 26-dic).
 */
function extracto_de(\WP_Post $post): ?string
{
    if (post_password_required($post)) {
        return null;
    }
    if (trim($post->post_excerpt) !== '') {
        return texto_limpio(wptexturize($post->post_excerpt));
    }
    $html = excerpt_remove_footnotes(excerpt_remove_blocks(strip_shortcodes($post->post_content)));
    return texto_limpio(wp_trim_words(wpautop(wptexturize(do_blocks($html))), 55, ''));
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
        'autores' => autores_de($id),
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
 * La foto principal de una noticia, con lo que la web pinta: la original, el
 * tamaño «large» si existe, las medidas, el ALT y el pie. Es lo mismo que daba
 * `_embed=wp:featuredmedia`, pero sin una petición interna por noticia: con
 * `_embed`, cada página de 100 noticias tardaba un segundo (revisión del 20-dic).
 * El pie pasa por los mismos filtros que en la API de medios (caption.rendered).
 */
function foto_destacada(int $id): ?array
{
    $adjunto = (int) get_post_thumbnail_id($id);
    $foto = $adjunto ? get_post($adjunto) : null;
    if (!$foto instanceof \WP_Post || $foto->post_type !== 'attachment') {
        return null;
    }
    $url = wp_get_attachment_url($adjunto);
    if (!$url) {
        return null;
    }
    $meta = wp_get_attachment_metadata($adjunto);
    $meta = is_array($meta) ? $meta : [];
    // Solo si WordPress hizo ese tamaño: si no, wp_get_attachment_image_src daría otro.
    $grande = isset($meta['sizes']['large']) ? wp_get_attachment_image_src($adjunto, 'large') : false;
    // Sin pie ni descripción no hay nada que filtrar, y son dos de cada tres fotos.
    $pie = trim($foto->post_excerpt . $foto->post_content) === '' ? ''
        : apply_filters('the_excerpt', apply_filters('get_the_excerpt', $foto->post_excerpt, $foto));
    return [
        'url' => $url,
        'grande' => is_array($grande) ? $grande[0] : null,
        'ancho' => isset($meta['width']) ? (int) $meta['width'] : null,
        'alto' => isset($meta['height']) ? (int) $meta['height'] : null,
        'alt' => texto_limpio(get_post_meta($adjunto, '_wp_attachment_image_alt', true)),
        'pie' => texto_limpio(is_string($pie) ? $pie : ''),
    ];
}

/*
  Las fotos de una página de la API se cargan de una vez (dos consultas) y no una
  a una al pedir cada campo `almanzora_foto`.
*/
add_filter('the_posts', function (array $posts) {
    if (!defined('REST_REQUEST') || !REST_REQUEST || count($posts) < 2) {
        return $posts;
    }
    $ids = array_map(fn ($p) => (int) $p->ID, array_filter($posts, fn ($p) => $p instanceof \WP_Post && $p->post_type === 'post'));
    if (!$ids) {
        return $posts;
    }
    update_meta_cache('post', $ids);
    $fotos = array_filter(array_map(fn (int $id) => (int) get_post_thumbnail_id($id), $ids));
    if ($fotos) {
        _prime_post_caches(array_values(array_unique($fotos)), false, true);
    }
    return $posts;
});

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
                'autores' => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => 'Quién firma en PublishPress.'],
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
    // Aparte del anterior: los índices piden la ficha de las 1.761 noticias y este texto no lo usan.
    register_rest_field('post', 'almanzora_extracto', [
        'get_callback' => function (array $datos) {
            $post = get_post((int) $datos['id']);
            return $post ? extracto_de($post) : null;
        },
        'schema' => [
            'description' => 'Las primeras palabras de la noticia, en texto: como excerpt, sin el «[…]».',
            'type' => ['string', 'null'],
            'context' => ['view', 'edit'],
            'readonly' => true,
        ],
    ]);
    // Aparte también: la web lo pide en listas que no necesitan la ficha entera.
    $numero = ['type' => ['integer', 'null']];
    register_rest_field('post', 'almanzora_foto', [
        'get_callback' => fn (array $datos) => foto_destacada((int) $datos['id']),
        'schema' => [
            'description' => 'La foto principal de la noticia, sin _embed.',
            'type' => ['object', 'null'],
            'context' => ['view', 'edit'],
            'readonly' => true,
            'properties' => [
                'url' => ['type' => 'string'],
                'grande' => $texto,
                'ancho' => $numero,
                'alto' => $numero,
                'alt' => $texto,
                'pie' => $texto,
            ],
        ],
    ]);
});
