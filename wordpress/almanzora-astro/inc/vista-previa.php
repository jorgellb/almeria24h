<?php
/**
 * Vista previa de borradores con el diseño de Astro.
 *
 * El botón «Vista previa» del editor lleva a {frente}/vista-previa/ con un
 * enlace firmado que vale un cuarto de hora: un enlace reenviado, o abierto por
 * el robot que pinta la tarjeta en WhatsApp, no enseña el borrador mucho tiempo.
 * Astro pide el borrador a GET almanzora/v1/vista-previa/<id> con esa firma; WordPress la comprueba,
 * comprueba que quien la generó puede editar la noticia y devuelve la noticia
 * como la daría la API, con el último autoguardado si es más reciente.
 *
 * La firma es un HMAC con un secreto que solo tiene el gestor: sale de las
 * sales de wp-config (wp_salt). No es ALMANZORA_CLAVE, que también tiene
 * Astro para escribir estadísticas: con ella, quien leyera el entorno del
 * frente podría fabricar enlaces y leer borradores. Sin frente no hay vista
 * previa propia, y la de WordPress acaba en el frente.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const VIDA_VISTA_PREVIA = 900;

/** El secreto de la vista previa: solo del gestor, nunca vacío. */
function clave_vista_previa(): string
{
    return hash_hmac('sha256', 'almanzora-vista-previa', wp_salt('auth'));
}

function firma_vista_previa(int $id, int $usuario, int $caduca): string
{
    return hash_hmac('sha256', "$id|$usuario|$caduca", clave_vista_previa());
}

function enlace_vista_previa(int $id, int $usuario): ?string
{
    $frente = function_exists('almanzora_frente') ? almanzora_frente() : '';
    if ($frente === '' || $usuario <= 0) {
        return null;
    }
    $caduca = time() + VIDA_VISTA_PREVIA;
    return $frente . '/vista-previa/?' . http_build_query([
        'id' => $id,
        'u' => $usuario,
        'exp' => $caduca,
        'firma' => firma_vista_previa($id, $usuario, $caduca),
    ]);
}

add_filter('preview_post_link', function ($enlace, $post) {
    if (!$post instanceof \WP_Post || $post->post_type !== 'post') {
        return $enlace;
    }
    return enlace_vista_previa($post->ID, get_current_user_id()) ?? $enlace;
}, 10, 2);

/**
 * El editor de bloques no usa preview_post_link con los borradores: abre
 * cms/?p=ID&preview=true. Si quien lo abre puede editar la noticia, se le
 * manda a la vista previa firmada; si no, sigue la redirección del tema.
 */
function destino_vista_previa(array $consulta, int $usuario): ?string
{
    if (empty($consulta['preview']) || $usuario <= 0) {
        return null;
    }
    $crudo = $consulta['preview_id'] ?? $consulta['p'] ?? 0;
    $id = is_scalar($crudo) ? absint($crudo) : 0;
    $post = $id > 0 ? get_post($id) : null;
    if (!$post || $post->post_type !== 'post' || !user_can($usuario, 'edit_post', $id)) {
        return null;
    }
    return enlace_vista_previa($id, $usuario);
}

function redirigir_vista_previa(): void
{
    $destino = destino_vista_previa(wp_unslash($_GET), get_current_user_id());
    if ($destino === null) {
        return;
    }
    nocache_headers();
    wp_redirect($destino, 302, 'Almanzora');
    exit;
}

// Antes que la redirección al frente del tema (prioridad 1).
add_action('template_redirect', __NAMESPACE__ . '\\redirigir_vista_previa', 0);

/** La noticia tal como la verá el lector, con el autoguardado de quien edita si es más nuevo. */
function borrador_para(\WP_Post $post, int $usuario): \WP_Post
{
    $autoguardado = wp_get_post_autosave($post->ID, $usuario);
    if (!$autoguardado || strtotime($autoguardado->post_modified_gmt) <= strtotime($post->post_modified_gmt)) {
        return $post;
    }
    $copia = clone $post;
    $copia->post_title = $autoguardado->post_title;
    $copia->post_content = $autoguardado->post_content;
    $copia->post_excerpt = $autoguardado->post_excerpt;
    return $copia;
}

function responder_vista_previa(\WP_REST_Request $peticion)
{
    $id = (int) $peticion['id'];
    $usuario = (int) $peticion->get_param('u');
    $caduca = (int) $peticion->get_param('exp');
    $firma = (string) $peticion->get_param('firma');
    $prohibido = new \WP_Error('almanzora_vista_previa', 'Enlace de vista previa no válido o caducado.', ['status' => 403]);

    if (!hash_equals(firma_vista_previa($id, $usuario, $caduca), $firma)
        || $caduca < time() || $caduca > time() + VIDA_VISTA_PREVIA + 60
        || !get_userdata($usuario) || !user_can($usuario, 'edit_post', $id)) {
        return $prohibido;
    }
    $post = get_post($id);
    if (!$post || $post->post_type !== 'post') {
        return new \WP_Error('almanzora_vista_previa', 'No es una noticia.', ['status' => 404]);
    }

    $anterior = get_current_user_id();
    wp_set_current_user($usuario);
    try {
        $controlador = new \WP_REST_Posts_Controller('post');
        $interna = new \WP_REST_Request('GET', '/wp/v2/posts/' . $id);
        $interna->set_param('context', 'view');
        $respuesta = $controlador->prepare_item_for_response(borrador_para($post, $usuario), $interna);
        // Solo se incrusta la foto: el autor incrustado daría su nombre de usuario.
        $datos = rest_get_server()->response_to_data($respuesta, ['wp:featuredmedia']);
    } finally {
        wp_set_current_user($anterior);
    }
    if (isset($datos['authors']) && is_array($datos['authors'])) {
        $datos['authors'] = array_map(
            fn ($a) => ['display_name' => (string) (is_array($a) ? ($a['display_name'] ?? '') : ($a->display_name ?? ''))],
            $datos['authors']
        );
    }
    $salida = new \WP_REST_Response($datos);
    $salida->header('Cache-Control', 'private, no-store');
    return $salida;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/vista-previa/(?P<id>\d+)', [
        'methods' => 'GET',
        // La firma hace de permiso: se comprueba en la respuesta para dar 403 o 404.
        'permission_callback' => '__return_true',
        'callback' => __NAMESPACE__ . '\responder_vista_previa',
        'args' => [
            'u' => ['type' => 'integer', 'required' => true],
            'exp' => ['type' => 'integer', 'required' => true],
            'firma' => ['type' => 'string', 'required' => true],
        ],
    ]);
});
