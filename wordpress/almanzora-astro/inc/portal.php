<?php
/**
 * Portal y ajustes: las 15 claves que Astro lee del gestor, los vídeos de
 * portada y GET /wp-json/almanzora/v1/portal, que lleva también la publicidad.
 *
 * Las reglas de cada ajuste son copia de `src/lib/cms/ajustesTipos.ts`: si una
 * cambia allí, se cambia aquí. Astro vuelve a validar lo que recibe, así que un
 * desajuste no rompe la web; solo haría que el escritorio aceptara algo que la
 * web descarta (o al revés).
 *
 * `portadaSlug` no está: con WordPress, la apertura la decide la entrada fijada.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const ESTILOS = [
    'clasico' => 'Clásico', 'cartel' => 'Cartel', 'mosaico' => 'Mosaico',
    'tipografico' => 'Tipográfico', 'revista' => 'Revista', 'cinta' => 'Cinta', 'contraste' => 'Contraste',
];

/** Las claves editables con su etiqueta, que es también la de los avisos de error. */
const CLAVES_AJUSTES = [
    'portadaEstilo' => 'Diseño de la apertura',
    'portadaContrasteColor' => 'Color del diseño Contraste',
    'logoAltoEscritorio' => 'Alto del logo en ordenador',
    'logoAltoMovil' => 'Alto del logo en el móvil',
    'logoAltoPie' => 'Alto del logo en el pie',
    'aemetMunicipio' => 'Municipio del tiempo',
    'director' => 'Dirección del periódico',
    'descripcionDiario' => 'Descripción del periódico',
    'radioFrecuencia' => 'Frecuencia de radio',
    'contactoEmail' => 'Correo de redacción',
    'contactoTelefono' => 'Teléfono',
    'titularRazonSocial' => 'Razón social',
    'titularNif' => 'NIF',
    'titularDomicilio' => 'Domicilio social',
    'legalRevision' => 'Fecha de revisión de los textos legales',
];

/** Mínimo y máximo, en píxeles, de cada alto de logo (`LIMITES_AJUSTES`). */
const LIMITES_LOGO = [
    'logoAltoEscritorio' => [28, 140],
    'logoAltoMovil' => [24, 90],
    'logoAltoPie' => [24, 120],
];

/** Claves en las que vacío es un valor («todavía no hay»), no «el de fábrica». */
const VACIO_VALIDO = ['contactoEmail', 'contactoTelefono'];

/** Grupos de la pantalla «Ajustes». El diseño y el color van en «Portada». */
const GRUPOS_AJUSTES = [
    'Logo' => ['logoAltoEscritorio', 'logoAltoMovil', 'logoAltoPie'],
    'Tiempo' => ['aemetMunicipio'],
    'Datos públicos' => ['director', 'descripcionDiario', 'radioFrecuencia'],
    'Contacto' => ['contactoEmail', 'contactoTelefono'],
    'Datos legales' => ['titularRazonSocial', 'titularNif', 'titularDomicilio', 'legalRevision'],
];

function texto_entre(string $valor, int $minimo, int $maximo): ?string
{
    $limpio = preg_replace('/\s+/u', ' ', trim($valor));
    $largo = mb_strlen($limpio);
    return $largo >= $minimo && $largo <= $maximo ? $limpio : null;
}

/** El valor saneado, o null si no vale o la clave no se edita en el gestor. */
function validar_ajuste(string $clave, string $valor): ?string
{
    $limpio = trim($valor);
    switch ($clave) {
        case 'logoAltoEscritorio':
        case 'logoAltoMovil':
        case 'logoAltoPie':
            [$minimo, $maximo] = LIMITES_LOGO[$clave];
            return preg_match('/^\d{1,3}$/', $limpio) && (int) $limpio >= $minimo && (int) $limpio <= $maximo
                ? (string) (int) $limpio : null;
        case 'aemetMunicipio':
            return isset(MUNICIPIOS_TIEMPO[$limpio]) ? $limpio : null;
        case 'portadaEstilo':
            $limpio = strtolower($limpio);
            return isset(ESTILOS[$limpio]) ? $limpio : null;
        case 'portadaContrasteColor':
            $limpio = strtolower($limpio);
            return preg_match('/^#[0-9a-f]{6}$/', $limpio) ? $limpio : null;
        case 'director':
            return texto_entre($valor, 2, 80);
        case 'descripcionDiario':
            return texto_entre($valor, 10, 400);
        case 'radioFrecuencia':
            return texto_entre($valor, 2, 30);
        case 'contactoEmail':
            if ($limpio === '') {
                return '';
            }
            return preg_match('/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i', $limpio) && strlen($limpio) <= 120 ? $limpio : null;
        case 'contactoTelefono':
            $limpio = preg_replace('/\s+/u', ' ', $limpio);
            if ($limpio === '') {
                return '';
            }
            return preg_match('/^[+0-9 ()-]{6,24}$/', $limpio) ? $limpio : null;
        case 'titularRazonSocial':
            return texto_entre($valor, 3, 120);
        case 'titularNif':
            $limpio = preg_replace('/[\s-]/', '', strtoupper($limpio));
            return preg_match('/^[A-Z0-9]{8,10}$/', $limpio) ? $limpio : null;
        case 'titularDomicilio':
            return texto_entre($valor, 6, 200);
        case 'legalRevision':
            // La fecha tiene que existir: «2026-02-30» tiene buena forma y no vale.
            return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $limpio, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1])
                ? $limpio : null;
    }
    return null;
}

/**
 * Guarda las claves presentes en $entrada. Un valor que no vale deja el
 * anterior y apunta un error con la etiqueta del campo; uno vacío borra la
 * clave para que Astro use su valor de fábrica.
 *
 * @return array{ajustes: array, errores: string[]}
 */
function guardar_ajustes(array $entrada): array
{
    $ajustes = (array) get_option('aa_astro_ajustes', []);
    $errores = [];
    foreach ($entrada as $clave => $bruto) {
        if (!isset(CLAVES_AJUSTES[$clave])) {
            $errores[] = sprintf('«%s» no es un ajuste del portal.', $clave);
            continue;
        }
        $valor = is_scalar($bruto) ? (string) $bruto : '';
        if (trim($valor) === '' && !in_array($clave, VACIO_VALIDO, true)) {
            unset($ajustes[$clave]);
            continue;
        }
        $limpio = validar_ajuste($clave, $valor);
        if ($limpio === null) {
            $errores[] = sprintf('%s: «%s» no es válido; se mantiene el valor anterior.', CLAVES_AJUSTES[$clave], $valor);
            continue;
        }
        $ajustes[$clave] = $limpio;
    }
    update_option('aa_astro_ajustes', $ajustes, false);
    return ['ajustes' => $ajustes, 'errores' => $errores];
}

/** Guarda los vídeos de YouTube en su orden, como mucho 40. */
function guardar_videos(array $filas): array
{
    $videos = [];
    foreach ($filas as $fila) {
        if (!is_array($fila) || count($videos) >= 40) {
            continue;
        }
        $url = esc_url_raw((string) ($fila['url'] ?? ''), ['https', 'http']);
        if ($url && preg_match('~^(www\.|m\.)?(youtube\.com|youtu\.be)$~i', wp_parse_url($url, PHP_URL_HOST) ?: '')) {
            $videos[] = ['titulo' => sanitize_text_field((string) ($fila['titulo'] ?? '')), 'url' => $url];
        }
    }
    update_option('aa_astro_videos', $videos, false);
    return $videos;
}

/** Los ajustes guardados que siguen valiendo con las reglas de hoy. */
function ajustes_publicos(): array
{
    $publicos = [];
    foreach ((array) get_option('aa_astro_ajustes', []) as $clave => $valor) {
        $limpio = is_string($valor) ? validar_ajuste((string) $clave, $valor) : null;
        if ($limpio !== null) {
            $publicos[$clave] = $limpio;
        }
    }
    return $publicos;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/portal', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        // Solo lo destinado a la web pública.
        'callback' => fn () => respuesta_publica([
            'ajustes' => (object) ajustes_publicos(),
            'videos' => array_values((array) get_option('aa_astro_videos', [])),
            'anuncios' => (object) anuncios_publicos(wp_date('Y-m-d')),
        ]),
    ]);
});

/* ---------- Escritorio ---------- */

add_action('admin_menu', function () {
    add_menu_page('Actualidad Almanzora', 'Almanzora', 'edit_others_posts', 'almanzora-astro',
        __NAMESPACE__ . '\\pantalla_portada', 'dashicons-welcome-widgets-menus', 26);
    add_submenu_page('almanzora-astro', 'Portada', 'Portada', 'edit_others_posts', 'almanzora-astro',
        __NAMESPACE__ . '\\pantalla_portada');
    add_submenu_page('almanzora-astro', 'Ajustes del portal', 'Ajustes', 'manage_options', 'almanzora-ajustes',
        __NAMESPACE__ . '\\pantalla_ajustes');
});

/** Guarda los avisos de un guardado para enseñarlos en la pantalla de vuelta. */
function volver_con_avisos(string $pagina, array $errores): void
{
    set_transient('almanzora_avisos_' . get_current_user_id(), $errores, 120);
    wp_safe_redirect(admin_url('admin.php?page=' . $pagina . '&guardado=1'));
    exit;
}

function avisos(): void
{
    if (!isset($_GET['guardado'])) {
        return;
    }
    $clave = 'almanzora_avisos_' . get_current_user_id();
    $errores = (array) get_transient($clave);
    delete_transient($clave);
    $errores = array_filter($errores);
    if (!$errores) {
        echo '<div class="notice notice-success is-dismissible"><p>Cambios guardados.</p></div>';
        return;
    }
    echo '<div class="notice notice-error"><p>Se guardó lo demás, pero esto no:</p><ul>';
    foreach ($errores as $error) {
        echo '<li>' . esc_html($error) . '</li>';
    }
    echo '</ul></div>';
}

add_action('admin_post_almanzora_portada', function () {
    if (!current_user_can('edit_others_posts')) {
        wp_die('No tienes permiso para modificar la portada.', '', ['response' => 403]);
    }
    check_admin_referer('almanzora_portada');
    $datos = wp_unslash($_POST);
    $resultado = guardar_ajustes([
        'portadaEstilo' => $datos['portadaEstilo'] ?? '',
        'portadaContrasteColor' => $datos['portadaContrasteColor'] ?? '',
    ]);
    guardar_videos((array) ($datos['videos'] ?? []));
    volver_con_avisos('almanzora-astro', $resultado['errores']);
});

add_action('admin_post_almanzora_ajustes', function () {
    if (!current_user_can('manage_options')) {
        wp_die('No tienes permiso para modificar los ajustes.', '', ['response' => 403]);
    }
    check_admin_referer('almanzora_ajustes');
    $datos = (array) (wp_unslash($_POST)['ajustes'] ?? []);
    $entrada = [];
    foreach (GRUPOS_AJUSTES as $claves) {
        foreach ($claves as $clave) {
            $entrada[$clave] = $datos[$clave] ?? '';
        }
    }
    $errores = guardar_ajustes($entrada)['errores'];
    // A quién avisa el formulario de contacto. Es privado: no sale en /portal ni en la web.
    $aviso = trim((string) (wp_unslash($_POST)['aviso_contacto'] ?? ''));
    if ($aviso === '') {
        delete_option('almanzora_aviso_contacto');
    } elseif (is_email($aviso)) {
        update_option('almanzora_aviso_contacto', $aviso, false);
    } else {
        $errores[] = 'El correo para avisar de los mensajes no es válido.';
    }
    volver_con_avisos('almanzora-ajustes', $errores);
});

function pantalla_portada(): void
{
    $ajustes = (array) get_option('aa_astro_ajustes', []);
    $videos = (array) get_option('aa_astro_videos', []);
    ?>
    <div class="wrap">
        <h1>Portada</h1>
        <?php avisos(); ?>
        <p>Para elegir la noticia principal, fija una entrada publicada desde el menú Entradas. Si hay varias, se usa la más reciente. Desfíjalas todas para volver a la apertura automática.</p>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="almanzora_portada">
            <?php wp_nonce_field('almanzora_portada'); ?>
            <h2>Apertura</h2>
            <p>
                <label>Diseño
                    <select name="portadaEstilo">
                    <?php foreach (ESTILOS as $id => $nombre) : ?>
                        <option value="<?php echo esc_attr($id); ?>" <?php selected($ajustes['portadaEstilo'] ?? 'clasico', $id); ?>><?php echo esc_html($nombre); ?></option>
                    <?php endforeach; ?>
                    </select>
                </label>
                <label>Color del diseño Contraste <input type="color" name="portadaContrasteColor" value="<?php echo esc_attr($ajustes['portadaContrasteColor'] ?? '#09090b'); ?>"></label>
            </p>
            <h2>En vídeo</h2>
            <p>Pega enlaces de YouTube en el orden de portada. Borra el enlace para retirar un vídeo.</p>
            <?php for ($i = 0; $i < min(40, max(6, count($videos) + 2)); $i++) : ?>
                <p>
                    <label>Título <input class="regular-text" name="videos[<?php echo $i; ?>][titulo]" value="<?php echo esc_attr($videos[$i]['titulo'] ?? ''); ?>"></label>
                    <label>Enlace <input class="regular-text" type="url" name="videos[<?php echo $i; ?>][url]" value="<?php echo esc_attr($videos[$i]['url'] ?? ''); ?>"></label>
                </p>
            <?php endfor; ?>
            <?php submit_button('Guardar cambios'); ?>
        </form>
    </div>
    <?php
}

/*
 * Los catorce municipios del mapa del tiempo, con su código INE. Son los únicos
 * de los que la web tiene predicción: es la misma lista que
 * src/data/municipiosTiempo.ts, y una prueba de cms comprueba que coinciden.
 */
const MUNICIPIOS_TIEMPO = [
    '04016' => 'Antas',
    '04022' => 'Bédar',
    '04032' => 'Carboneras',
    '04035' => 'Cuevas del Almanzora',
    '04049' => 'Garrucha',
    '04053' => 'Huércal-Overa',
    '04048' => 'Los Gallardos',
    '04059' => 'Lubrín',
    '04064' => 'Mojácar',
    '04075' => 'Pulpí',
    '04086' => 'Sorbas',
    '04089' => 'Taberno',
    '04093' => 'Turre',
    '04100' => 'Vera',
];

function campo_ajuste(string $clave, string $valor): void
{
    $nombre = 'ajustes[' . $clave . ']';
    if (isset(LIMITES_LOGO[$clave])) {
        [$minimo, $maximo] = LIMITES_LOGO[$clave];
        printf('<input type="number" min="%d" max="%d" step="1" name="%s" value="%s"> px', $minimo, $maximo, esc_attr($nombre), esc_attr($valor));
        return;
    }
    if ($clave === 'descripcionDiario') {
        printf('<textarea class="large-text" rows="3" name="%s">%s</textarea>', esc_attr($nombre), esc_textarea($valor));
        return;
    }
    if ($clave === 'aemetMunicipio') {
        printf('<select name="%s">', esc_attr($nombre));
        foreach (MUNICIPIOS_TIEMPO as $codigo => $municipio) {
            printf('<option value="%s"%s>%s</option>', esc_attr($codigo), selected($valor, $codigo, false), esc_html($municipio));
        }
        echo '</select>';
        return;
    }
    $tipo = ['contactoEmail' => 'email', 'contactoTelefono' => 'tel', 'legalRevision' => 'date'][$clave] ?? 'text';
    printf('<input class="regular-text" type="%s" name="%s" value="%s">', $tipo, esc_attr($nombre), esc_attr($valor));
}

function pantalla_ajustes(): void
{
    $ajustes = (array) get_option('aa_astro_ajustes', []);
    ?>
    <div class="wrap">
        <h1>Ajustes del portal</h1>
        <?php avisos(); ?>
        <p>Un campo vacío vuelve al valor de fábrica de la web. El correo vacío vuelve al de redacción y el teléfono vacío no se enseña.</p>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="almanzora_ajustes">
            <?php wp_nonce_field('almanzora_ajustes'); ?>
            <?php foreach (GRUPOS_AJUSTES as $grupo => $claves) : ?>
                <h2><?php echo esc_html($grupo); ?></h2>
                <table class="form-table" role="presentation">
                <?php foreach ($claves as $clave) : ?>
                    <tr>
                        <th scope="row"><?php echo esc_html(CLAVES_AJUSTES[$clave]); ?></th>
                        <td>
                            <?php campo_ajuste($clave, (string) ($ajustes[$clave] ?? '')); ?>
                            <?php if ($clave === 'aemetMunicipio') : ?>
                                <p class="description">El tiempo de la cabecera de la web. Sólo están los catorce municipios del mapa del tiempo, que son de los que hay predicción.</p>
                            <?php endif; ?>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </table>
            <?php endforeach; ?>
            <h2>Mensajes del formulario</h2>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row"><label for="almanzora-aviso-contacto">Avisar de los mensajes a</label></th>
                    <td>
                        <input type="email" id="almanzora-aviso-contacto" name="aviso_contacto" class="regular-text"
                            value="<?php echo esc_attr((string) get_option('almanzora_aviso_contacto', '')); ?>"
                            placeholder="<?php echo esc_attr(AVISO_CONTACTO_DE_FABRICA); ?>">
                        <p class="description">Vacío: <?php echo esc_html(AVISO_CONTACTO_DE_FABRICA); ?>. Esta dirección no sale en la web. Los mensajes se ven en Almanzora → Mensajes.</p>
                    </td>
                </tr>
            </table>
            <?php submit_button('Guardar ajustes'); ?>
        </form>
    </div>
    <?php
}

/* ---------- Exportar e importar ---------- */

/** Todo el portal tal como está guardado: ajustes, vídeos y campañas sin evaluar. */
function exportar_portal(): array
{
    return [
        'ajustes' => (array) get_option('aa_astro_ajustes', []),
        'videos' => array_values((array) get_option('aa_astro_videos', [])),
        'anuncios' => (array) get_option('aa_astro_anuncios', []),
    ];
}

/**
 * Guarda un portal exportado (o traído de Postgres). Los ajustes se mezclan
 * con los que haya; los vídeos y las campañas sustituyen a los anteriores.
 *
 * @return array{ajustes: int, videos: int, campanas: int, errores: string[]}
 */
function importar_portal(array $datos): array
{
    $resumen = ['ajustes' => 0, 'videos' => 0, 'campanas' => 0, 'errores' => []];
    if (is_array($datos['ajustes'] ?? null)) {
        $resultado = guardar_ajustes($datos['ajustes']);
        $resumen['errores'] = $resultado['errores'];
        foreach ($datos['ajustes'] as $clave => $valor) {
            $resumen['ajustes'] += isset(CLAVES_AJUSTES[$clave]) && is_scalar($valor)
                && trim((string) $valor) !== '' && validar_ajuste((string) $clave, (string) $valor) !== null ? 1 : 0;
        }
    }
    if (is_array($datos['videos'] ?? null)) {
        $resumen['videos'] = count(guardar_videos($datos['videos']));
    }
    if (is_array($datos['anuncios'] ?? null)) {
        $resumen['errores'] = array_merge($resumen['errores'], guardar_anuncios($datos['anuncios'], true));
        $resumen['campanas'] = count((array) get_option('aa_astro_anuncios', []));
    }
    return $resumen;
}
