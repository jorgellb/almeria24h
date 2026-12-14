<?php
/**
 * El asistente en la biblioteca de medios: «Sugerir texto alternativo» en las
 * fotos y «Transcribir» en los audios.
 *
 * El texto alternativo lo escribe Astro (`/api/gestor/alt`), que ya sabe hablar
 * con el modelo: el gestor solo le manda una copia pequeña de la foto con la
 * clave compartida. La transcripción va directa al servicio de Whisper (Groq por
 * defecto) con su propia clave. Las dos guardan lo que reciben, y quien está
 * delante lo revisa.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const MAX_AUDIO_BYTES = 26214400; // 25 MB: lo que admite el servicio de transcripción.
const MAX_FOTO_IA = 400000;        // El mismo tope que aplica Astro al `data:` de la foto.
const LIMITE_IA = 60;              // Peticiones por minuto y usuario: cada una cuesta dinero.

/** La dirección de la web en Astro, sin barra final; '' si no está configurada. */
function frente(): string
{
    return rtrim((string) getenv('ALMANZORA_FRENTE'), '/');
}

/**
 * Una copia de la foto a 768 px de ancho como mucho, en JPEG de calidad 80 y como
 * `data:`. Con eso el modelo describe igual que con el original y cuesta mucho
 * menos. Null si no es una imagen, no se puede leer o la copia pasa del tope.
 */
function foto_reducida(int $id): ?string
{
    $ruta = get_attached_file($id);
    if (!$ruta || !is_readable($ruta) || !wp_attachment_is_image($id)) {
        return null;
    }
    $editor = wp_get_image_editor($ruta);
    if (is_wp_error($editor)) {
        return null;
    }
    if ((int) ($editor->get_size()['width'] ?? 0) > 768 && is_wp_error($editor->resize(768, null))) {
        return null;
    }
    $editor->set_quality(80);
    $temporal = wp_tempnam('almanzora-alt');
    $guardada = null;
    try {
        $guardada = $editor->save($temporal, 'image/jpeg');
        if (is_wp_error($guardada)) {
            return null;
        }
        $bytes = file_get_contents($guardada['path']);
        if ($bytes === false) {
            return null;
        }
        $imagen = 'data:image/jpeg;base64,' . base64_encode($bytes);
        return strlen($imagen) <= MAX_FOTO_IA ? $imagen : null;
    } finally {
        // El editor cambia la extensión al guardar como JPEG: se borran los dos nombres.
        @unlink($temporal);
        if (is_array($guardada) && !empty($guardada['path'])) {
            @unlink($guardada['path']);
        }
    }
}

/** Cuenta una petición del usuario. False si ya lleva LIMITE_IA en el último minuto. */
function limite_ia(int $usuario): bool
{
    $clave = 'almanzora_ia_' . $usuario;
    $ahora = time();
    $cupo = get_transient($clave);
    if (!is_array($cupo) || $ahora - (int) ($cupo[0] ?? 0) >= MINUTE_IN_SECONDS) {
        $cupo = [$ahora, 0];
    }
    if ((int) $cupo[1] >= LIMITE_IA) {
        return false;
    }
    set_transient($clave, [$cupo[0], (int) $cupo[1] + 1], MINUTE_IN_SECONDS);
    return true;
}

/** Pide a Astro el texto alternativo de una foto y lo guarda. */
function sugerir_alt(int $id)
{
    $clave = (string) getenv('ALMANZORA_CLAVE');
    if (frente() === '' || $clave === '') {
        return new \WP_Error('almanzora_ia', 'Falta la dirección de la web o la clave compartida.', ['status' => 503]);
    }
    $imagen = foto_reducida($id);
    if ($imagen === null) {
        return new \WP_Error('almanzora_ia', 'No se ha podido preparar la foto para describirla.', ['status' => 502]);
    }
    // El titular de la noticia a la que pertenece ayuda a nombrar lo que se ve (un sitio, un acto).
    $padre = (int) wp_get_post_parent_id($id);
    $contexto = $padre ? mb_substr(wp_strip_all_tags((string) get_post_field('post_title', $padre)), 0, 200) : '';

    $respuesta = wp_remote_post(frente() . '/api/gestor/alt', [
        'timeout' => 30,
        'headers' => ['content-type' => 'application/json', 'x-almanzora-clave' => $clave],
        'body' => wp_json_encode(['imagen' => $imagen, 'contexto' => $contexto]),
    ]);
    if (is_wp_error($respuesta)) {
        return new \WP_Error('almanzora_ia', 'La web no ha contestado. Inténtalo otra vez en un momento.', ['status' => 502]);
    }
    $codigo = (int) wp_remote_retrieve_response_code($respuesta);
    $datos = json_decode((string) wp_remote_retrieve_body($respuesta), true);
    $alt = is_array($datos) && is_string($datos['alt'] ?? null) ? sanitize_text_field($datos['alt']) : '';
    if ($codigo !== 200 || $alt === '') {
        $motivo = $codigo === 429
            ? 'Se han pedido demasiadas descripciones seguidas. Espera un minuto.'
            : 'No se ha podido describir la foto. Inténtalo otra vez.';
        return new \WP_Error('almanzora_ia', $motivo, ['status' => 502]);
    }
    update_post_meta($id, '_wp_attachment_image_alt', $alt);
    return ['alt' => $alt];
}

/** Manda el audio al servicio de transcripción y guarda el texto en su descripción. */
function transcribir_audio(int $id)
{
    $tipo = (string) get_post_mime_type($id);
    if (!str_starts_with($tipo, 'audio/')) {
        return new \WP_Error('almanzora_ia', 'Solo se pueden transcribir audios.', ['status' => 400]);
    }
    $clave = (string) getenv('ALMANZORA_TRANSCRIPCION_CLAVE');
    if ($clave === '') {
        return new \WP_Error('almanzora_ia', 'Falta la clave de transcripción.', ['status' => 503]);
    }
    $ruta = get_attached_file($id);
    if (!$ruta || !is_readable($ruta)) {
        return new \WP_Error('almanzora_ia', 'No se encuentra el fichero del audio.', ['status' => 404]);
    }
    $bytes = (int) filesize($ruta);
    if ($bytes > MAX_AUDIO_BYTES) {
        $megas = number_format_i18n(ceil($bytes / 1048576));
        return new \WP_Error('almanzora_ia', "El audio pesa $megas MB y el servicio admite 25.", ['status' => 413]);
    }
    $audio = file_get_contents($ruta);
    if ($audio === false) {
        return new \WP_Error('almanzora_ia', 'No se ha podido leer el audio.', ['status' => 500]);
    }

    $limite = 'almanzora-' . wp_generate_password(24, false);
    $campos = [
        'model' => getenv('ALMANZORA_TRANSCRIPCION_MODELO') ?: 'whisper-large-v3-turbo',
        'language' => 'es',
        'response_format' => 'json',
    ];
    $cuerpo = '';
    foreach ($campos as $nombre => $valor) {
        $cuerpo .= "--$limite\r\nContent-Disposition: form-data; name=\"$nombre\"\r\n\r\n$valor\r\n";
    }
    // El servicio reconoce el formato por la extensión del nombre.
    $fichero = sanitize_file_name(wp_basename($ruta));
    $cuerpo .= "--$limite\r\nContent-Disposition: form-data; name=\"file\"; filename=\"$fichero\"\r\n"
        . "Content-Type: $tipo\r\n\r\n" . $audio . "\r\n--$limite--\r\n";
    unset($audio);

    // Un audio largo tarda: que PHP no corte antes que la espera de la petición.
    if (function_exists('set_time_limit')) {
        @set_time_limit(300);
    }
    $respuesta = wp_remote_post(getenv('ALMANZORA_TRANSCRIPCION_URL') ?: 'https://api.groq.com/openai/v1/audio/transcriptions', [
        'timeout' => 240,
        'headers' => ['Authorization' => 'Bearer ' . $clave, 'Content-Type' => "multipart/form-data; boundary=$limite"],
        'body' => $cuerpo,
    ]);
    unset($cuerpo);
    if (is_wp_error($respuesta)) {
        return new \WP_Error('almanzora_ia', 'El servicio de transcripción no ha contestado. Inténtalo otra vez.', ['status' => 502]);
    }
    $codigo = (int) wp_remote_retrieve_response_code($respuesta);
    $datos = json_decode((string) wp_remote_retrieve_body($respuesta), true);
    $texto = is_array($datos) ? sanitize_textarea_field((string) ($datos['text'] ?? '')) : '';
    if ($codigo !== 200 || trim($texto) === '') {
        $motivo = $codigo === 429
            ? 'El servicio de transcripción está saturado. Espera un minuto.'
            : 'No se ha podido transcribir el audio. Inténtalo otra vez.';
        return new \WP_Error('almanzora_ia', $motivo, ['status' => 502]);
    }
    $guardado = wp_update_post(['ID' => $id, 'post_content' => trim($texto)], true);
    if (is_wp_error($guardado)) {
        return new \WP_Error('almanzora_ia', 'No se ha podido guardar la transcripción.', ['status' => 500]);
    }
    return ['texto' => trim($texto)];
}

/** Quien puede editar el medio, y sin pasarse de LIMITE_IA por minuto. */
function permiso_ia(\WP_REST_Request $peticion)
{
    $id = (int) $peticion['id'];
    if (!current_user_can('upload_files') || get_post_type($id) !== 'attachment' || !current_user_can('edit_post', $id)) {
        return false;
    }
    if (!limite_ia(get_current_user_id())) {
        return new \WP_Error('almanzora_limite', 'Demasiadas peticiones seguidas. Espera un minuto.', ['status' => 429]);
    }
    return true;
}

add_action('rest_api_init', function () {
    foreach (['alt' => __NAMESPACE__ . '\\sugerir_alt', 'transcripcion' => __NAMESPACE__ . '\\transcribir_audio'] as $accion => $funcion) {
        register_rest_route('almanzora/v1', '/medios/(?P<id>\d+)/' . $accion, [
            'methods' => 'POST',
            'callback' => fn (\WP_REST_Request $peticion) => rest_ensure_response($funcion((int) $peticion['id'])),
            'permission_callback' => __NAMESPACE__ . '\\permiso_ia',
        ]);
    }
});

/* ---------- Los botones en la ficha del medio ---------- */

add_filter('attachment_fields_to_edit', function (array $campos, \WP_Post $adjunto) {
    $es_imagen = wp_attachment_is_image($adjunto);
    $es_audio = str_starts_with((string) $adjunto->post_mime_type, 'audio/');
    if ((!$es_imagen && !$es_audio) || !current_user_can('upload_files')) {
        return $campos;
    }
    $campos['almanzora_ia'] = [
        'label' => $es_imagen ? 'Asistente' : 'Transcripción',
        'input' => 'html',
        'html' => sprintf(
            '<button type="button" class="button almanzora-ia" data-id="%d" data-accion="%s">%s</button> '
            . '<span class="almanzora-ia-estado" role="status"></span>',
            $adjunto->ID,
            $es_imagen ? 'alt' : 'transcripcion',
            $es_imagen ? 'Sugerir texto alternativo' : 'Transcribir'
        ),
        'helps' => $es_imagen
            ? 'Escribe una propuesta en «Texto alternativo» y la guarda. Revísala: el modelo puede equivocarse.'
            : 'Escribe en «Descripción» lo que se oye y lo guarda. Con audios largos tarda unos minutos.',
    ];
    return $campos;
}, 10, 2);

function cargar_medios_ia(): void
{
    wp_enqueue_script(
        'almanzora-astro-medios-ia',
        plugins_url('medios-ia.js', dirname(__DIR__) . '/almanzora-astro.php'),
        ['wp-api-fetch'],
        '1.3.0',
        true
    );
}

// La biblioteca en cuadrícula y el editor de entradas cargan el selector de medios.
add_action('wp_enqueue_media', __NAMESPACE__ . '\\cargar_medios_ia');
// La ficha «Editar medio» no siempre lo carga.
add_action('admin_enqueue_scripts', function (string $pantalla) {
    if ($pantalla === 'post.php' && get_post_type() === 'attachment') {
        cargar_medios_ia();
    }
});
