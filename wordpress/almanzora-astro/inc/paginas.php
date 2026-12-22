<?php
/**
 * Páginas especiales: de Elementor a bloques.
 *
 * Las páginas de fiestas y ferias se hicieron con Elementor y casi todas son un
 * PDF (en un flipbook o en un visor hecho a mano), a veces con un vídeo. Aquí se
 * pasan a bloques normales del editor, para que Astro las pinte y la redacción
 * las edite sin Elementor. Solo se convierte una página si TODOS sus widgets
 * tienen equivalente: así nunca se pierde contenido. `_elementor_data` no se
 * toca; para volver atrás basta con devolver `_elementor_edit_mode = builder`.
 *
 *   GET /wp-json/almanzora/v1/paginas   las páginas hechas con bloques
 *   wp almanzora paginas convertir      ver inc/paginas-cli.php
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Un bloque tal como lo guarda el editor: comentario, salto de línea y su HTML. */
function bloque(string $nombre, array $atributos, string $html): string
{
    return serialize_block([
        'blockName' => $nombre,
        'attrs' => $atributos,
        'innerBlocks' => [],
        'innerContent' => ["\n" . $html . "\n"],
    ]);
}

/**
 * Bloque «Archivo» con un PDF: el título enlaza al PDF en otra pestaña y debajo va
 * el botón «Abrir el PDF». Es el marcado que guarda el editor de WordPress 7.2
 * (block-library, file/save), para que no lo dé por «bloque no válido».
 */
function bloque_pdf(string $pdf, string $titulo): string
{
    $atributos = [];
    $id = attachment_url_to_postid($pdf);
    if ($id > 0) {
        $atributos['id'] = $id;
    }
    $atributos['href'] = $pdf;
    $enlace = 'wp-block-file--media-' . wp_generate_uuid4();
    $html = '<div class="wp-block-file">'
        . '<a id="' . esc_attr($enlace) . '" href="' . esc_url($pdf) . '" target="_blank" rel="noreferrer noopener">' . esc_html($titulo) . '</a>'
        . '<a href="' . esc_url($pdf) . '" class="wp-block-file__button wp-element-button" download aria-describedby="' . esc_attr($enlace) . '">Abrir el PDF</a>'
        . '</div>';
    return bloque('core/file', $atributos, $html);
}

/** Bloque «Insertar» de YouTube, como lo deja el editor (embed/save). */
function bloque_youtube(string $url): string
{
    $atributos = [
        'url' => $url,
        'type' => 'video',
        'providerNameSlug' => 'youtube',
        'responsive' => true,
        'className' => 'wp-embed-aspect-16-9 wp-has-aspect-ratio',
    ];
    $html = '<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube wp-embed-aspect-16-9 wp-has-aspect-ratio">'
        // Texto escapado como lo escribe el editor (&amp;): WordPress lo reconoce al insertar el vídeo.
        . '<div class="wp-block-embed__wrapper">' . "\n" . esc_html($url) . "\n" . '</div></figure>';
    return bloque('core/embed', $atributos, $html);
}

/** El bloque equivalente a un widget de Elementor, o null si no lo tiene. */
function bloque_de_widget(array $widget, \WP_Post $pagina): ?string
{
    $ajustes = is_array($widget['settings'] ?? null) ? $widget['settings'] : [];
    switch ($widget['widgetType'] ?? '') {
        case 'aal_flipbook':
            // Su atajo: Astro lo convierte en el libro que pasa páginas (ver marcado_flipbook).
            $libro = flipbook_con_pdf((int) ($ajustes['book_id'] ?? 0));
            return $libro === null ? null : bloque('core/shortcode', [], '[aal_flipbook id="' . $libro['id'] . '"]');
        case 'html':
            // Un visor hecho a mano: vale si enseña un único PDF.
            preg_match_all('~https?://[^\s"\'<>]+?\.pdf\b~i', (string) ($ajustes['html'] ?? ''), $pdfs);
            $pdfs = array_values(array_unique($pdfs[0]));
            return count($pdfs) === 1 && ($pdf = url_o_nulo($pdfs[0])) !== null
                ? bloque_pdf($pdf, (string) $pagina->post_title)
                : null;
        case 'video':
            $url = url_o_nulo($ajustes['youtube_url'] ?? null);
            return ($ajustes['video_type'] ?? 'youtube') === 'youtube' && $url !== null ? bloque_youtube($url) : null;
        case 'shortcode':
            $atajo = trim((string) ($ajustes['shortcode'] ?? ''));
            return str_starts_with($atajo, '[aa_ediciones') ? bloque('core/shortcode', [], $atajo) : null;
        case 'heading':
            $nivel = (int) ltrim((string) ($ajustes['header_size'] ?? 'h2'), 'h');
            $nivel = $nivel >= 1 && $nivel <= 6 ? $nivel : 2;
            $texto = wp_kses_post((string) ($ajustes['title'] ?? ''));
            return $texto === '' ? null : bloque('core/heading', $nivel === 2 ? [] : ['level' => $nivel],
                "<h$nivel class=\"wp-block-heading\">$texto</h$nivel>");
        case 'text-editor':
            // El bloque «Clásico» se guarda tal cual, sin comentario: así lo hace el editor.
            $texto = wp_kses_post((string) ($ajustes['editor'] ?? ''));
            return trim($texto) === '' ? null : $texto;
    }
    return null;
}

/** Los widgets de Elementor en orden, bajando por secciones, columnas y contenedores. */
function widgets_de_elementor(array $elementos): array
{
    $widgets = [];
    foreach ($elementos as $elemento) {
        if (!is_array($elemento)) {
            continue;
        }
        if (($elemento['elType'] ?? '') === 'widget') {
            $widgets[] = $elemento;
        }
        $widgets = array_merge($widgets, widgets_de_elementor(is_array($elemento['elements'] ?? null) ? $elemento['elements'] : []));
    }
    return $widgets;
}

/**
 * Los bloques de una página de Elementor, o null si algún widget no tiene
 * equivalente (o no hay ninguno): entonces la página se queda como está.
 */
function bloques_de_elementor(int $id): ?string
{
    $pagina = get_post($id);
    $datos = json_decode((string) get_post_meta($id, '_elementor_data', true), true);
    if (!$pagina || !is_array($datos)) {
        return null;
    }
    $widgets = widgets_de_elementor($datos);
    $bloques = [];
    foreach ($widgets as $widget) {
        $bloque = bloque_de_widget($widget, $pagina);
        if ($bloque === null) {
            return null;
        }
        $bloques[] = $bloque;
    }
    return $bloques ? implode("\n\n", $bloques) : null;
}

/**
 * Convierte una página: 'convertida', 'ya' (se convirtió antes), 'sin-elementor'
 * (no está hecha con Elementor), 'no-convertible' o 'error'. Sin $guardar solo
 * dice qué pasaría.
 */
function convertir_pagina(int $id, bool $guardar): string
{
    if (get_post_meta($id, '_almanzora_convertida', true)) {
        return 'ya';
    }
    if (get_post_meta($id, '_elementor_edit_mode', true) !== 'builder') {
        return 'sin-elementor';
    }
    $bloques = bloques_de_elementor($id);
    if ($bloques === null) {
        return 'no-convertible';
    }
    if (!$guardar) {
        return 'convertida';
    }
    // Rank Math avisaría a IndexNow con la dirección de cms, que no es la que ven los lectores.
    $avisos = $GLOBALS['wp_filter']['save_post_page'] ?? null;
    remove_all_actions('save_post_page');
    try {
        // wp_update_post deja una revisión con el contenido anterior.
        $resultado = wp_update_post(wp_slash(['ID' => $id, 'post_content' => $bloques]), true);
    } finally {
        if ($avisos !== null) {
            $GLOBALS['wp_filter']['save_post_page'] = $avisos;
        }
    }
    if (is_wp_error($resultado) || !$resultado) {
        return 'error';
    }
    delete_post_meta($id, '_elementor_edit_mode');
    update_post_meta($id, '_almanzora_convertida', current_time('mysql'));
    return 'convertida';
}

/** Las páginas publicadas que Astro puede pintar: hechas con bloques y sin contraseña. */
function paginas_de_bloques(): array
{
    $paginas = get_posts([
        'post_type' => 'page',
        'post_status' => 'publish',
        'has_password' => false,
        'numberposts' => -1,
        'orderby' => 'ID',
        'order' => 'ASC',
    ]);
    $lista = [];
    foreach ($paginas as $pagina) {
        if (get_post_meta($pagina->ID, '_elementor_edit_mode', true) === 'builder') {
            continue;
        }
        if (!get_post_meta($pagina->ID, '_almanzora_convertida', true) && !str_contains($pagina->post_content, '<!-- wp:')) {
            continue; // Restos clásicos como los visores de PDF antiguos.
        }
        $lista[] = [
            'id' => $pagina->ID,
            'slug' => $pagina->post_name,
            'modificada' => mysql_to_rfc3339($pagina->post_modified_gmt),
        ];
    }
    return $lista;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/paginas', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => fn () => respuesta_publica(paginas_de_bloques()),
    ]);
});

/* ---------- Rank Math de cada página: título, descripción e imagen para redes ---------- */

/**
 * Lo que se escribe en la caja de Rank Math de una página. La web lo usa en
 * `<title>`, la descripción y la tarjeta al compartir; lo que falte, null, y la
 * web pone lo suyo. Hasta el 22-dic solo salía en las noticias.
 */
function seo_de_pagina(int $id): array
{
    $meta = fn (string $clave) => texto_limpio(get_post_meta($id, $clave, true));
    $robots = get_post_meta($id, 'rank_math_robots', true);
    $protegida = post_password_required($id);
    return [
        'titulo' => resolver_variables_seo($meta('rank_math_title'), $id),
        'descripcion' => $protegida ? null : resolver_variables_seo($meta('rank_math_description'), $id),
        'imagen' => $protegida ? null : url_o_nulo(get_post_meta($id, 'rank_math_facebook_image', true)),
        'noindex' => is_array($robots) && in_array('noindex', $robots, true),
    ];
}

add_action('rest_api_init', function () {
    $texto = ['type' => ['string', 'null']];
    register_rest_field('page', 'almanzora_seo', [
        'get_callback' => fn (array $datos) => seo_de_pagina((int) $datos['id']),
        'schema' => [
            'description' => 'Rank Math de la página para la web pública.',
            'type' => 'object',
            'context' => ['view', 'edit'],
            'readonly' => true,
            'properties' => ['titulo' => $texto, 'descripcion' => $texto, 'imagen' => $texto, 'noindex' => ['type' => 'boolean']],
        ],
    ]);
});

/* ---------- [aa_ediciones]: las tarjetas de los cuadernillos ---------- */

/**
 * Las portadas de los cuadernillos, sin scripts ni estilos en línea: el aspecto
 * lo pone Astro. Admite `coleccion` y `limite`, como el atajo original.
 */
function tarjetas_cuadernillos($atributos): string
{
    $a = shortcode_atts(['coleccion' => '', 'limite' => -1], $atributos, 'aa_ediciones');
    $coleccion = sanitize_title((string) $a['coleccion']);
    $lista = array_values(array_filter(cuadernillos(),
        fn (array $c) => $coleccion === '' || in_array($coleccion, $c['colecciones'], true)));
    if ((int) $a['limite'] > 0) {
        $lista = array_slice($lista, 0, (int) $a['limite']);
    }
    if (!$lista) {
        return '';
    }
    $html = '<div class="almanzora-cuadernillos">';
    foreach ($lista as $c) {
        $destino = ' href="' . esc_url($c['url']) . '"' . ($c['nuevaPestana'] ? ' target="_blank" rel="noopener"' : '');
        $html .= '<figure class="almanzora-cuadernillo">';
        if ($c['portada']) {
            $html .= '<a' . $destino . '><img src="' . esc_url($c['portada']) . '" alt=""></a>';
        }
        $html .= '<figcaption><a' . $destino . '>' . esc_html($c['titulo']) . '</a>'
            . ($c['tipo'] !== '' ? ' ' . esc_html($c['tipo']) : '') . '</figcaption></figure>';
    }
    return $html . '</div>';
}

/* ---------- [aal_flipbook]: el libro de la feria ---------- */

/** El flipbook publicado y sin contraseña con ese número, si tiene PDF. */
function flipbook_con_pdf(int $id): ?array
{
    foreach (flipbooks() as $flipbook) {
        if ($id > 0 && $flipbook['id'] === $id && $flipbook['pdf'] !== null) {
            return $flipbook;
        }
    }
    return null;
}

function con_version(string $url): string
{
    // La fecha del fichero: si se cambia el PDF y conserva el nombre, la dirección es otra
    // y ni Cloudflare ni el navegador dan el viejo (22-dic).
    $subidas = wp_get_upload_dir();
    $base = $subidas['baseurl'] . '/';
    if (!str_starts_with($url, $base) || str_contains($url, '..') || str_contains($url, '?')) {
        return $url;
    }
    $fecha = @filemtime($subidas['basedir'] . '/' . rawurldecode(substr($url, strlen($base))));
    return $fecha ? $url . '?v=' . $fecha : $url;
}

/**
 * La tarjeta del PDF con la marca `almanzora-flipbook`: Astro la convierte en el
 * libro que pasa páginas y, si el navegador no puede, queda la tarjeta. El visor
 * del plugin no sirve aquí: es un esqueleto que montan scripts de otros dominios
 * dentro de WordPress, y en Astro se quedaba en «Preparando cuadernillo…».
 */
function marcado_flipbook($atributos): string
{
    $a = shortcode_atts(['id' => 0], $atributos, 'aal_flipbook');
    $libro = flipbook_con_pdf(absint($a['id']));
    if ($libro === null) {
        return '';
    }
    $pdf = esc_url(con_version($libro['pdf']));
    return '<div class="wp-block-file almanzora-flipbook"><a href="' . $pdf . '">' . esc_html($libro['titulo']) . '</a>'
        . '<a href="' . $pdf . '" class="wp-block-file__button">Abrir el PDF</a></div>';
}

// Los plugins de los cuadernillos y de los flipbooks registran sus atajos al cargarse; aquí se sustituyen.
add_action('init', function () {
    remove_shortcode('aa_ediciones');
    add_shortcode('aa_ediciones', __NAMESPACE__ . '\\tarjetas_cuadernillos');
    foreach (['aal_flipbook', 'actualidad_flipbook'] as $atajo) {
        remove_shortcode($atajo);
        add_shortcode($atajo, __NAMESPACE__ . '\\marcado_flipbook');
    }
}, 20);
