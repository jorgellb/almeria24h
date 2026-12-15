<?php
/**
 * La pantalla «Estadísticas» del menú Almanzora: la carcasa, su JS y su CSS
 * (compilados desde wordpress/estadisticas-panel con npm run build:estadisticas),
 * la API que le da el informe (inc/estadisticas-informe.php) y el CSV de
 * publicidad.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Un valor que Excel no tome por fórmula: el anunciante llega del navegador del lector. */
function celda_segura($valor)
{
    return is_string($valor) && preg_match('/^[=+\-@\t\r]/', $valor) ? "'" . $valor : $valor;
}

/** CSV de impresiones y clics por día y hueco, con marca UTF-8 y «;» para Excel en español. */
function csv_publicidad(string $desde, string $hasta): string
{
    global $wpdb;
    $filas = $wpdb->get_results($wpdb->prepare(
        'SELECT fecha, hueco, anunciante, impresiones, clics FROM ' . tabla('anuncios') . ' WHERE fecha BETWEEN %s AND %s ORDER BY fecha, hueco',
        $desde, $hasta
    ), ARRAY_N);
    $flujo = fopen('php://temp', 'r+');
    fwrite($flujo, "\xEF\xBB\xBF");
    fputcsv($flujo, ['fecha', 'hueco', 'anunciante', 'impresiones', 'clics'], ';', '"', '');
    foreach ($filas as $fila) {
        fputcsv($flujo, array_map(__NAMESPACE__ . '\\celda_segura', $fila), ';', '"', '');
    }
    rewind($flujo);
    $csv = (string) stream_get_contents($flujo);
    fclose($flujo);
    return $csv;
}

/* ---------- Escritorio ---------- */

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/estadisticas/informe', [
        'methods' => 'GET',
        'callback' => fn (\WP_REST_Request $peticion) => informe_guardado((int) $peticion['dias'], wp_date('Y-m-d')),
        'permission_callback' => fn () => current_user_can('edit_others_posts'),
        'args' => ['dias' => ['type' => 'integer', 'default' => 30]],
    ]);
});

add_action('admin_menu', function () {
    $pagina = add_submenu_page('almanzora-astro', 'Estadísticas', 'Estadísticas', 'edit_others_posts', 'almanzora-estadisticas',
        __NAMESPACE__ . '\\pantalla_estadisticas');
    add_action("load-$pagina", __NAMESPACE__ . '\\registrar_pantalla_estadisticas');
}, 12);

/** Encola la pantalla compilada, o avisa de que falta compilarla. */
function registrar_pantalla_estadisticas(): void
{
    $base = dirname(__DIR__);
    $script = "$base/build/estadisticas.js";
    if (!is_readable($script)) {
        add_action('admin_notices', function () {
            echo '<div class="notice notice-error"><p>Falta compilar la pantalla de estadísticas (npm run build:estadisticas).</p></div>';
        });
        return;
    }
    $url = plugins_url('build/', "$base/almanzora-astro.php");
    wp_enqueue_script('almanzora-estadisticas', $url . 'estadisticas.js', ['wp-element', 'wp-api-fetch'], (string) filemtime($script), true);
    if (is_readable("$base/build/estadisticas.css")) {
        wp_enqueue_style('almanzora-estadisticas', $url . 'estadisticas.css', [], (string) filemtime("$base/build/estadisticas.css"));
    }
}

/** La carcasa: el JS pinta dentro; lo que lleva en data-* es lo que necesita el formulario del CSV. */
function pantalla_estadisticas(): void
{
    printf(
        '<div class="wrap"><div id="almanzora-estadisticas" data-csv-url="%s" data-csv-nonce="%s" data-hoy="%s">Cargando las estadísticas…</div></div>',
        esc_url(admin_url('admin-post.php')),
        esc_attr(wp_create_nonce('almanzora_csv_publicidad')),
        esc_attr(wp_date('Y-m-d'))
    );
}

add_action('admin_post_almanzora_csv_publicidad', function () {
    if (!current_user_can('edit_others_posts')) {
        wp_die('No tienes permiso para descargar las estadísticas.', '', ['response' => 403]);
    }
    check_admin_referer('almanzora_csv_publicidad');
    $hoy = wp_date('Y-m-d');
    $hasta = fecha_o_vacia(wp_unslash($_POST['hasta'] ?? '')) ?: $hoy;
    $desde = fecha_o_vacia(wp_unslash($_POST['desde'] ?? '')) ?: (new \DateTimeImmutable($hasta))->modify('-29 days')->format('Y-m-d');
    if ($desde > $hasta) {
        [$desde, $hasta] = [$hasta, $desde];
    }
    nocache_headers();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="publicidad-' . $desde . '-a-' . $hasta . '.csv"');
    echo csv_publicidad($desde, $hasta);
    exit;
});
