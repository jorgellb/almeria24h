<?php
/**
 * Medios (D6): las fotos se suben sin ubicación GPS ni datos de cámara, y cada
 * medio lleva crédito y licencia.
 *
 * Al subir un JPEG o un WebP se gira según la orientación de la cámara y se
 * vuelve a codificar con GD, que no copia EXIF, XMP ni IPTC (el IPTC también
 * puede llevar la ciudad y el lugar). Del JPEG se conserva el perfil de color.
 * GD y no Imagick: GD está en el contenedor de la web y en el de wp-cli, y en
 * este último Imagick no lee ningún formato. Si una foto con GPS no se puede
 * limpiar, se rechaza: es preferible a publicar dónde vive alguien. Eso vale
 * también para los formatos que no se limpian (HEIC del iPhone, AVIF, PNG,
 * TIFF…): sin GPS entran tal cual, con GPS no. El título, el pie, el crédito y
 * el copyright del IPTC de agencia se leen antes de limpiar y se le dan a
 * WordPress, que los pone en el título y el pie del medio. En los vídeos y audios
 * del móvil, la ubicación se pone a cero sin volver a codificar (inc/medios-video.php).
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Las mismas licencias que `src/lib/cms/mediosTipos.ts`. */
const LICENCIAS = [
    'propia' => 'Propia del diario',
    'agencia' => 'Agencia (EFE, Reuters…)',
    'cedida' => 'Cedida',
    'libre' => 'Libre / dominio público',
];
const LICENCIAS_QUE_CADUCAN = ['agencia', 'cedida'];
const TIPOS_SIN_METADATOS = ['image/jpeg', 'image/webp'];
const MAX_CREDITO = 120;
/**
 * Lo máximo que se puede subir. PHP admite 300 MB, pero el gestor va detrás de
 * Cloudflare, que en el plan gratuito corta cada petición a los 100 MB (comprobado el
 * 17-dic-2026: 99 pasan, 101 no) y solo lo dice al final de la subida. Con este tope
 * WordPress avisa al elegir el archivo. Un informativo en MP3 ronda los 90 MB.
 */
const MAX_SUBIDA = 99 * MB_IN_BYTES;

add_filter('upload_size_limit', fn ($limite) => min((int) $limite, MAX_SUBIDA));

/** Las cabeceras de un JPEG hasta donde empieza la imagen, como [marca, segmento completo]. */
function segmentos_jpeg(string $jpeg): array
{
    $segmentos = [];
    if (strncmp($jpeg, "\xFF\xD8", 2) !== 0) {
        return $segmentos;
    }
    for ($i = 2, $total = strlen($jpeg); $i + 4 <= $total && $jpeg[$i] === "\xFF";) {
        $marca = ord($jpeg[$i + 1]);
        if ($marca === 0xDA || $marca === 0xD9) {
            break; // Empieza la imagen: ya no hay más cabeceras.
        }
        $largo = unpack('n', $jpeg, $i + 2)[1];
        $segmentos[] = [$marca, substr($jpeg, $i, 2 + $largo)];
        $i += 2 + $largo;
    }
    return $segmentos;
}

/** El EXIF y el XMP de un JPEG (bloques APP1) o de un WebP (bloques «EXIF» y «XMP »). */
function bloques_de_metadatos(string $datos): array
{
    $bloques = [];
    foreach (segmentos_jpeg($datos) as [$marca, $segmento]) {
        if ($marca === 0xE1) {
            $bloques[] = substr($segmento, 4);
        }
    }
    if (strncmp($datos, 'RIFF', 4) === 0 && substr($datos, 8, 4) === 'WEBP') {
        for ($i = 12, $total = strlen($datos); $i + 8 <= $total;) {
            $tamano = unpack('V', $datos, $i + 4)[1];
            if (in_array(substr($datos, $i, 4), ['EXIF', 'XMP '], true)) {
                $bloques[] = substr($datos, $i + 8, $tamano);
            }
            $i += 8 + $tamano + ($tamano & 1);
        }
    }
    return $bloques;
}

/** El primer directorio de un TIFF (el de un EXIF) apunta a un directorio GPS (etiqueta 0x8825). */
function gps_en_tiff(string $tiff): bool
{
    $orden = substr($tiff, 0, 2);
    if (($orden !== 'II' && $orden !== 'MM') || strlen($tiff) < 8) {
        return false;
    }
    [$corto, $largo] = $orden === 'II' ? ['v', 'V'] : ['n', 'N'];
    $directorio = unpack($largo, $tiff, 4)[1];
    if ($directorio + 2 > strlen($tiff)) {
        return false;
    }
    $entradas = unpack($corto, $tiff, $directorio)[1];
    if ($entradas === 0 || $entradas > 1000) {
        return false; // No es un directorio de verdad: un EXIF lleva unas decenas de entradas.
    }
    for ($k = 0; $k < $entradas && $directorio + 14 + 12 * $k <= strlen($tiff); $k++) {
        $entrada = $directorio + 2 + 12 * $k;
        // La etiqueta GPS es un único LONG (o IFD) que apunta a su directorio.
        if (unpack($corto, $tiff, $entrada)[1] === 0x8825 && in_array(unpack($corto, $tiff, $entrada + 2)[1], [4, 13], true)
            && unpack($largo, $tiff, $entrada + 4)[1] === 1) {
            return true;
        }
    }
    return false;
}

/**
 * La foto lleva alguna etiqueta de ubicación GPS. `exif_read_data` no lee un
 * WebP ni una foto dañada: por eso también se miran las cabeceras a mano. En
 * HEIC, AVIF, PNG o TIFF el EXIF va en una caja o un bloque propio: se busca su
 * cabecera TIFF en todo el fichero, y el XMP por su texto.
 */
function tiene_gps(string $ruta): bool
{
    if (!is_readable($ruta)) {
        return false;
    }
    if (function_exists('exif_read_data')) {
        $datos = @exif_read_data($ruta, 'GPS', true);
        if (is_array($datos) && !empty($datos['GPS'])) {
            return true;
        }
    }
    $datos = (string) @file_get_contents($ruta);
    foreach (bloques_de_metadatos($datos) as $bloque) {
        $tiff = str_starts_with($bloque, "Exif\0\0") ? substr($bloque, 6) : $bloque;
        if (gps_en_tiff($tiff) || str_contains($bloque, 'GPSLatitude')) {
            return true;
        }
    }
    if (str_contains($datos, 'GPSLatitude')) {
        return true;
    }
    foreach (["II*\0", "MM\0*"] as $cabecera) {
        for ($desde = 0, $vistas = 0; $vistas < 64 && ($donde = strpos($datos, $cabecera, $desde)) !== false; $vistas++) {
            if (gps_en_tiff(substr($datos, $donde, 65536))) {
                return true;
            }
            $desde = $donde + 1;
        }
    }
    return false;
}

/**
 * Gira la imagen como dice la etiqueta Orientation de la cámara (1 a 8).
 * `imagerotate` gira en sentido contrario a las agujas del reloj.
 */
function orientar(\GdImage $imagen, int $orientacion): \GdImage|false
{
    $giro = [3 => 180, 4 => 180, 5 => 270, 6 => 270, 7 => 90, 8 => 90][$orientacion] ?? 0;
    if ($giro !== 0) {
        $imagen = imagerotate($imagen, $giro, 0);
        if ($imagen === false) {
            return false;
        }
    }
    if (in_array($orientacion, [2, 4, 5, 7], true) && !imageflip($imagen, IMG_FLIP_HORIZONTAL)) {
        return false;
    }
    return $imagen;
}

/** Los segmentos APP2 del perfil de color de un JPEG, tal cual; '' si no tiene. */
function perfil_de_color_jpeg(string $jpeg): string
{
    $perfil = '';
    foreach (segmentos_jpeg($jpeg) as [$marca, $segmento]) {
        if ($marca === 0xE2 && substr($segmento, 4, 12) === "ICC_PROFILE\0") {
            $perfil .= $segmento;
        }
    }
    return $perfil;
}

/** Mete el perfil de color detrás de la cabecera JFIF del JPEG que escribe GD. */
function con_perfil_de_color(string $jpeg, string $perfil): string
{
    if ($perfil === '') {
        return $jpeg;
    }
    $donde = substr($jpeg, 2, 2) === "\xFF\xE0" ? 4 + unpack('n', $jpeg, 4)[1] : 2;
    return substr($jpeg, 0, $donde) . $perfil . substr($jpeg, $donde);
}

/**
 * Si GD puede abrir la foto sin pasarse de memoria: unos 5 bytes por píxel, el
 * doble si hay que girarla, más el fichero leído. Pasarse para PHP de golpe, y
 * el original, con su GPS, se quedaría en uploads.
 */
function cabe_en_memoria(string $ruta, bool $girar): bool
{
    $medidas = @getimagesize($ruta);
    [$ancho, $alto] = is_array($medidas) ? [(int) $medidas[0], (int) $medidas[1]] : [0, 0];
    $limite = wp_convert_hr_to_bytes((string) ini_get('memory_limit'));
    $necesaria = 2 * (int) @filesize($ruta) + $ancho * $alto * 5 * ($girar ? 2 : 1);
    $cabe = $limite <= 0 || memory_get_usage() + $necesaria < $limite;
    return (bool) apply_filters('almanzora_foto_cabe', $cabe, $ancho, $alto);
}

/**
 * Reescribe la foto derecha y sin metadatos, a calidad 90. Devuelve true si la
 * reescribió; si algo falla, false y el fichero queda como estaba.
 */
function limpiar_metadatos(string $ruta, string $tipo): bool
{
    if (!in_array($tipo, TIPOS_SIN_METADATOS, true) || !function_exists('imagecreatefromstring')) {
        return false;
    }
    $temporal = $ruta . '.limpia';
    try {
        // Lo mismo que hace WordPress antes de redimensionar: una foto de móvil ocupa mucho en memoria.
        wp_raise_memory_limit('image');
        $exif = $tipo === 'image/jpeg' ? @exif_read_data($ruta) : false;
        $orientacion = (int) (is_array($exif) ? ($exif['Orientation'] ?? 1) : 1);
        if (!cabe_en_memoria($ruta, $orientacion >= 3)) {
            return false;
        }
        $original = @file_get_contents($ruta);
        if ($original === false) {
            return false;
        }
        $imagen = @imagecreatefromstring($original);
        if ($imagen === false) {
            return false;
        }
        $imagen = orientar($imagen, $orientacion);
        if ($imagen === false) {
            return false;
        }
        $escrita = $tipo === 'image/webp' ? imagewebp($imagen, $temporal, 90) : imagejpeg($imagen, $temporal, 90);
        unset($imagen);
        if (!$escrita) {
            @unlink($temporal);
            return false;
        }
        if ($tipo === 'image/jpeg') {
            $limpia = file_get_contents($temporal);
            if ($limpia === false || file_put_contents($temporal, con_perfil_de_color($limpia, perfil_de_color_jpeg($original))) === false) {
                @unlink($temporal);
                return false;
            }
        }
        // A un fichero aparte y luego se cambia por el original: si algo falla, el original queda intacto.
        if (!rename($temporal, $ruta)) {
            @unlink($temporal);
            return false;
        }
        return true;
    } catch (\Throwable $error) {
        @unlink($temporal);
        return false;
    }
}

/**
 * Los datos de agencia (IPTC) de cada fichero subido, leídos antes de limpiarlo.
 * Con `$datos` los guarda; sin él, devuelve los de esa ruta.
 */
function datos_de_agencia(string $ruta, ?array $datos = null): array
{
    static $guardados = [];
    if ($datos !== null) {
        $guardados[$ruta] = $datos;
    }
    return $guardados[$ruta] ?? [];
}

add_filter('wp_handle_upload', function (array $subida) {
    $tipo = (string) ($subida['type'] ?? '');
    if (isset($subida['error']) || empty($subida['file']) || !str_starts_with($tipo, 'image/')) {
        return $subida;
    }
    $limpiable = in_array($tipo, TIPOS_SIN_METADATOS, true);
    if ($tipo === 'image/jpeg') {
        require_once ABSPATH . 'wp-admin/includes/image.php';
        $leidos = wp_read_image_metadata($subida['file']);
        if (is_array($leidos)) {
            datos_de_agencia($subida['file'], array_intersect_key($leidos, array_flip(['title', 'caption', 'credit', 'copyright', 'keywords'])));
        }
    }
    if ($limpiable) {
        limpiar_metadatos($subida['file'], $tipo);
    }
    // Se comprueba siempre después: si queda GPS, por la razón que sea, la foto no entra.
    if (!tiene_gps($subida['file'])) {
        return $subida;
    }
    @unlink($subida['file']);
    return ['error' => $limpiable
        ? 'No se ha podido quitar la ubicación GPS de la foto. Pásala a JPEG (más pequeña, si es muy grande) y vuelve a subirla.'
        : 'Esta foto lleva la ubicación GPS y en este formato no se puede quitar. Pásala a JPEG y vuelve a subirla.'];
}, 5);

/*
 * Vídeos y audios del móvil: la ubicación donde se grabaron se pone a cero en el propio
 * fichero (inc/medios-video.php). Si no se puede, el fichero no entra, como las fotos.
 */
add_filter('wp_handle_upload', function (array $subida) {
    $tipo = (string) ($subida['type'] ?? '');
    if (isset($subida['error']) || empty($subida['file'])
        || !(str_starts_with($tipo, 'video/') || in_array($tipo, ['audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/3gpp'], true))) {
        return $subida;
    }
    if (quitar_ubicacion_de_video($subida['file']) !== 'error') {
        return $subida;
    }
    @unlink($subida['file']);
    return ['error' => 'No se ha podido quitar de este archivo la ubicación donde se grabó. Desactiva la ubicación al compartirlo desde el móvil, o pásalo a otro formato, y vuelve a subirlo.'];
}, 5);

// WordPress lee el título y el pie del fichero ya limpio: se le dan los de agencia guardados antes.
add_filter('wp_read_image_metadata', function ($meta, $ruta) {
    if (!is_array($meta)) {
        return $meta;
    }
    foreach (datos_de_agencia((string) $ruta) as $campo => $valor) {
        if (empty($meta[$campo]) && !empty($valor)) {
            $meta[$campo] = $valor;
        }
    }
    return $meta;
}, 10, 2);

/* ---------- Crédito y licencia ---------- */

function credito_de(int $adjunto): ?string
{
    if ($adjunto <= 0) {
        return null;
    }
    $credito = trim((string) get_post_meta($adjunto, 'almanzora_credito', true));
    return $credito === '' ? null : $credito;
}

function licencia_caducada(int $adjunto): bool
{
    $hasta = (string) get_post_meta($adjunto, 'almanzora_licencia_hasta', true);
    return $hasta !== '' && in_array(get_post_meta($adjunto, 'almanzora_licencia', true), LICENCIAS_QUE_CADUCAN, true)
        && $hasta < wp_date('Y-m-d');
}

add_filter('attachment_fields_to_edit', function (array $campos, \WP_Post $adjunto) {
    $id = $adjunto->ID;
    $licencia = (string) get_post_meta($id, 'almanzora_licencia', true);
    $opciones = '<option value="">—</option>';
    foreach (LICENCIAS as $valor => $etiqueta) {
        $opciones .= '<option value="' . esc_attr($valor) . '"' . selected($licencia, $valor, false) . '>' . esc_html($etiqueta) . '</option>';
    }
    $campos['almanzora_credito'] = [
        'label' => 'Crédito',
        'input' => 'text',
        'value' => (string) get_post_meta($id, 'almanzora_credito', true),
        'helps' => 'Sale en la noticia como «Foto: …». Por ejemplo, «EFE / Nombre» o «Cedida por el Ayuntamiento».',
    ];
    $campos['almanzora_licencia'] = [
        'label' => 'Licencia',
        'input' => 'html',
        'html' => '<select name="attachments[' . $id . '][almanzora_licencia]" id="attachments-' . $id . '-almanzora_licencia">' . $opciones . '</select>',
    ];
    $campos['almanzora_licencia_hasta'] = [
        'label' => 'Licencia hasta',
        'input' => 'html',
        'html' => '<input type="date" name="attachments[' . $id . '][almanzora_licencia_hasta]" id="attachments-' . $id
            . '-almanzora_licencia_hasta" value="' . esc_attr((string) get_post_meta($id, 'almanzora_licencia_hasta', true)) . '">',
        'helps' => 'Solo para agencia o cedida. Pasada la fecha, la biblioteca la marca como caducada.',
    ];
    return $campos;
}, 10, 2);

add_filter('attachment_fields_to_save', function (array $post, array $campos) {
    $id = (int) ($post['ID'] ?? 0);
    if ($id <= 0) {
        return $post;
    }
    if (array_key_exists('almanzora_credito', $campos)) {
        update_post_meta($id, 'almanzora_credito', mb_substr(sanitize_text_field((string) $campos['almanzora_credito']), 0, MAX_CREDITO));
    }
    if (array_key_exists('almanzora_licencia', $campos)) {
        $licencia = (string) $campos['almanzora_licencia'];
        update_post_meta($id, 'almanzora_licencia', isset(LICENCIAS[$licencia]) ? $licencia : '');
    }
    if (array_key_exists('almanzora_licencia_hasta', $campos)) {
        $hasta = (string) $campos['almanzora_licencia_hasta'];
        $valida = preg_match('/^\d{4}-\d{2}-\d{2}$/', $hasta) && checkdate((int) substr($hasta, 5, 2), (int) substr($hasta, 8, 2), (int) substr($hasta, 0, 4));
        update_post_meta($id, 'almanzora_licencia_hasta', $valida ? $hasta : '');
    }
    return $post;
}, 10, 2);

add_filter('manage_media_columns', function (array $columnas) {
    $columnas['almanzora_licencia'] = 'Licencia';
    return $columnas;
});

add_action('manage_media_custom_column', function (string $columna, int $id) {
    if ($columna !== 'almanzora_licencia') {
        return;
    }
    $licencia = (string) get_post_meta($id, 'almanzora_licencia', true);
    echo esc_html(LICENCIAS[$licencia] ?? '—');
    $hasta = (string) get_post_meta($id, 'almanzora_licencia_hasta', true);
    if ($hasta !== '' && in_array($licencia, LICENCIAS_QUE_CADUCAN, true)) {
        echo licencia_caducada($id)
            ? ' <strong style="color:#b32d2e">caducada</strong>'
            : '<br><span class="description">hasta ' . esc_html(wp_date('j M Y', strtotime($hasta))) . '</span>';
    }
}, 10, 2);
