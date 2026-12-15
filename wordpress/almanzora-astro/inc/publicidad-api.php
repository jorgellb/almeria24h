<?php
/**
 * API de la pantalla de publicidad (solo administradores).
 *
 * GET  almanzora/v1/publicidad          los 22 huecos con su estado y las cifras de cada imagen.
 * PUT  almanzora/v1/publicidad/<hueco>  guarda un hueco: {campana: … | null, modificado: <marca leída>}.
 *
 * Guardar comprueba que nadie haya guardado el hueco desde que se abrió (la
 * marca `modificado`) y pasa por la misma validación que la importación.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Cerrojo de MySQL (con el prefijo de la base) que ordena los guardados de huecos a la vez. */
const CERROJO_PUBLICIDAD = 'almanzora_publicidad';

add_action('rest_api_init', function () {
    $permiso = fn () => current_user_can('manage_options');
    register_rest_route('almanzora/v1', '/publicidad', [
        'methods' => 'GET',
        'callback' => __NAMESPACE__ . '\\api_leer_publicidad',
        'permission_callback' => $permiso,
    ]);
    register_rest_route('almanzora/v1', '/publicidad/(?P<hueco>[a-z]+-\d)', [
        'methods' => 'PUT',
        'callback' => __NAMESPACE__ . '\\api_guardar_hueco',
        'permission_callback' => $permiso,
    ]);
});

/** La campaña guardada de un hueco en la forma nueva, o null si está libre. */
function campana_guardada(array $guardadas, string $hueco): ?array
{
    $campana = $guardadas[$hueco] ?? null;
    if (!is_array($campana)) {
        return null;
    }
    return array_key_exists('piezas', $campana) ? $campana : convertir_campana_vieja($hueco, $campana);
}

/** Un hueco tal como lo pinta la pantalla. */
function hueco_para_pantalla(string $hueco, ?array $campana, string $hoy): array
{
    $formato = formato_de($hueco, $campana['formato'] ?? null);
    return [
        'id' => $hueco,
        'nombre' => huecos()[$hueco],
        'grupo' => strstr($hueco, '-', true),
        'formato' => $formato,
        'movimiento' => movimiento_de($hueco, $formato),
        'estado' => estado_hueco($campana, $hoy),
        'campana' => $campana,
        'cifras' => (object) cifras_de_hueco($hueco, $hoy),
    ];
}

function api_leer_publicidad(): array
{
    $hoy = wp_date('Y-m-d');
    $guardadas = (array) get_option('aa_astro_anuncios', []);
    $huecos = [];
    foreach (array_keys(huecos()) as $hueco) {
        $huecos[] = hueco_para_pantalla($hueco, campana_guardada($guardadas, $hueco), $hoy);
    }
    return ['hoy' => $hoy, 'puedeHtml' => current_user_can('unfiltered_html'), 'huecos' => $huecos];
}

/** @return array|\WP_Error */
function api_guardar_hueco(\WP_REST_Request $peticion)
{
    $hueco = (string) $peticion['hueco'];
    if (!isset(huecos()[$hueco])) {
        return new \WP_Error('almanzora_publicidad_hueco', 'Ese hueco de publicidad no existe.', ['status' => 404]);
    }
    $datos = $peticion->get_json_params();
    if (!is_array($datos) || !array_key_exists('campana', $datos) || !(is_array($datos['campana']) || $datos['campana'] === null)) {
        return new \WP_Error('almanzora_publicidad_invalida', 'Revisa los avisos de las imágenes antes de guardar.', ['status' => 400, 'errores' => []]);
    }
    // Todo el guardado (leer, comprobar la marca y escribir) va con el cerrojo cogido: la opción
    // guarda los 22 huecos juntos, y dos guardados a la vez de huecos distintos se pisarían.
    global $wpdb;
    $cerrojo = $wpdb->prefix . CERROJO_PUBLICIDAD;
    if ((int) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 10)', $cerrojo)) !== 1) {
        return new \WP_Error('almanzora_publicidad_ocupada',
            'Otra persona está guardando la publicidad ahora mismo. Prueba otra vez en unos segundos.', ['status' => 503]);
    }
    try {
        wp_cache_delete('aa_astro_anuncios', 'options');
        return guardar_hueco_con_cerrojo($hueco, $datos);
    } finally {
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $cerrojo));
    }
}

/**
 * El guardado de un hueco, ya con el cerrojo cogido.
 *
 * @return array|\WP_Error
 */
function guardar_hueco_con_cerrojo(string $hueco, array $datos)
{
    $guardadas = (array) get_option('aa_astro_anuncios', []);
    $actual = campana_guardada($guardadas, $hueco);
    $marca_actual = (int) ($actual['modificado'] ?? 0);
    if (!is_numeric($datos['modificado'] ?? null) || (int) $datos['modificado'] !== $marca_actual) {
        return new \WP_Error('almanzora_publicidad_conflicto',
            'Otra persona ha guardado este hueco mientras lo tenías abierto. Recárgalo para ver sus cambios antes de guardar los tuyos.', ['status' => 409]);
    }
    $hoy = wp_date('Y-m-d');
    $campana = null;
    $puede_html = current_user_can('unfiltered_html');
    // Vaciar el hueco no borra el código de red de quien no puede tocarlo: se quitan las imágenes y el código se queda.
    if ($datos['campana'] === null && !$puede_html && trim((string) ($actual['html'] ?? '')) !== '') {
        $datos['campana'] = ['piezas' => []] + $actual;
    }
    if ($datos['campana'] !== null) {
        $resultado = validar_hueco($hueco, $datos['campana'], $puede_html, $actual ?? [], true);
        if ($resultado['errores']) {
            return new \WP_Error('almanzora_publicidad_invalida', 'Revisa los avisos de las imágenes antes de guardar.',
                ['status' => 400, 'errores' => $resultado['errores']]);
        }
        $campana = $resultado['campana'];
    }
    if ($campana === null) {
        unset($guardadas[$hueco]);
    } else {
        $campana['modificado'] = max(marca_de_guardado(), $marca_actual + 1);
        $guardadas[$hueco] = $campana;
    }
    update_option('aa_astro_anuncios', $guardadas, false);
    return hueco_para_pantalla($hueco, $campana, $hoy);
}
