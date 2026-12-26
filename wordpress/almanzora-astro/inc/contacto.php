<?php
/**
 * Mensajes del formulario de contacto de la web.
 *
 * El lector escribe en /contacto de Astro. Astro aplica sus defensas (límite por
 * IP, señuelo y topes) y manda el mensaje aquí con la clave compartida. Cada
 * mensaje se guarda como un «Mensaje» privado del escritorio, con su estado y
 * una nota, y se avisa por correo: a publicidad o a la redacción según de qué
 * se trate, siempre con copia al correo general. Ni la IP ni el navegador del
 * lector llegan al gestor.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const ESTADOS_MENSAJE = ['nuevo', 'en-curso', 'cerrado', 'descartado'];
const INTENCIONES_CONTACTO = ['anunciarse', 'redaccion', 'institucional'];
const ETIQUETAS_INTENCION = [
    'anunciarse' => 'Quiere anunciarse',
    'redaccion' => 'Tiene una noticia',
    'institucional' => 'Nota de prensa o convocatoria',
];
const ETIQUETAS_ESTADO = [
    'nuevo' => 'Nuevo',
    'en-curso' => 'En curso',
    'cerrado' => 'Cerrado',
    'descartado' => 'Descartado',
];
/**
 * A quién va cada mensaje (Jorge, 18-dic): lo de anunciarse a publicidad; las
 * noticias y las notas de prensa a la redacción, que es quien lleva la agenda.
 * Y una copia de todos, sea del apartado que sea, al correo general.
 *
 * Son los de fábrica: cada uno se cambia en Ajustes → «Mensajes del formulario»
 * (opciones `almanzora_contacto_{buzón}`), y uno vacío o mal escrito vuelve a
 * este.
 */
const BUZONES_CONTACTO = [
    'publicidad' => 'publicidad@grupoactualidadalmanzora.com',
    'redaccion' => 'redaccion@grupoactualidadalmanzora.com',
    'copia' => 'actualidadalmanzora@gmail.com',
];
const BUZON_DE_INTENCION = [
    'anunciarse' => 'publicidad',
    'redaccion' => 'redaccion',
    'institucional' => 'redaccion',
];
/** Los mismos topes que /api/contacto de Astro. */
const TOPES_CONTACTO = ['nombre' => 120, 'email' => 160, 'telefono' => 30, 'empresa' => 140, 'servicio' => 60,
    'presupuesto' => 40, 'mensaje' => 3000, 'origen' => 200];
const CAMPOS_MENSAJE = ['intencion', 'nombre', 'email', 'telefono', 'empresa', 'servicio', 'presupuesto', 'origen'];

add_action('init', function () {
    $permiso = 'edit_others_posts';
    register_post_type('almanzora_mensaje', [
        'labels' => [
            'name' => 'Mensajes',
            'singular_name' => 'Mensaje',
            'menu_name' => 'Mensajes',
            'all_items' => 'Mensajes',
            'edit_item' => 'Mensaje',
            'search_items' => 'Buscar mensajes',
            'not_found' => 'No hay mensajes.',
            'not_found_in_trash' => 'No hay mensajes en la papelera.',
        ],
        'public' => false,
        'show_ui' => true,
        'show_in_menu' => 'almanzora-astro',
        'show_in_rest' => false,
        // false y no []: con [] WordPress añade título y editor, y el mensaje del lector se podría reescribir.
        'supports' => false,
        'map_meta_cap' => true,
        'capabilities' => [
            'edit_posts' => $permiso,
            'edit_others_posts' => $permiso,
            'edit_private_posts' => $permiso,
            'edit_published_posts' => $permiso,
            'publish_posts' => $permiso,
            'read_private_posts' => $permiso,
            'delete_posts' => $permiso,
            'delete_others_posts' => $permiso,
            'delete_private_posts' => $permiso,
            'delete_published_posts' => $permiso,
            // Los mensajes solo llegan desde la web.
            'create_posts' => 'do_not_allow',
        ],
    ]);
});

/** La dirección de un buzón: la de Ajustes si es un correo válido, si no la de fábrica. */
function buzon_contacto(string $buzon): string
{
    $correo = trim((string) get_option('almanzora_contacto_' . $buzon, ''));
    return is_email($correo) ? $correo : BUZONES_CONTACTO[$buzon];
}

/**
 * A quién va el aviso de un mensaje: `para` según de qué se trate y `copia`, el
 * correo general. Si las dos son la misma dirección no hay copia: llegarían dos
 * correos iguales al mismo buzón.
 *
 * @return array{para: string, copia: string}
 */
function destinos_contacto(string $intencion): array
{
    $para = buzon_contacto(BUZON_DE_INTENCION[$intencion] ?? 'redaccion');
    $copia = buzon_contacto('copia');
    return ['para' => $para, 'copia' => strcasecmp($para, $copia) === 0 ? '' : $copia];
}

function texto_contacto($valor, int $tope): string
{
    return is_string($valor) ? mb_substr(trim(sanitize_text_field($valor)), 0, $tope) : '';
}

/** Guarda un mensaje y devuelve su id, o un error si los datos no valen. */
function guardar_mensaje(array $datos)
{
    $intencion = is_string($datos['intencion'] ?? null) ? $datos['intencion'] : '';
    if (!in_array($intencion, INTENCIONES_CONTACTO, true)) {
        return new \WP_Error('almanzora_contacto', 'Falta indicar de qué se trata.', ['status' => 400]);
    }
    $campos = [];
    foreach (['nombre', 'telefono', 'empresa', 'servicio', 'presupuesto'] as $campo) {
        $campos[$campo] = texto_contacto($datos[$campo] ?? '', TOPES_CONTACTO[$campo]);
    }
    $campos['email'] = strtolower(texto_contacto($datos['email'] ?? '', TOPES_CONTACTO['email']));
    $campos['origen'] = mb_substr(esc_url_raw(is_string($datos['origen'] ?? null) ? trim($datos['origen']) : ''), 0, TOPES_CONTACTO['origen']);
    $mensaje = is_string($datos['mensaje'] ?? null)
        ? mb_substr(trim(sanitize_textarea_field($datos['mensaje'])), 0, TOPES_CONTACTO['mensaje']) : '';
    // Servicio y presupuesto solo tienen sentido para quien viene a anunciarse.
    if ($intencion !== 'anunciarse') {
        $campos['servicio'] = $campos['presupuesto'] = '';
    }

    if (mb_strlen($campos['nombre']) < 2) {
        return new \WP_Error('almanzora_contacto', 'Falta el nombre.', ['status' => 400]);
    }
    if (!is_email($campos['email'])) {
        return new \WP_Error('almanzora_contacto', 'El correo no es válido.', ['status' => 400]);
    }
    if (mb_strlen($mensaje) < 10) {
        return new \WP_Error('almanzora_contacto', 'El mensaje es demasiado corto.', ['status' => 400]);
    }

    $id = wp_insert_post([
        'post_type' => 'almanzora_mensaje',
        'post_status' => 'private',
        // wp_slash: WordPress quita una capa de barras al guardar, y sin esto se comía las del lector.
        'post_title' => wp_slash($campos['nombre'] . ' · ' . ETIQUETAS_INTENCION[$intencion]),
        'post_content' => wp_slash($mensaje),
        'post_author' => 0,
    ], true);
    if (is_wp_error($id)) {
        return $id;
    }
    update_post_meta($id, 'almanzora_intencion', $intencion);
    foreach ($campos as $campo => $valor) {
        update_post_meta($id, 'almanzora_' . $campo, wp_slash($valor));
    }
    update_post_meta($id, 'almanzora_estado', 'nuevo');
    update_post_meta($id, 'almanzora_nota', '');
    return (int) $id;
}

/** Lo guardado lleva `&amp;` y `&lt;`; en un correo de texto tienen que ser «&» y «<». */
function texto_de_correo(string $guardado): string
{
    return html_entity_decode($guardado, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

/** Cuánto se espera antes de cada reintento del aviso, en minutos. */
const REINTENTOS_AVISO = [5, 15, 60, 240];

/**
 * Manda el aviso y apunta cómo ha ido. Si el correo falla se intenta otra vez, y mientras
 * tanto la lista de Mensajes lo dice: antes el mensaje se guardaba y nadie se enteraba.
 */
function avisar_y_apuntar(int $id): bool
{
    $intentos = (int) get_post_meta($id, 'almanzora_aviso_intentos', true) + 1;
    $enviado = avisar_mensaje($id);
    update_post_meta($id, 'almanzora_aviso', $enviado ? 'enviado' : 'fallido');
    update_post_meta($id, 'almanzora_aviso_intentos', $intentos);
    $espera = REINTENTOS_AVISO[$intentos - 1] ?? null;
    if (!$enviado) {
        error_log(sprintf('[almanzora contacto] el aviso del mensaje %d no ha salido (intento %d)', $id, $intentos));
        if ($espera !== null) {
            wp_schedule_single_event(time() + $espera * MINUTE_IN_SECONDS, 'almanzora_contacto_aviso', [$id]);
        }
    }
    return $enviado;
}

add_action('almanzora_contacto_aviso', function ($id): void {
    $id = (int) $id;
    if (get_post_type($id) === 'almanzora_mensaje' && get_post_meta($id, 'almanzora_aviso', true) !== 'enviado') {
        avisar_y_apuntar($id);
    }
});

/** Cómo va el aviso por correo, para el escritorio. Los mensajes de antes del 26-dic no lo llevan. */
function estado_del_aviso(int $id): string
{
    if (get_post_meta($id, 'almanzora_aviso', true) !== 'fallido') {
        return get_post_meta($id, 'almanzora_aviso', true) === 'enviado' ? 'Enviado' : '';
    }
    return wp_next_scheduled('almanzora_contacto_aviso', [$id]) ? 'No ha salido: se intentará otra vez' : 'No ha salido';
}

/** Avisa a su buzón, con copia al general. Responder al correo contesta al lector. */
function avisar_mensaje(int $id): bool
{
    $dato = fn (string $campo) => (string) get_post_meta($id, 'almanzora_' . $campo, true);
    $intencion = $dato('intencion');
    $etiqueta = ETIQUETAS_INTENCION[$intencion] ?? $intencion;
    $lineas = ['Nombre: ' . $dato('nombre'), 'Correo: ' . $dato('email')];
    foreach (['telefono' => 'Teléfono', 'empresa' => 'Empresa', 'servicio' => 'Servicio', 'presupuesto' => 'Presupuesto',
        'origen' => 'Llegó desde'] as $campo => $nombre) {
        if ($dato($campo) !== '') {
            $lineas[] = $nombre . ': ' . $dato($campo);
        }
    }
    $lineas[] = '';
    $lineas[] = (string) get_post_field('post_content', $id);
    $lineas[] = '';
    $lineas[] = 'En el escritorio: ' . admin_url('post.php?post=' . $id . '&action=edit');
    // El correo pasó por is_email y el nombre por sanitize_text_field: ninguno lleva saltos de línea.
    // Las direcciones de destino, también por is_email (buzon_contacto).
    $destinos = destinos_contacto($intencion);
    $cabeceras = ['Reply-To: ' . $dato('email')];
    if ($destinos['copia'] !== '') {
        $cabeceras[] = 'Cc: ' . $destinos['copia'];
    }
    // El asunto se descodifica antes de quitarle los saltos de línea, no después.
    $asunto = preg_replace('/[\x00-\x1F\x7F]+/', ' ', texto_de_correo(sprintf('[Web] %s: %s', $etiqueta, $dato('nombre'))));
    // La web espera 10 s la respuesta: si el correo no contesta, que el lector no vea un error
    // (y lo mande dos veces) con el mensaje ya guardado.
    $con_prisa = function ($correo): void {
        $correo->Timeout = 6;
    };
    add_action('phpmailer_init', $con_prisa, PHP_INT_MAX);
    try {
        return wp_mail($destinos['para'], $asunto, texto_de_correo(implode("\n", $lineas)), $cabeceras);
    } finally {
        remove_action('phpmailer_init', $con_prisa, PHP_INT_MAX);
    }
}

function recibir_contacto(\WP_REST_Request $peticion)
{
    $datos = $peticion->get_json_params();
    if (!is_array($datos)) {
        return new \WP_Error('almanzora_contacto', 'Petición mal formada.', ['status' => 400]);
    }
    $id = guardar_mensaje($datos);
    if (is_wp_error($id)) {
        return $id;
    }
    // El mensaje ya está guardado: si el correo falla, se ve en el escritorio y se reintenta.
    avisar_y_apuntar($id);
    return new \WP_REST_Response(['id' => $id], 201);
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/contacto', [
        'methods' => 'POST',
        'callback' => __NAMESPACE__ . '\\recibir_contacto',
        'permission_callback' => __NAMESPACE__ . '\\clave_de_astro',
    ]);
});

/* ---------- Escritorio ---------- */

add_filter('manage_almanzora_mensaje_posts_columns', function () {
    return ['cb' => '<input type="checkbox">', 'title' => 'Mensaje', 'almanzora_email' => 'Correo',
        'almanzora_servicio' => 'Servicio', 'almanzora_estado' => 'Estado', 'almanzora_aviso' => 'Aviso por correo', 'date' => 'Fecha'];
});

add_action('manage_almanzora_mensaje_posts_custom_column', function (string $columna, int $id) {
    $valor = (string) get_post_meta($id, $columna, true);
    if ($columna === 'almanzora_estado') {
        $valor = ETIQUETAS_ESTADO[$valor] ?? $valor;
    }
    if ($columna === 'almanzora_aviso') {
        $valor = estado_del_aviso($id);
    }
    if ($columna === 'almanzora_email' && is_email($valor)) {
        echo '<a href="mailto:' . esc_attr($valor) . '">' . esc_html($valor) . '</a>';
        return;
    }
    echo esc_html($valor);
}, 10, 2);

add_action('add_meta_boxes_almanzora_mensaje', function () {
    add_meta_box('almanzora-mensaje', 'Mensaje', __NAMESPACE__ . '\\caja_mensaje', 'almanzora_mensaje', 'normal', 'high');
    add_meta_box('almanzora-seguimiento', 'Seguimiento', __NAMESPACE__ . '\\caja_seguimiento', 'almanzora_mensaje', 'side', 'high');
});

function caja_mensaje(\WP_Post $mensaje): void
{
    $etiquetas = ['intencion' => 'De qué se trata', 'nombre' => 'Nombre', 'email' => 'Correo', 'telefono' => 'Teléfono',
        'empresa' => 'Empresa', 'servicio' => 'Servicio', 'presupuesto' => 'Presupuesto', 'origen' => 'Llegó desde'];
    echo '<table class="form-table" role="presentation">';
    foreach ($etiquetas as $campo => $etiqueta) {
        $valor = (string) get_post_meta($mensaje->ID, 'almanzora_' . $campo, true);
        if ($campo === 'intencion') {
            $valor = ETIQUETAS_INTENCION[$valor] ?? $valor;
        }
        if ($valor !== '') {
            echo '<tr><th scope="row">' . esc_html($etiqueta) . '</th><td>' . esc_html($valor) . '</td></tr>';
        }
    }
    $aviso = estado_del_aviso($mensaje->ID);
    if ($aviso !== '') {
        echo '<tr><th scope="row">Aviso por correo</th><td>' . esc_html($aviso) . '</td></tr>';
    }
    echo '</table>';
    echo '<div style="white-space:pre-wrap;padding:12px;background:#f6f7f7;border:1px solid #dcdcde">' . esc_html($mensaje->post_content) . '</div>';
}

function caja_seguimiento(\WP_Post $mensaje): void
{
    $estado = (string) get_post_meta($mensaje->ID, 'almanzora_estado', true);
    wp_nonce_field('almanzora_mensaje_' . $mensaje->ID, 'almanzora_mensaje_nonce');
    echo '<p><label for="almanzora-estado">Estado</label><br><select id="almanzora-estado" name="almanzora_estado">';
    foreach (ETIQUETAS_ESTADO as $valor => $etiqueta) {
        echo '<option value="' . esc_attr($valor) . '"' . selected($estado, $valor, false) . '>' . esc_html($etiqueta) . '</option>';
    }
    echo '</select></p><p><label for="almanzora-nota">Nota interna</label><br>';
    echo '<textarea id="almanzora-nota" name="almanzora_nota" rows="5" style="width:100%">'
        . esc_textarea((string) get_post_meta($mensaje->ID, 'almanzora_nota', true)) . '</textarea></p>';
}

add_action('save_post_almanzora_mensaje', function (int $id) {
    if (wp_is_post_autosave($id) || wp_is_post_revision($id) || !isset($_POST['almanzora_mensaje_nonce'])) {
        return;
    }
    if (!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['almanzora_mensaje_nonce'])), 'almanzora_mensaje_' . $id)
        || !current_user_can('edit_post', $id)) {
        return;
    }
    $estado = sanitize_key(wp_unslash($_POST['almanzora_estado'] ?? ''));
    if (in_array($estado, ESTADOS_MENSAJE, true)) {
        update_post_meta($id, 'almanzora_estado', $estado);
    }
    update_post_meta($id, 'almanzora_nota', mb_substr(sanitize_textarea_field(wp_unslash($_POST['almanzora_nota'] ?? '')), 0, 3000));
});

/*
  Los mensajes ya atendidos (cerrados o descartados) se borran al cumplir un año.
  Llevan nombre, correo y teléfono de quien escribió, y guardarlos para siempre no
  sirve a nadie: lo que sigue vivo con un cliente está en el correo de la redacción
  (auditoría del 18-dic, hallazgo 17). Los nuevos y en curso no se tocan nunca.
*/
const DIAS_MENSAJES_ATENDIDOS = 365;

function borrar_mensajes_atendidos(): int
{
    $viejos = get_posts([
        'post_type' => 'almanzora_mensaje',
        'post_status' => 'any',
        'fields' => 'ids',
        'posts_per_page' => 200,
        'no_found_rows' => true,
        'date_query' => [['before' => DIAS_MENSAJES_ATENDIDOS . ' days ago', 'column' => 'post_date_gmt']],
        'meta_query' => [['key' => 'almanzora_estado', 'value' => ['cerrado', 'descartado'], 'compare' => 'IN']],
    ]);
    foreach ($viejos as $id) {
        wp_delete_post((int) $id, true);
    }
    return count($viejos);
}

add_action('almanzora_mensajes_limpiar', __NAMESPACE__ . '\\borrar_mensajes_atendidos');
add_action('init', function () {
    if (!wp_next_scheduled('almanzora_mensajes_limpiar')) {
        wp_schedule_event(time() + 2 * HOUR_IN_SECONDS, 'daily', 'almanzora_mensajes_limpiar');
    }
});
