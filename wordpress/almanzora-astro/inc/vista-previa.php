<?php
/**
 * Vista previa de borradores con el diseño de Astro.
 *
 * El botón «Vista previa» del editor lleva a {frente}/vista-previa/ con un
 * enlace firmado que vale una hora. Astro pide el borrador a
 * GET almanzora/v1/vista-previa/<id> con esa firma; WordPress la comprueba,
 * comprueba que quien la generó puede editar la noticia y devuelve la noticia
 * como la daría la API, con el último autoguardado si es más reciente.
 *
 * La firma es un HMAC con ALMANZORA_CLAVE, que solo conocen el gestor y Astro.
 * Sin clave o sin frente no hay vista previa propia: queda la de WordPress.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const VIDA_VISTA_PREVIA = 3600;

function clave_compartida(): string
{
    return (string) getenv('ALMANZORA_CLAVE');
}

function firma_vista_previa(int $id, int $usuario, int $caduca): string
{
    return hash_hmac('sha256', "$id|$usuario|$caduca", clave_compartida());
}

function enlace_vista_previa(int $id, int $usuario): ?string
{
    $frente = function_exists('almanzora_frente') ? almanzora_frente() : '';
    if (clave_compartida() === '' || $frente === '' || $usuario <= 0) {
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

    if (clave_compartida() === ''
        || !hash_equals(firma_vista_previa($id, $usuario, $caduca), $firma)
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
