<?php
/**
 * Publicidad: los 22 huecos de la web (izq-1..7, der-1..7, centro-1..8).
 *
 * Cada campaña lleva creatividades de la biblioteca (imagen, vídeo o YouTube)
 * o el código HTML de una red, y su anunciante, enlace, apertura, rotación,
 * interruptor y fechas. Se guarda en la opción `aa_astro_anuncios` y sale en
 * GET /almanzora/v1/portal con `activo` ya evaluado para el día de hoy.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const APERTURAS = ['auto' => 'Automático', 'misma' => 'Esta pestaña', 'nueva' => 'Pestaña nueva'];
const ROTACION_POR_DEFECTO = 6000;
const MEDIOS_POR_HUECO = 20;

/** Los huecos con su rótulo, en el orden de la web. */
function huecos(): array
{
    $huecos = [];
    foreach (['izq' => 'Izquierda', 'der' => 'Derecha', 'centro' => 'Centro'] as $grupo => $nombre) {
        $numero = $grupo === 'centro' ? 8 : 7;
        for ($i = 1; $i <= $numero; $i++) {
            $huecos["$grupo-$i"] = "$nombre $i";
        }
    }
    return $huecos;
}

/** Una dirección http(s) con host, o '' si no lo es. */
function url_http($valor): string
{
    if (!is_string($valor) || trim($valor) === '') {
        return '';
    }
    $url = esc_url_raw(trim($valor), ['https', 'http']);
    return $url && wp_parse_url($url, PHP_URL_HOST) ? $url : '';
}

function tipo_de_medio(string $url): string
{
    $host = strtolower((string) wp_parse_url($url, PHP_URL_HOST));
    if (preg_match('~(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$~', $host)) {
        return 'youtube';
    }
    return preg_match('/\.(mp4|webm|mov)$/i', (string) wp_parse_url($url, PHP_URL_PATH)) ? 'video' : 'image';
}

function fecha_o_vacia($valor): string
{
    $valor = is_string($valor) ? trim($valor) : '';
    return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $valor, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $valor : '';
}

/**
 * La campaña saneada, o null si no queda nada que enseñar.
 *
 * Acepta también la forma antigua, con `medios` como lista de direcciones. El
 * código de red solo entra si $puede_html; si no, se conserva $html_guardado,
 * para que un editor sin `unfiltered_html` no lo borre ni lo cambie al guardar.
 */
function normalizar_anuncio(array $bruto, bool $puede_html, string $html_guardado = ''): ?array
{
    $medios = [];
    foreach ((array) ($bruto['medios'] ?? []) as $medio) {
        $url = url_http(is_array($medio) ? ($medio['url'] ?? '') : $medio);
        if ($url === '' || count($medios) >= MEDIOS_POR_HUECO) {
            continue;
        }
        $pieza = ['tipo' => tipo_de_medio($url), 'url' => $url];
        $poster = is_array($medio) ? url_http($medio['poster'] ?? '') : '';
        if ($poster !== '') {
            $pieza['poster'] = $poster;
        }
        $medios[] = $pieza;
    }
    $html = $puede_html ? trim((string) ($bruto['html'] ?? '')) : $html_guardado;
    if (!$medios && $html === '') {
        return null;
    }
    $apertura = (string) ($bruto['apertura'] ?? 'auto');
    $formato = $bruto['formato'] ?? null;
    $rotacion = is_numeric($bruto['rotacionMs'] ?? null) ? (int) $bruto['rotacionMs'] : ROTACION_POR_DEFECTO;
    return [
        'anunciante' => sanitize_text_field((string) ($bruto['anunciante'] ?? '')),
        'destino' => url_http($bruto['destino'] ?? ''),
        'apertura' => isset(APERTURAS[$apertura]) ? $apertura : 'auto',
        'formato' => in_array($formato, ['ancho', 'pequeno'], true) ? $formato : null,
        'medios' => $medios,
        'html' => $html,
        'rotacionMs' => max(2000, min(30000, $rotacion)),
        'activo' => array_key_exists('activo', $bruto) ? filter_var($bruto['activo'], FILTER_VALIDATE_BOOLEAN) : true,
        'inicio' => fecha_o_vacia($bruto['inicio'] ?? ''),
        'fin' => fecha_o_vacia($bruto['fin'] ?? ''),
    ];
}

/** Encendida y dentro de sus fechas; el primer y el último día cuentan. */
function anuncio_vigente(array $anuncio, string $hoy): bool
{
    return !empty($anuncio['activo'])
        && (empty($anuncio['inicio']) || $hoy >= $anuncio['inicio'])
        && (empty($anuncio['fin']) || $hoy <= $anuncio['fin']);
}

/** Lo que va en `portal.anuncios`: lo guardado, con `activo` evaluado para $hoy. */
function anuncios_publicos(string $hoy): array
{
    $huecos = huecos();
    $publicos = [];
    foreach ((array) get_option('aa_astro_anuncios', []) as $hueco => $guardado) {
        if (!isset($huecos[$hueco]) || !is_array($guardado)) {
            continue;
        }
        $anuncio = normalizar_anuncio($guardado, true);
        if ($anuncio === null) {
            continue;
        }
        $anuncio['formato'] = formato_de($hueco, $anuncio['formato']);
        $anuncio['activo'] = anuncio_vigente($anuncio, $hoy);
        $publicos[$hueco] = $anuncio;
    }
    return $publicos;
}

/** Solo los huecos centrales tienen formato; centro-1 es ancho de fábrica. */
function formato_de(string $hueco, ?string $formato): ?string
{
    if (!str_starts_with($hueco, 'centro-')) {
        return null;
    }
    return $formato ?? ($hueco === 'centro-1' ? 'ancho' : 'pequeno');
}

/**
 * Sustituye todas las campañas por las de $entrada (hueco => campaña).
 *
 * @return string[] errores para enseñar en la pantalla
 */
function guardar_anuncios(array $entrada, bool $puede_html): array
{
    $huecos = huecos();
    $guardados = (array) get_option('aa_astro_anuncios', []);
    $anuncios = [];
    $errores = [];
    foreach ($entrada as $hueco => $bruto) {
        if (!isset($huecos[$hueco])) {
            $errores[] = sprintf('«%s» no es un hueco de publicidad.', $hueco);
            continue;
        }
        if (!is_array($bruto)) {
            continue;
        }
        $anuncio = normalizar_anuncio($bruto, $puede_html, (string) ($guardados[$hueco]['html'] ?? ''));
        if ($anuncio === null) {
            continue;
        }
        $anuncio['formato'] = formato_de($hueco, $anuncio['formato']);
        if ($anuncio['inicio'] !== '' && $anuncio['fin'] !== '' && $anuncio['fin'] < $anuncio['inicio']) {
            $errores[] = sprintf('%s: la fecha final es anterior a la inicial, así que la campaña no se verá.', $huecos[$hueco]);
        }
        $anuncios[$hueco] = $anuncio;
    }
    update_option('aa_astro_anuncios', $anuncios, false);
    return $errores;
}

/* ---------- Escritorio ---------- */

add_action('admin_menu', function () {
    $pagina = add_submenu_page('almanzora-astro', 'Publicidad', 'Publicidad', 'manage_options', 'almanzora-publicidad',
        __NAMESPACE__ . '\\pantalla_publicidad');
    add_action("load-$pagina", function () {
        wp_enqueue_media();
        wp_enqueue_script('almanzora-astro-medios', plugins_url('medios.js', dirname(__DIR__) . '/almanzora-astro.php'), ['media-editor'], '1.2.0', true);
    });
}, 11);

add_action('admin_post_almanzora_publicidad', function () {
    if (!current_user_can('manage_options')) {
        wp_die('No tienes permiso para modificar la publicidad.', '', ['response' => 403]);
    }
    check_admin_referer('almanzora_publicidad');
    $puede_html = current_user_can('unfiltered_html');
    $datos = (array) (wp_unslash($_POST)['anuncios'] ?? []);
    $guardados = (array) get_option('aa_astro_anuncios', []);
    $entrada = [];
    foreach (array_keys(huecos()) as $hueco) {
        $fila = (array) ($datos[$hueco] ?? []);
        // El cuadro de archivos no enseña los pósteres: se conservan los de cada dirección que siga.
        $posteres = array_column((array) ($guardados[$hueco]['medios'] ?? []), 'poster', 'url');
        $medios = [];
        foreach (preg_split('/\R/', (string) ($fila['medios'] ?? '')) as $linea) {
            $linea = trim($linea);
            if ($linea !== '') {
                $medios[] = ['url' => $linea, 'poster' => $posteres[$linea] ?? ''];
            }
        }
        $segundos = is_numeric($fila['segundos'] ?? null) ? (float) $fila['segundos'] : ROTACION_POR_DEFECTO / 1000;
        $entrada[$hueco] = [
            'anunciante' => $fila['anunciante'] ?? '',
            'destino' => $fila['destino'] ?? '',
            'apertura' => $fila['apertura'] ?? 'auto',
            'formato' => $fila['formato'] ?? null,
            'medios' => $medios,
            'html' => $fila['html'] ?? '',
            'rotacionMs' => (int) round($segundos * 1000),
            'activo' => !empty($fila['activo']),
            'inicio' => $fila['inicio'] ?? '',
            'fin' => $fila['fin'] ?? '',
        ];
    }
    volver_con_avisos('almanzora-publicidad', guardar_anuncios($entrada, $puede_html));
});

function pantalla_publicidad(): void
{
    $anuncios = (array) get_option('aa_astro_anuncios', []);
    $puede_html = current_user_can('unfiltered_html');
    $hoy = wp_date('Y-m-d');
    ?>
    <div class="wrap">
        <h1>Publicidad</h1>
        <?php avisos(); ?>
        <p>Selecciona imágenes o vídeos de la biblioteca, o pega enlaces de YouTube. Varias piezas en un mismo hueco se alternan. Deja vacíos los archivos<?php echo $puede_html ? ' y el código' : ''; ?> para retirar la campaña.</p>
        <?php if ($puede_html) : ?>
            <p><strong>El código de red se inyecta tal cual en la web.</strong> Pega solo el que te dé la red publicitaria.</p>
        <?php endif; ?>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="almanzora_publicidad">
            <?php wp_nonce_field('almanzora_publicidad'); ?>
            <?php foreach (huecos() as $hueco => $nombre) :
                $anuncio = is_array($anuncios[$hueco] ?? null) ? $anuncios[$hueco] : [];
                $campo = 'anuncios[' . $hueco . ']';
                $estado = !$anuncio ? 'Libre' : (anuncio_vigente($anuncio, $hoy) ? 'En marcha' : 'Parada o fuera de fechas');
                $urls = array_map(fn ($m) => is_array($m) ? ($m['url'] ?? '') : (string) $m, (array) ($anuncio['medios'] ?? []));
                ?>
                <details class="card" style="max-width:880px">
                    <summary style="cursor:pointer"><strong><?php echo esc_html($nombre); ?></strong> · <?php echo esc_html(($anuncio['anunciante'] ?? '') ?: 'Sin anunciante'); ?> · <?php echo esc_html($estado); ?></summary>
                    <p>
                        <label>Anunciante <input name="<?php echo esc_attr($campo); ?>[anunciante]" value="<?php echo esc_attr($anuncio['anunciante'] ?? ''); ?>"></label>
                        <label>Enlace <input type="url" class="regular-text" name="<?php echo esc_attr($campo); ?>[destino]" value="<?php echo esc_attr($anuncio['destino'] ?? ''); ?>"></label>
                        <label>Abrir en <select name="<?php echo esc_attr($campo); ?>[apertura]">
                            <?php foreach (APERTURAS as $valor => $texto) : ?>
                                <option value="<?php echo esc_attr($valor); ?>" <?php selected($anuncio['apertura'] ?? 'auto', $valor); ?>><?php echo esc_html($texto); ?></option>
                            <?php endforeach; ?>
                        </select></label>
                    </p>
                    <?php if (str_starts_with($hueco, 'centro-')) : ?>
                        <p><label>Formato <select name="<?php echo esc_attr($campo); ?>[formato]">
                            <option value="ancho" <?php selected(formato_de($hueco, $anuncio['formato'] ?? null), 'ancho'); ?>>Ancho 970 × 330</option>
                            <option value="pequeno" <?php selected(formato_de($hueco, $anuncio['formato'] ?? null), 'pequeno'); ?>>Pequeño 300 × 250</option>
                        </select></label></p>
                    <?php endif; ?>
                    <label>Archivos, una dirección por línea
                        <textarea rows="3" class="large-text" name="<?php echo esc_attr($campo); ?>[medios]"><?php echo esc_textarea(implode("\n", $urls)); ?></textarea>
                    </label>
                    <button class="button aa-medios" type="button">Añadir de la biblioteca</button>
                    <?php if ($puede_html) : ?>
                        <p><label>Código de red (opcional)
                            <textarea rows="3" class="large-text code" name="<?php echo esc_attr($campo); ?>[html]"><?php echo esc_textarea($anuncio['html'] ?? ''); ?></textarea>
                        </label></p>
                        <p class="description">Si este código pone cookies (AdSense y otras redes), antes de activarlo hace falta el aviso de cookies: díselo a quien mantiene la web.</p>
                    <?php endif; ?>
                    <p>
                        <label>Segundos entre piezas <input type="number" min="2" max="30" step="1" name="<?php echo esc_attr($campo); ?>[segundos]" value="<?php echo esc_attr((string) (($anuncio['rotacionMs'] ?? ROTACION_POR_DEFECTO) / 1000)); ?>"></label>
                        <label><input type="checkbox" name="<?php echo esc_attr($campo); ?>[activo]" value="1" <?php checked($anuncio['activo'] ?? true); ?>> Activa</label>
                        <label>Desde <input type="date" name="<?php echo esc_attr($campo); ?>[inicio]" value="<?php echo esc_attr($anuncio['inicio'] ?? ''); ?>"></label>
                        <label>Hasta <input type="date" name="<?php echo esc_attr($campo); ?>[fin]" value="<?php echo esc_attr($anuncio['fin'] ?? ''); ?>"></label>
                    </p>
                </details>
            <?php endforeach; ?>
            <?php submit_button('Guardar publicidad'); ?>
        </form>
    </div>
    <?php
}
