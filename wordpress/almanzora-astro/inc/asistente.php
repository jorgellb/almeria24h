<?php
/**
 * Caché del asistente de los lectores (D4).
 *
 * La explicación «fácil» de una noticia y sus traducciones son iguales para
 * todos los lectores: se piden al modelo la primera vez y Astro las guarda aquí
 * para servirlas ya hechas. La llave lleva una huella del texto de la noticia,
 * así que una noticia corregida pide una explicación nueva. Solo Astro lee y
 * escribe, con la clave compartida. Lo que lleva un año sin escribirse se borra
 * con la limpieza de las estadísticas.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const MAX_TEXTO_ASISTENTE = 20000;
const PATRON_LLAVE_ASISTENTE = '/^[a-z0-9:_.%\-]{1,191}$/';

function llave_asistente($valor): ?string
{
    return is_string($valor) && preg_match(PATRON_LLAVE_ASISTENTE, $valor) ? $valor : null;
}

function leer_asistente(string $llave): ?string
{
    global $wpdb;
    $texto = $wpdb->get_var($wpdb->prepare('SELECT texto FROM ' . tabla('asistente') . ' WHERE llave = %s', $llave));
    return is_string($texto) ? $texto : null;
}

/** Inserta o sustituye. */
function guardar_asistente(string $llave, string $texto): bool
{
    global $wpdb;
    return false !== $wpdb->query($wpdb->prepare(
        'INSERT INTO ' . tabla('asistente') . ' (llave, texto, creada) VALUES (%s, %s, %s)
         ON DUPLICATE KEY UPDATE texto = VALUES(texto), creada = VALUES(creada)',
        $llave, $texto, current_time('mysql', true)
    ));
}

function sin_cache(\WP_REST_Response $respuesta): \WP_REST_Response
{
    $respuesta->header('Cache-Control', 'no-store');
    return $respuesta;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/asistente', [
        [
            'methods' => 'GET',
            'permission_callback' => __NAMESPACE__ . '\\clave_de_astro',
            'callback' => function (\WP_REST_Request $peticion) {
                $llave = llave_asistente($peticion->get_param('llave'));
                if ($llave === null) {
                    return new \WP_Error('almanzora_asistente', 'Llave no válida.', ['status' => 400]);
                }
                $texto = leer_asistente($llave);
                if ($texto === null) {
                    return new \WP_Error('almanzora_asistente', 'No está guardado.', ['status' => 404]);
                }
                return sin_cache(new \WP_REST_Response(['texto' => $texto]));
            },
        ],
        [
            'methods' => 'POST',
            'permission_callback' => __NAMESPACE__ . '\\clave_de_astro',
            'callback' => function (\WP_REST_Request $peticion) {
                $datos = $peticion->get_json_params();
                $llave = llave_asistente($datos['llave'] ?? null);
                $texto = $datos['texto'] ?? null;
                if ($llave === null || !is_string($texto) || $texto === '' || mb_strlen($texto) > MAX_TEXTO_ASISTENTE) {
                    return new \WP_Error('almanzora_asistente', 'Llave o texto no válidos.', ['status' => 400]);
                }
                if (!guardar_asistente($llave, $texto)) {
                    return new \WP_Error('almanzora_asistente', 'No se pudo guardar.', ['status' => 500]);
                }
                return sin_cache(new \WP_REST_Response(['guardado' => true]));
            },
        ],
    ]);
});
