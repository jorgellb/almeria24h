<?php
/**
 * La pantalla «Estadísticas» del menú Almanzora y el CSV de publicidad.
 *
 * Los visitantes se cuentan por día: la sal cambia cada día, así que quien
 * vuelve mañana es otro visitante. En un rango de 30 días, «visitantes» es la
 * suma de los visitantes de cada día.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const RANGOS_ESTADISTICAS = [7, 30, 90, 365];

function ctr(int $impresiones, int $clics): float
{
    return $impresiones > 0 ? round($clics / $impresiones, 4) : 0.0;
}

function informe_estadisticas(int $dias, string $hoy): array
{
    global $wpdb;
    $dias = in_array($dias, RANGOS_ESTADISTICAS, true) ? $dias : 30;
    $desde = (new \DateTimeImmutable($hoy))->modify('-' . ($dias - 1) . ' days')->format('Y-m-d');
    $v = tabla('visitas');
    $s = tabla('sesiones');
    $a = tabla('anuncios');
    $rango = fn (string $sql) => $wpdb->prepare($sql, $desde, $hoy);

    $visitas = $wpdb->get_row($rango("SELECT COUNT(*) AS visitas, COUNT(DISTINCT visitante) AS visitantes FROM $v WHERE fecha BETWEEN %s AND %s"), ARRAY_A);
    $sesiones = $wpdb->get_row($rango("SELECT COUNT(*) AS sesiones, AVG(NULLIF(segundos, 0)) AS segundos, AVG(paginas) AS paginas,
        AVG(paginas = 1) AS rebote FROM $s WHERE fecha BETWEEN %s AND %s"), ARRAY_A);

    $por_dia = [];
    foreach ($wpdb->get_results($rango("SELECT fecha, COUNT(*) AS visitas, COUNT(DISTINCT visitante) AS visitantes FROM $v
        WHERE fecha BETWEEN %s AND %s GROUP BY fecha"), ARRAY_A) as $fila) {
        $por_dia[$fila['fecha']] = $fila;
    }
    $sesiones_dia = $wpdb->get_results($rango("SELECT fecha, COUNT(*) AS sesiones FROM $s WHERE fecha BETWEEN %s AND %s GROUP BY fecha"), OBJECT_K);
    $serie = [];
    for ($dia = new \DateTimeImmutable($desde); $dia->format('Y-m-d') <= $hoy; $dia = $dia->modify('+1 day')) {
        $fecha = $dia->format('Y-m-d');
        $serie[] = [
            'fecha' => $fecha,
            'visitas' => (int) ($por_dia[$fecha]['visitas'] ?? 0),
            'visitantes' => (int) ($por_dia[$fecha]['visitantes'] ?? 0),
            'sesiones' => (int) ($sesiones_dia[$fecha]->sesiones ?? 0),
        ];
    }

    // El título de cada página es el de su última visita: se busca solo para estas 25.
    $mas_leidas = $wpdb->get_results($rango("SELECT ruta, COUNT(*) AS visitas, AVG(NULLIF(segundos, 0)) AS segundos,
        AVG(NULLIF(profundidad, 0)) AS profundidad, MAX(id) AS ultima
        FROM $v WHERE fecha BETWEEN %s AND %s GROUP BY ruta ORDER BY visitas DESC, ruta LIMIT 25"), ARRAY_A);
    $titulos = [];
    $ultimas = array_map('intval', array_column($mas_leidas, 'ultima'));
    if ($ultimas) {
        $titulos = $wpdb->get_results('SELECT id, titulo FROM ' . $v . ' WHERE id IN (' . implode(',', $ultimas) . ')', OBJECT_K);
    }
    $paginas = array_map(fn ($f) => [
        'ruta' => $f['ruta'],
        'titulo' => ($titulos[$f['ultima']]->titulo ?? '') === '' ? null : $titulos[$f['ultima']]->titulo,
        'visitas' => (int) $f['visitas'],
        'segundosMedia' => (int) round((float) $f['segundos']),
        'profundidadMedia' => (int) round((float) $f['profundidad']),
    ], $mas_leidas);

    $recuento = fn (string $sql) => array_map(fn ($f) => ['etiqueta' => $f['etiqueta'], 'valor' => (int) $f['valor']],
        $wpdb->get_results($rango($sql), ARRAY_A));
    $procedencias = $recuento("SELECT COALESCE(NULLIF(referente_tipo, ''), 'Sin dato') AS etiqueta, COUNT(*) AS valor FROM $s
        WHERE fecha BETWEEN %s AND %s GROUP BY etiqueta ORDER BY valor DESC LIMIT 8");
    $referentes = $recuento("SELECT referente AS etiqueta, COUNT(*) AS valor FROM $s
        WHERE fecha BETWEEN %s AND %s AND referente IS NOT NULL AND referente <> '' GROUP BY referente ORDER BY valor DESC LIMIT 15");

    $publicidad = fn (array $f) => [
        'impresiones' => (int) $f['impresiones'], 'clics' => (int) $f['clics'],
        'ctr' => ctr((int) $f['impresiones'], (int) $f['clics']),
    ];
    $anunciantes = array_map(fn ($f) => ['anunciante' => $f['anunciante']] + $publicidad($f),
        $wpdb->get_results($rango("SELECT anunciante, SUM(impresiones) AS impresiones, SUM(clics) AS clics FROM $a
            WHERE fecha BETWEEN %s AND %s GROUP BY anunciante ORDER BY impresiones DESC"), ARRAY_A));
    $huecos = array_map(fn ($f) => ['hueco' => $f['hueco'], 'anunciante' => $f['anunciante']] + $publicidad($f),
        $wpdb->get_results($rango("SELECT hueco, SUBSTRING_INDEX(GROUP_CONCAT(anunciante ORDER BY fecha DESC SEPARATOR '\n'), '\n', 1) AS anunciante,
            SUM(impresiones) AS impresiones, SUM(clics) AS clics FROM $a WHERE fecha BETWEEN %s AND %s GROUP BY hueco ORDER BY hueco"), ARRAY_A));

    return [
        'dias' => $dias,
        'desde' => $desde,
        'hasta' => $hoy,
        'resumen' => [
            'visitas' => (int) $visitas['visitas'],
            'visitantes' => (int) $visitas['visitantes'],
            'sesiones' => (int) $sesiones['sesiones'],
            'segundosMedia' => (int) round((float) $sesiones['segundos']),
            'paginasPorSesion' => round((float) $sesiones['paginas'], 2),
            'rebote' => round((float) $sesiones['rebote'], 4),
        ],
        'serie' => $serie,
        'paginas' => $paginas,
        'procedencias' => $procedencias,
        'referentes' => $referentes,
        'anunciantes' => $anunciantes,
        'huecos' => $huecos,
    ];
}

/**
 * El informe de la pantalla, guardado diez minutos: con un año de visitas son
 * varios recorridos de la tabla, y galeon lo comparte con la tienda.
 */
function informe_guardado(int $dias, string $hoy): array
{
    $clave = 'almanzora_informe_' . $dias . '_' . $hoy;
    $informe = get_transient($clave);
    if (!is_array($informe)) {
        $informe = informe_estadisticas($dias, $hoy);
        set_transient($clave, $informe, 10 * MINUTE_IN_SECONDS);
    }
    return $informe;
}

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

add_action('admin_menu', function () {
    add_submenu_page('almanzora-astro', 'Estadísticas', 'Estadísticas', 'edit_others_posts', 'almanzora-estadisticas',
        __NAMESPACE__ . '\\pantalla_estadisticas');
}, 12);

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

function tabla_recuento(string $titulo, array $filas, string $columna): void
{
    echo '<h2>' . esc_html($titulo) . '</h2>';
    if (!$filas) {
        echo '<p>Todavía no hay datos.</p>';
        return;
    }
    $maximo = max(1, max(array_column($filas, 'valor')));
    echo '<table class="widefat striped" style="max-width:720px"><thead><tr><th>' . esc_html($columna) . '</th><th>Sesiones</th></tr></thead><tbody>';
    foreach ($filas as $fila) {
        printf('<tr><td>%s</td><td>%s %s</td></tr>', esc_html($fila['etiqueta']), barra($fila['valor'], $maximo), esc_html(number_format_i18n($fila['valor'])));
    }
    echo '</tbody></table>';
}

function barra(int $valor, int $maximo): string
{
    return sprintf('<span style="display:inline-block;height:.7em;background:#2271b1;width:%.1fpx;margin-right:.4em" aria-hidden="true"></span>',
        $valor / max(1, $maximo) * 160);
}

function tabla_publicidad(string $titulo, array $filas, array $columnas): void
{
    echo '<h2>' . esc_html($titulo) . '</h2>';
    if (!$filas) {
        echo '<p>Todavía no hay datos.</p>';
        return;
    }
    echo '<table class="widefat striped" style="max-width:880px"><thead><tr>';
    foreach ($columnas as $nombre) {
        echo '<th>' . esc_html($nombre) . '</th>';
    }
    echo '<th>Impresiones</th><th>Clics</th><th>CTR</th></tr></thead><tbody>';
    foreach ($filas as $fila) {
        echo '<tr>';
        foreach (array_keys($columnas) as $clave) {
            echo '<td>' . esc_html($fila[$clave] !== '' ? $fila[$clave] : '(sin nombre)') . '</td>';
        }
        printf('<td>%s</td><td>%s</td><td>%s %%</td></tr>', esc_html(number_format_i18n($fila['impresiones'])),
            esc_html(number_format_i18n($fila['clics'])), esc_html(number_format_i18n($fila['ctr'] * 100, 2)));
    }
    echo '</tbody></table>';
}

function pantalla_estadisticas(): void
{
    $dias = (int) ($_GET['dias'] ?? 30);
    $hoy = wp_date('Y-m-d');
    $informe = informe_guardado($dias, $hoy);
    $resumen = $informe['resumen'];
    $maximo = max(1, max(array_column($informe['serie'], 'visitas') ?: [0]));
    ?>
    <div class="wrap">
        <h1>Estadísticas</h1>
        <p>Sin cookies: los visitantes se cuentan por día, porque la web no puede reconocer a nadie de un día para otro. Las cifras se calculan cada diez minutos.</p>
        <form method="get">
            <input type="hidden" name="page" value="almanzora-estadisticas">
            <label>Periodo <select name="dias" onchange="this.form.submit()">
                <?php foreach (RANGOS_ESTADISTICAS as $opcion) : ?>
                    <option value="<?php echo $opcion; ?>" <?php selected($informe['dias'], $opcion); ?>>Últimos <?php echo $opcion; ?> días</option>
                <?php endforeach; ?>
            </select></label>
            <noscript><?php submit_button('Ver', 'secondary', '', false); ?></noscript>
        </form>

        <h2>Resumen</h2>
        <table class="widefat" style="max-width:720px"><tbody>
            <tr><th>Páginas vistas</th><td><?php echo esc_html(number_format_i18n($resumen['visitas'])); ?></td></tr>
            <tr><th>Visitantes (suma de cada día)</th><td><?php echo esc_html(number_format_i18n($resumen['visitantes'])); ?></td></tr>
            <tr><th>Sesiones</th><td><?php echo esc_html(number_format_i18n($resumen['sesiones'])); ?></td></tr>
            <tr><th>Tiempo medio por sesión</th><td><?php echo esc_html(gmdate($resumen['segundosMedia'] >= 3600 ? 'G:i:s' : 'i:s', $resumen['segundosMedia'])); ?></td></tr>
            <tr><th>Páginas por sesión</th><td><?php echo esc_html(number_format_i18n($resumen['paginasPorSesion'], 2)); ?></td></tr>
            <tr><th>Sesiones de una sola página</th><td><?php echo esc_html(number_format_i18n($resumen['rebote'] * 100, 1)); ?> %</td></tr>
        </tbody></table>

        <h2>Visitas por día</h2>
        <table class="widefat striped" style="max-width:720px">
            <thead><tr><th>Día</th><th>Páginas vistas</th><th>Visitantes</th><th>Sesiones</th></tr></thead>
            <tbody>
            <?php foreach (array_reverse($informe['serie']) as $dia) : ?>
                <tr>
                    <td><?php echo esc_html(wp_date('D j M', strtotime($dia['fecha'] . ' 12:00'))); ?></td>
                    <td><?php echo barra($dia['visitas'], $maximo); ?><?php echo esc_html(number_format_i18n($dia['visitas'])); ?></td>
                    <td><?php echo esc_html(number_format_i18n($dia['visitantes'])); ?></td>
                    <td><?php echo esc_html(number_format_i18n($dia['sesiones'])); ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>

        <h2>Lo más leído</h2>
        <?php if (!$informe['paginas']) : ?>
            <p>Todavía no hay datos.</p>
        <?php else : ?>
            <table class="widefat striped" style="max-width:980px">
                <thead><tr><th>Página</th><th>Vistas</th><th>Tiempo medio</th><th>Leído hasta</th></tr></thead>
                <tbody>
                <?php foreach ($informe['paginas'] as $pagina) : ?>
                    <tr>
                        <td><?php echo esc_html($pagina['titulo'] ?? $pagina['ruta']); ?><br><code><?php echo esc_html($pagina['ruta']); ?></code></td>
                        <td><?php echo esc_html(number_format_i18n($pagina['visitas'])); ?></td>
                        <td><?php echo esc_html(gmdate('i:s', $pagina['segundosMedia'])); ?></td>
                        <td><?php echo esc_html($pagina['profundidadMedia']); ?> %</td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>

        <?php tabla_recuento('De dónde llegan', $informe['procedencias'], 'Procedencia'); ?>
        <?php tabla_recuento('Webs que enlazan', $informe['referentes'], 'Web'); ?>
        <?php tabla_publicidad('Publicidad por anunciante', $informe['anunciantes'], ['anunciante' => 'Anunciante']); ?>
        <?php tabla_publicidad('Publicidad por hueco', $informe['huecos'], ['hueco' => 'Hueco', 'anunciante' => 'Anunciante']); ?>

        <h2>Descargar la publicidad</h2>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="almanzora_csv_publicidad">
            <?php wp_nonce_field('almanzora_csv_publicidad'); ?>
            <label>Desde <input type="date" name="desde" value="<?php echo esc_attr($informe['desde']); ?>"></label>
            <label>Hasta <input type="date" name="hasta" value="<?php echo esc_attr($hoy); ?>"></label>
            <?php submit_button('Descargar CSV de publicidad', 'secondary', '', false); ?>
        </form>
    </div>
    <?php
}
