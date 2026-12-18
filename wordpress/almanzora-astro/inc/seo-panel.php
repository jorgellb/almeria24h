<?php
/**
 * Panel «Enlaces SEO» (Almanzora → Enlaces SEO): revisar, aprobar, retirar y deshacer
 * los enlaces internos que propone el motor, y ver el historial de todo.
 *
 * Cada fila enseña el párrafo con las palabras que se enlazarían, adónde lleva, la
 * puntuación con su desglose y si hoy se puede poner en la noticia tal y como se sirve.
 * Aprobar activa el enlace solo si el destino responde bien en la web pública (seo.php).
 *
 * Editores y administradores revisan las noticias que pueden editar; los autores ven
 * las propuestas de las suyas, sin botones ni historial. Aprobar en bloque lo filtrado,
 * retirar un lote entero y apagar la capa: solo administradores.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const SEO_POR_PAGINA = 25;
const SEO_MAX_BLOQUE = 100;

const SEO_NOMBRES_ESTADO = [
    'propuesta' => 'Propuestas',
    'aprobada' => 'Aprobadas sin activar',
    'activa' => 'En la web',
    'suspendida' => 'Suspendidas',
    'rechazada' => 'Rechazadas',
    'retirada' => 'Retiradas',
];

/** El estado de una sola fila. */
const SEO_NOMBRE_ESTADO = [
    'propuesta' => 'Propuesta',
    'aprobada' => 'Aprobada, sin activar',
    'activa' => 'En la web',
    'suspendida' => 'Suspendida',
    'rechazada' => 'Rechazada',
    'retirada' => 'Retirada',
];

const SEO_NOMBRES_DESTINO = ['hub_municipio' => 'Municipio', 'noticia' => 'Noticia', 'entrevista' => 'Entrevista'];

const SEO_NOMBRES_ACCION = [
    'aprobar' => 'Aprobar',
    'activar' => 'Volver a comprobar',
    'rechazar' => 'Rechazar',
    'retirar' => 'Retirar',
    'reabrir' => 'Volver a proponer',
];

const SEO_DESGLOSE = [
    'semantica' => ['Tema parecido', 0.35],
    'entidad' => ['Misma entidad', 0.25],
    'intencion' => ['Misma intención', 0.15],
    'geo_tiempo' => ['Lugar y fecha', 0.10],
    'valor_destino' => ['Valor del destino', 0.10],
    'naturalidad' => ['Naturalidad del ancla', 0.05],
];

add_action('admin_menu', function () {
    $pantalla = add_submenu_page('almanzora-astro', 'Enlaces SEO', 'Enlaces SEO', 'edit_posts', 'almanzora-seo',
        __NAMESPACE__ . '\\pantalla_seo');
    add_action('admin_enqueue_scripts', function (string $actual) use ($pantalla) {
        if ($actual === $pantalla) {
            $css = dirname(__DIR__) . '/seo-panel.css';
            wp_enqueue_style('almanzora-seo', plugins_url('seo-panel.css', dirname(__DIR__) . '/almanzora-astro.php'), [], (string) filemtime($css));
        }
    });
}, 20);

/** Los filtros de la pantalla, saneados. */
function seo_filtros(array $fuente): array
{
    $vista = (string) ($fuente['vista'] ?? 'propuesta');
    return [
        'vista' => isset(SEO_NOMBRES_ESTADO[$vista]) || $vista === 'historial' ? $vista : 'propuesta',
        'confianza' => in_array($fuente['confianza'] ?? '', ['alta', 'media'], true) ? $fuente['confianza'] : '',
        'destino' => isset(SEO_NOMBRES_DESTINO[$fuente['destino'] ?? '']) ? $fuente['destino'] : '',
        'buscar' => trim(sanitize_text_field((string) ($fuente['buscar'] ?? ''))),
        'paged' => max(1, (int) ($fuente['paged'] ?? 1)),
        'lote' => preg_match('~^[0-9a-z-]{1,40}$~', (string) ($fuente['lote'] ?? '')) ? $fuente['lote'] : '',
        'grupo' => preg_match('~^[0-9a-z-]{1,40}$~', (string) ($fuente['grupo'] ?? '')) ? $fuente['grupo'] : '',
    ];
}

/** WHERE de una consulta sobre anotaciones (a) unidas a sus noticias (p). */
function seo_donde(array $f, bool $con_estado = true): string
{
    global $wpdb;
    $partes = ['1=1'];
    if ($con_estado) {
        $partes[] = $wpdb->prepare('a.estado = %s', $f['vista']);
    }
    if ($f['confianza'] !== '') {
        $partes[] = $wpdb->prepare('a.confianza = %s', $f['confianza']);
    }
    if ($f['destino'] !== '') {
        $partes[] = $wpdb->prepare('a.destino_tipo = %s', $f['destino']);
    }
    if ($f['grupo'] !== '') {
        $partes[] = $wpdb->prepare('a.grupo = %s', $f['grupo']);
    }
    if ($f['buscar'] !== '') {
        $como = '%' . $wpdb->esc_like($f['buscar']) . '%';
        $partes[] = $wpdb->prepare('(p.post_title LIKE %s OR a.ancla LIKE %s OR a.destino_titulo LIKE %s OR a.destino LIKE %s)', $como, $como, $como, $como);
    }
    if (!current_user_can('aa_seo_revisar')) {
        $partes[] = $wpdb->prepare('p.post_author = %d', get_current_user_id());
    }
    return implode(' AND ', $partes);
}

function seo_url(array $f, array $cambios = []): string
{
    $args = array_filter(array_merge($f, $cambios), fn ($v) => $v !== '' && $v !== 1 && $v !== null);
    return add_query_arg(array_merge(['page' => 'almanzora-seo'], $args), admin_url('admin.php'));
}

/** El párrafo con las palabras que se enlazarían marcadas, recortado alrededor. */
function seo_fragmento(object $fila, bool $como_enlace): string
{
    $texto = (string) $fila->texto_parrafo;
    $inicio = seo_menciones($texto, (string) $fila->ancla)[(int) $fila->ocurrencia - 1] ?? null;
    if ($inicio === null) {
        return esc_html(wp_html_excerpt($texto, 300, '…'));
    }
    $fin = $inicio + strlen($fila->ancla);
    $antes = substr($texto, 0, $inicio);
    $despues = substr($texto, $fin);
    $corto_antes = mb_strlen($antes) > 220 ? '…' . mb_substr($antes, -220) : $antes;
    $corto_despues = mb_strlen($despues) > 220 ? mb_substr($despues, 0, 220) . '…' : $despues;
    $ancla = esc_html(substr($texto, $inicio, $fin - $inicio));
    $marcada = $como_enlace
        ? '<a class="aa-seo-enlace" href="' . esc_url(frente() . $fila->destino) . '" target="_blank" rel="noopener">' . $ancla . '</a>'
        : '<mark>' . $ancla . '</mark>';
    return esc_html($corto_antes) . $marcada . esc_html($corto_despues);
}

/** Si hoy se puede poner en la noticia tal y como se sirve. Una lectura por noticia. */
function seo_simulacion(object $fila, array &$servidos): string
{
    $noticia = (int) $fila->noticia;
    if (!array_key_exists($noticia, $servidos)) {
        $servidos[$noticia] = seo_html_servido($noticia);
    }
    $html = $servidos[$noticia];
    if ($html === null) {
        return '<span class="aa-seo-mal">No se puede leer la noticia</span>';
    }
    if ($fila->estado === 'activa') {
        $enlace = '<a href="' . esc_attr($fila->destino) . '">';
        return str_contains($html, $enlace)
            ? '<span class="aa-seo-bien">En la web</span>'
            : '<span class="aa-seo-mal">No sale en la web: se suspenderá en la próxima revisión</span>';
    }
    $prueba = seo_poner($html, (array) $fila);
    return isset($prueba['error'])
        ? '<span class="aa-seo-mal">No se puede poner: ' . esc_html($prueba['error']) . '</span>'
        : '<span class="aa-seo-bien">Se puede poner</span>';
}

function seo_quien(int $id): string
{
    if ($id === 0) {
        return 'el sistema';
    }
    $usuario = get_userdata($id);
    return $usuario ? $usuario->display_name : "usuario $id";
}

function seo_fecha(string $gmt): string
{
    return $gmt ? wp_date('j M Y, H:i', strtotime($gmt . ' UTC')) : '';
}

function pantalla_seo(): void
{
    if (!current_user_can('edit_posts')) {
        wp_die('No tienes permiso para ver los enlaces SEO.', '', ['response' => 403]);
    }
    global $wpdb;
    $f = seo_filtros(wp_unslash($_GET));
    $revisa = current_user_can('aa_seo_revisar');
    if ($f['vista'] === 'historial' && !$revisa) {
        $f['vista'] = 'propuesta'; // el historial y los lotes son de toda la redacción
    }
    $configura = current_user_can('aa_seo_configurar');
    $usuario = get_current_user_id();

    echo '<div class="wrap aa-seo">';
    echo '<h1>Enlaces SEO</h1>';
    echo '<p class="aa-seo-intro">Enlaces internos que propone el motor en el texto de las noticias. Al aprobar uno, '
        . 'el gestor comprueba que su destino responde bien y que se puede poner en la noticia tal y como se publica; '
        . 'después aparece en la web en unos minutos. <strong>El texto guardado de la noticia no cambia nunca</strong>: '
        . 'el enlace se añade al servirla y se quita al retirarlo.</p>';
    seo_pintar_salud();

    $aviso = get_transient('almanzora_seo_aviso_' . $usuario);
    if ($aviso) {
        delete_transient('almanzora_seo_aviso_' . $usuario);
        echo '<div class="notice notice-info is-dismissible"><p>' . esc_html($aviso) . '</p></div>';
    }

    // El interruptor general.
    $encendida = seo_capa_encendida();
    echo '<div class="aa-seo-capa ' . ($encendida ? 'is-on' : 'is-off') . '"><span>'
        . ($encendida ? 'Los enlaces aprobados se están poniendo en la web.' : 'Capa apagada: no se pone ningún enlace en la web, aunque esté aprobado.')
        . '</span>';
    if ($revisa && ($cuantas_activas = count(seo_noticias_activas()))) {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
        wp_nonce_field('almanzora_seo');
        echo '<input type="hidden" name="action" value="almanzora_seo"><input type="hidden" name="una" value="revisar:0">';
        echo '<button class="button" type="submit" title="Se hace sola cada día y al guardar cada noticia">'
            . esc_html(sprintf('Revisar ahora las %d noticias con enlaces', $cuantas_activas)) . '</button></form>';
    }
    if ($configura) {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
        wp_nonce_field('almanzora_seo');
        echo '<input type="hidden" name="action" value="almanzora_seo"><input type="hidden" name="una" value="capa:0">';
        echo '<button class="button" type="submit" onclick="return confirm(this.dataset.pregunta)" data-pregunta="'
            . esc_attr($encendida ? '¿Quitar de la web todos los enlaces automáticos? Se pueden volver a poner con el mismo botón.' : '¿Volver a poner en la web los enlaces activos?') . '">'
            . ($encendida ? 'Apagar la capa' : 'Encender la capa') . '</button></form>';
    }
    echo '</div>';

    // Los grupos de revisión (el piloto): se ven aparte y con su progreso.
    if ($f['grupo'] === '' && $f['vista'] !== 'historial') {
        foreach ($wpdb->get_results('SELECT a.grupo, COUNT(*) total, SUM(a.estado = \'propuesta\') pendientes FROM ' . seo_tabla()
            . " a LEFT JOIN {$wpdb->posts} p ON p.ID = a.noticia WHERE a.grupo <> '' AND " . seo_donde($f, false)
            . ' GROUP BY a.grupo HAVING pendientes > 0 ORDER BY a.grupo') as $grupo) {
            echo '<div class="aa-seo-grupo"><span><strong>' . esc_html(seo_nombre_grupo($grupo->grupo)) . '</strong>: '
                . esc_html(sprintf('%d propuestas elegidas para revisar primero; quedan %d.', (int) $grupo->total, (int) $grupo->pendientes))
                . '</span> <a class="button button-primary" href="' . esc_url(seo_url(['vista' => 'propuesta', 'grupo' => $grupo->grupo])) . '">Revisar</a></div>';
        }
    }

    // Pestañas por estado, con cuántas hay.
    $cuantas = [];
    foreach ($wpdb->get_results('SELECT a.estado, COUNT(*) n FROM ' . seo_tabla() . " a LEFT JOIN {$wpdb->posts} p ON p.ID = a.noticia WHERE "
        . seo_donde(array_merge($f, ['confianza' => '', 'destino' => '', 'buscar' => '']), false) . ' GROUP BY a.estado') as $fila) {
        $cuantas[$fila->estado] = (int) $fila->n;
    }
    echo '<ul class="subsubsub">';
    $pestanas = [];
    foreach (SEO_NOMBRES_ESTADO as $estado => $nombre) {
        $pestanas[] = '<li><a href="' . esc_url(seo_url(['vista' => $estado, 'grupo' => $f['grupo']])) . '"' . ($f['vista'] === $estado ? ' class="current" aria-current="page"' : '') . '>'
            . esc_html($nombre) . ' <span class="count">(' . number_format_i18n($cuantas[$estado] ?? 0) . ')</span></a>';
    }
    if ($revisa) {
        $pestanas[] = '<li><a href="' . esc_url(seo_url(['vista' => 'historial'])) . '"' . ($f['vista'] === 'historial' ? ' class="current" aria-current="page"' : '') . '>Historial</a>';
    }
    echo implode(' |</li>', $pestanas) . '</li></ul><br class="clear">';
    if ($f['grupo'] !== '' && $revisa) {
        pantalla_seo_resumen_grupo($f['grupo']);
    }

    if ($f['vista'] === 'historial') {
        pantalla_seo_historial($f, $configura);
        echo '</div>';
        return;
    }

    // Filtros.
    echo '<form method="get" class="aa-seo-filtros"><input type="hidden" name="page" value="almanzora-seo">';
    echo '<input type="hidden" name="vista" value="' . esc_attr($f['vista']) . '">';
    if ($f['grupo'] !== '') {
        echo '<input type="hidden" name="grupo" value="' . esc_attr($f['grupo']) . '">';
    }
    echo '<label>Confianza <select name="confianza"><option value="">Todas</option>';
    foreach (['alta' => 'Alta', 'media' => 'Media'] as $valor => $nombre) {
        echo '<option value="' . esc_attr($valor) . '"' . selected($f['confianza'], $valor, false) . '>' . esc_html($nombre) . '</option>';
    }
    echo '</select></label> <label>Destino <select name="destino"><option value="">Todos</option>';
    foreach (SEO_NOMBRES_DESTINO as $valor => $nombre) {
        echo '<option value="' . esc_attr($valor) . '"' . selected($f['destino'], $valor, false) . '>' . esc_html($nombre) . '</option>';
    }
    echo '</select></label> <label>Buscar <input type="search" name="buscar" value="' . esc_attr($f['buscar']) . '" placeholder="titular, palabras o destino"></label> ';
    echo '<button class="button" type="submit">Filtrar</button></form>';

    $donde = seo_donde($f);
    $total = (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . seo_tabla() . " a LEFT JOIN {$wpdb->posts} p ON p.ID = a.noticia WHERE $donde");
    $paginas = max(1, (int) ceil($total / SEO_POR_PAGINA));
    $pagina = min($f['paged'], $paginas);
    $filas = $wpdb->get_results('SELECT a.*, p.post_title, p.post_name, p.post_date FROM ' . seo_tabla()
        . " a LEFT JOIN {$wpdb->posts} p ON p.ID = a.noticia WHERE $donde ORDER BY a.puntuacion DESC, a.id ASC LIMIT "
        . SEO_POR_PAGINA . ' OFFSET ' . (($pagina - 1) * SEO_POR_PAGINA));

    echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
    wp_nonce_field('almanzora_seo');
    echo '<input type="hidden" name="action" value="almanzora_seo">';
    foreach (['vista', 'confianza', 'destino', 'buscar', 'grupo'] as $clave) {
        echo '<input type="hidden" name="filtro[' . esc_attr($clave) . ']" value="' . esc_attr($f[$clave]) . '">';
    }

    $acciones_vista = array_keys(array_filter(SEO_ACCIONES, fn ($a) => in_array($f['vista'], $a[0], true)));
    echo '<div class="tablenav top">';
    if ($revisa && $acciones_vista && $filas) {
        echo '<div class="alignleft actions bulkactions"><select name="accion"><option value="">Con las marcadas…</option>';
        foreach ($acciones_vista as $accion) {
            echo '<option value="' . esc_attr($accion) . '">' . esc_html(SEO_NOMBRES_ACCION[$accion]) . '</option>';
        }
        echo '</select> <button class="button action" type="submit">Hacer</button></div>';
    }
    // En un grupo de revisión (el piloto) se decide una a una: sin aprobar en bloque por filtro.
    if ($configura && $f['vista'] === 'propuesta' && $f['grupo'] === '' && $total) {
        $n = min($total, SEO_MAX_BLOQUE);
        echo '<div class="alignleft actions"><button class="button" type="submit" name="una" value="aprobar_filtradas:0" onclick="return confirm(this.dataset.pregunta)" data-pregunta="'
            . esc_attr(sprintf('¿Aprobar las %d primeras propuestas de este filtro, por puntuación? Cada una se activa solo si su destino y su párrafo se comprueban bien.', $n))
            . '">Aprobar las ' . (int) $n . ' primeras de este filtro</button></div>';
    }
    echo '<div class="tablenav-pages"><span class="displaying-num">' . sprintf('%s en total', number_format_i18n($total)) . '</span>';
    if ($paginas > 1) {
        echo ' <span class="pagination-links">';
        if ($pagina > 1) {
            echo '<a class="button" href="' . esc_url(seo_url($f, ['paged' => $pagina - 1])) . '">‹ Anterior</a> ';
        }
        echo '<span class="paging-input">Página ' . (int) $pagina . ' de ' . (int) $paginas . '</span>';
        if ($pagina < $paginas) {
            echo ' <a class="button" href="' . esc_url(seo_url($f, ['paged' => $pagina + 1])) . '">Siguiente ›</a>';
        }
        echo '</span>';
    }
    echo '</div><br class="clear"></div>';

    if (!$filas) {
        echo '<p class="aa-seo-vacio">' . ($f['vista'] === 'propuesta' && !$total
            ? 'No hay propuestas con este filtro. Las carga el motor con <code>wp almanzora seo importar</code>.'
            : 'No hay nada con este filtro.') . '</p></form></div>';
        return;
    }

    echo '<table class="wp-list-table widefat striped aa-seo-tabla"><thead><tr>';
    echo '<td class="check-column">' . ($revisa ? '<input type="checkbox" onclick="for (const c of this.closest(\'table\').querySelectorAll(\'tbody input[type=checkbox]\')) c.checked = this.checked" aria-label="Marcar todas">' : '') . '</td>';
    echo '<th class="aa-seo-col-noticia">Noticia</th><th>Párrafo</th><th class="aa-seo-col-destino">Destino</th><th class="aa-seo-col-puntos">Puntuación</th><th class="aa-seo-col-estado">Estado</th></tr></thead><tbody>';
    $servidos = [];
    foreach ($filas as $fila) {
        $puede = $revisa && current_user_can('edit_post', (int) $fila->noticia);
        $acciones = array_keys(array_filter(SEO_ACCIONES, fn ($a) => in_array($fila->estado, $a[0], true)));
        echo '<tr>';
        echo '<th class="check-column">' . ($puede && $acciones ? '<input type="checkbox" name="ids[]" value="' . (int) $fila->id . '" aria-label="Marcar">' : '') . '</th>';
        echo '<td><strong><a href="' . esc_url(frente() . '/' . $fila->post_name . '/') . '" target="_blank" rel="noopener">' . esc_html($fila->post_title ?: '(sin título)') . '</a></strong>';
        echo '<div class="aa-seo-meta">' . esc_html(mysql2date('j M Y', (string) $fila->post_date)) . ' · <a href="' . esc_url(get_edit_post_link((int) $fila->noticia) ?: '') . '">Editar</a></div></td>';
        echo '<td><p class="aa-seo-fragmento">' . seo_fragmento($fila, $fila->estado === 'activa') . '</p>';
        echo '<div class="aa-seo-meta">Párrafo ' . (int) $fila->parrafo . ' · «' . esc_html($fila->ancla) . '»'
            . ($fila->entidad && $fila->entidad !== $fila->ancla ? ' (' . esc_html($fila->entidad) . ')' : '') . '</div></td>';
        echo '<td><a href="' . esc_url(frente() . $fila->destino) . '" target="_blank" rel="noopener">' . esc_html($fila->destino_titulo ?: $fila->destino) . '</a>';
        echo '<div class="aa-seo-meta"><span class="aa-seo-tipo">' . esc_html(SEO_NOMBRES_DESTINO[$fila->destino_tipo] ?? $fila->destino_tipo) . '</span> <code>' . esc_html($fila->destino) . '</code></div></td>';
        echo '<td><span class="aa-seo-puntos">' . esc_html(number_format_i18n((float) $fila->puntuacion, 2)) . '</span> <span class="aa-seo-confianza is-' . esc_attr($fila->confianza) . '">' . esc_html($fila->confianza) . '</span>';
        echo '<details><summary>Por qué</summary><dl>';
        $desglose = json_decode((string) $fila->desglose, true) ?: [];
        foreach (SEO_DESGLOSE as $clave => [$nombre, $peso]) {
            if (isset($desglose[$clave])) {
                echo '<dt>' . esc_html($nombre) . ' <small>×' . esc_html(number_format_i18n($peso, 2)) . '</small></dt><dd>' . esc_html(number_format_i18n((float) $desglose[$clave], 2)) . '</dd>';
            }
        }
        echo '</dl><p>' . esc_html($fila->motivo) . '</p></details></td>';
        echo '<td><span class="aa-seo-estado is-' . esc_attr($fila->estado) . '">' . esc_html(SEO_NOMBRE_ESTADO[$fila->estado] ?? $fila->estado) . '</span>';
        if (!in_array($fila->estado, ['rechazada', 'retirada'], true)) {
            echo '<div class="aa-seo-simulacion">' . seo_simulacion($fila, $servidos) . '</div>';
        }
        if ($fila->nota !== '') {
            echo '<div class="aa-seo-meta">' . esc_html($fila->nota) . '</div>';
        }
        if ($puede) {
            if (in_array('rechazar', $acciones, true)) {
                echo '<label class="aa-seo-motivo"><span class="screen-reader-text">Motivo si la rechazas</span><select name="motivo[' . (int) $fila->id . ']">'
                    . '<option value="">Motivo si la rechazas…</option>';
                foreach (SEO_MOTIVOS_RECHAZO as $clave => $texto) {
                    echo '<option value="' . esc_attr($clave) . '">' . esc_html($texto) . '</option>';
                }
                echo '</select></label>';
            }
            echo '<div class="aa-seo-acciones">';
            foreach ($acciones as $accion) {
                echo '<button class="button' . ($accion === 'aprobar' ? ' button-primary' : '') . '" type="submit" name="una" value="' . esc_attr($accion . ':' . (int) $fila->id) . '">'
                    . esc_html(SEO_NOMBRES_ACCION[$accion]) . '</button> ';
            }
            echo '</div>';
        }
        echo '</td></tr>';
    }
    echo '</tbody></table></form></div>';
}

/** El nombre que ve la redacción de un grupo de revisión. */
function seo_nombre_grupo(string $grupo): string
{
    if ($grupo === 'piloto-fase4') {
        return 'Piloto de enlaces';
    }
    return preg_match('~^lote-(\d+)$~', $grupo, $m) ? "Lote {$m[1]} de enlaces" : 'Grupo ' . $grupo;
}

/**
 * Cómo va un grupo de revisión: por tipo de destino, cuántas se aprobaron, cuántas se
 * rechazaron (y por qué) y cuántas faltan. Es lo que dice qué reglas del motor endurecer.
 */
function pantalla_seo_resumen_grupo(string $grupo): void
{
    global $wpdb;
    $filas = $wpdb->get_results($wpdb->prepare('SELECT destino_tipo, estado, COUNT(*) n FROM ' . seo_tabla() . ' WHERE grupo = %s GROUP BY destino_tipo, estado', $grupo));
    if (!$filas) {
        return;
    }
    $tabla = [];
    foreach ($filas as $fila) {
        $columna = match ($fila->estado) {
            'propuesta' => 'pendientes',
            'rechazada' => 'rechazadas',
            default => 'aprobadas', // aprobada, activa, suspendida o retirada: alguien dijo que sí
        };
        $tabla[$fila->destino_tipo][$columna] = ($tabla[$fila->destino_tipo][$columna] ?? 0) + (int) $fila->n;
    }
    $motivos = $wpdb->get_results($wpdb->prepare('SELECT nota, COUNT(*) n FROM ' . seo_tabla() . " WHERE grupo = %s AND estado = 'rechazada' AND nota <> '' GROUP BY nota ORDER BY n DESC", $grupo));
    echo '<div class="aa-seo-resumen"><h2>' . esc_html(seo_nombre_grupo($grupo)) . ' <a class="aa-seo-quitar" href="' . esc_url(seo_url(['vista' => 'propuesta'])) . '">ver todas las propuestas</a></h2>';
    echo '<table class="widefat"><thead><tr><th>Destino</th><th>Aprobadas</th><th>Rechazadas</th><th>Por revisar</th><th>Aceptación</th></tr></thead><tbody>';
    foreach ($tabla as $tipo => $c) {
        $decididas = ($c['aprobadas'] ?? 0) + ($c['rechazadas'] ?? 0);
        echo '<tr><td>' . esc_html(SEO_NOMBRES_DESTINO[$tipo] ?? $tipo) . '</td><td>' . (int) ($c['aprobadas'] ?? 0) . '</td><td>' . (int) ($c['rechazadas'] ?? 0)
            . '</td><td>' . (int) ($c['pendientes'] ?? 0) . '</td><td>' . ($decididas ? esc_html(number_format_i18n(100 * ($c['aprobadas'] ?? 0) / $decididas)) . ' %' : '—') . '</td></tr>';
    }
    echo '</tbody></table>';
    if ($motivos) {
        echo '<p class="aa-seo-meta">Motivos de rechazo: ' . esc_html(implode(' · ', array_map(fn ($m) => "{$m->nota} ({$m->n})", $motivos))) . '</p>';
    }
    echo '</div>';
}

function pantalla_seo_historial(array $f, bool $configura): void
{
    global $wpdb;
    $lotes = $wpdb->get_results('SELECT lote, COUNT(*) total, SUM(estado = \'activa\') activas, MIN(quien) quien FROM ' . seo_tabla()
        . " WHERE lote <> '' GROUP BY lote ORDER BY lote DESC LIMIT 30");
    if ($lotes) {
        echo '<h2>Lotes aprobados</h2><table class="wp-list-table widefat striped aa-seo-lotes"><thead><tr><th>Lote</th><th>Quién</th><th>Enlaces</th><th>En la web</th><th></th></tr></thead><tbody>';
        foreach ($lotes as $lote) {
            echo '<tr><td><a href="' . esc_url(seo_url(['vista' => 'historial', 'lote' => $lote->lote])) . '"><code>' . esc_html($lote->lote) . '</code></a></td>';
            echo '<td>' . esc_html(seo_quien((int) $lote->quien)) . '</td><td>' . (int) $lote->total . '</td><td>' . (int) $lote->activas . '</td><td>';
            if ($configura && (int) $lote->activas > 0) {
                echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
                wp_nonce_field('almanzora_seo');
                echo '<input type="hidden" name="action" value="almanzora_seo"><input type="hidden" name="lote" value="' . esc_attr($lote->lote) . '">';
                echo '<button class="button" type="submit" name="una" value="retirar_lote:0" onclick="return confirm(this.dataset.pregunta)" data-pregunta="'
                    . esc_attr(sprintf('¿Retirar de la web los %d enlaces de este lote?', (int) $lote->activas)) . '">Retirar el lote</button></form>';
            }
            echo '</td></tr>';
        }
        echo '</tbody></table>';
    }

    $donde = $f['lote'] !== '' ? $wpdb->prepare('WHERE h.lote = %s', $f['lote']) : '';
    $filas = $wpdb->get_results('SELECT h.*, a.ancla, a.destino, p.post_title FROM ' . seo_tabla_historial() . ' h LEFT JOIN ' . seo_tabla()
        . " a ON a.id = h.anotacion LEFT JOIN {$wpdb->posts} p ON p.ID = h.noticia $donde ORDER BY h.id DESC LIMIT 200");
    echo '<h2>' . ($f['lote'] !== '' ? 'Lote <code>' . esc_html($f['lote']) . '</code> · <a href="' . esc_url(seo_url(['vista' => 'historial'])) . '">todo el historial</a>' : 'Últimos cambios') . '</h2>';
    if (!$filas) {
        echo '<p class="aa-seo-vacio">Todavía no hay nada en el historial.</p>';
        return;
    }
    echo '<table class="wp-list-table widefat striped"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Noticia</th><th>Enlace</th><th>Antes → después</th><th>Nota</th></tr></thead><tbody>';
    foreach ($filas as $fila) {
        echo '<tr><td>' . esc_html(seo_fecha($fila->cuando)) . '</td><td>' . esc_html(seo_quien((int) $fila->quien)) . '</td><td>' . esc_html($fila->accion) . '</td>';
        echo '<td>' . esc_html($fila->post_title ?? '') . '</td><td>«' . esc_html($fila->ancla ?? '') . '» → <code>' . esc_html($fila->destino ?? '') . '</code></td>';
        echo '<td>' . esc_html(($fila->antes ?: '—') . ' → ' . $fila->despues) . '</td><td>' . esc_html($fila->nota) . '</td></tr>';
    }
    echo '</tbody></table>';
}

/** Las primeras propuestas (por puntuación) de un filtro, hasta el máximo de un bloque. */
function seo_ids_filtrados(array $f): array
{
    global $wpdb;
    $f['vista'] = 'propuesta';
    return array_map('intval', $wpdb->get_col('SELECT a.id FROM ' . seo_tabla() . " a LEFT JOIN {$wpdb->posts} p ON p.ID = a.noticia WHERE "
        . seo_donde($f) . ' ORDER BY a.puntuacion DESC, a.id ASC LIMIT ' . SEO_MAX_BLOQUE) ?: []);
}

add_action('admin_post_almanzora_seo', function () {
    if (!current_user_can('aa_seo_revisar')) {
        wp_die('No tienes permiso para revisar enlaces.', '', ['response' => 403]);
    }
    check_admin_referer('almanzora_seo');
    $datos = wp_unslash($_POST);
    $f = seo_filtros((array) ($datos['filtro'] ?? []));
    $volver = seo_url($f);
    [$accion, $uno] = array_pad(explode(':', (string) ($datos['una'] ?? ''), 2), 2, '');
    $ids = $accion !== '' ? [(int) $uno] : array_map('intval', (array) ($datos['ids'] ?? []));
    $accion = $accion !== '' ? $accion : (string) ($datos['accion'] ?? '');
    $configura = current_user_can('aa_seo_configurar');
    $lote = seo_nuevo_lote();
    $aviso = '';

    if ($accion === 'revisar') {
        $aviso = sprintf('Revisadas las noticias con enlaces: %d suspendidos porque ya no encajan.', seo_revisar_todas());
        $volver = seo_url(['vista' => 'suspendida']);
    } elseif ($accion === 'capa' && $configura) {
        $encender = !seo_capa_encendida();
        update_option(SEO_OPCION_CAPA, $encender ? '1' : '0', true);
        $aviso = $encender ? 'Capa encendida: los enlaces activos vuelven a la web en unos minutos.' : 'Capa apagada: los enlaces automáticos salen de la web en unos minutos.';
        $volver = seo_url(['vista' => 'activa']);
    } elseif ($accion === 'retirar_lote' && $configura) {
        global $wpdb;
        $del_lote = preg_match('~^[0-9a-z-]{1,40}$~', (string) ($datos['lote'] ?? '')) ? $datos['lote'] : '';
        $n = 0;
        foreach ($del_lote === '' ? [] : $wpdb->get_col($wpdb->prepare('SELECT id FROM ' . seo_tabla() . ' WHERE lote = %s AND estado = %s', $del_lote, 'activa')) as $id) {
            $n += seo_cambiar((int) $id, ['activa'], 'retirada', 'retirar', $del_lote, 'lote retirado entero') ? 1 : 0;
        }
        $aviso = sprintf('Retirados %d enlaces del lote %s.', $n, $del_lote);
        $volver = seo_url(['vista' => 'historial', 'lote' => $del_lote]);
    } else {
        if ($accion === 'aprobar_filtradas' && $configura && $f['grupo'] === '') {
            $ids = seo_ids_filtrados($f);
            $accion = 'aprobar';
        }
        if (!isset(SEO_ACCIONES[$accion]) || !$ids) {
            set_transient('almanzora_seo_aviso_' . get_current_user_id(), 'Elige una acción y marca al menos una fila.', 60);
            wp_safe_redirect($volver);
            exit;
        }
        $ids = array_slice(array_unique($ids), 0, SEO_MAX_BLOQUE);
        $quedan = [];
        foreach ($ids as $id) {
            $fila = seo_fila($id);
            if (!$fila || !current_user_can('edit_post', (int) $fila->noticia)) {
                $quedan['sin permiso'] = ($quedan['sin permiso'] ?? 0) + 1;
                continue;
            }
            $motivo = (string) ($datos['motivo'][$id] ?? '');
            $nota = $accion === 'rechazar' && isset(SEO_MOTIVOS_RECHAZO[$motivo]) ? SEO_MOTIVOS_RECHAZO[$motivo] : '';
            $estado = seo_hacer($accion, $id, $lote, $nota) ?: 'sin cambios';
            $quedan[$estado] = ($quedan[$estado] ?? 0) + 1;
        }
        $partes = [];
        foreach ($quedan as $estado => $n) {
            $partes[] = $n . ' ' . (SEO_NOMBRES_ESTADO[$estado] ?? $estado);
        }
        $aviso = SEO_NOMBRES_ACCION[$accion] . ': ' . strtolower(implode(', ', $partes)) . '.'
            . (($quedan['aprobada'] ?? 0) + ($quedan['suspendida'] ?? 0) ? ' Las que no se activaron llevan el motivo en su fila.' : '');
    }
    set_transient('almanzora_seo_aviso_' . get_current_user_id(), $aviso, 60);
    wp_safe_redirect($volver);
    exit;
});
