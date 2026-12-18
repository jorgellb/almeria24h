<?php
/**
 * Configuración del gestor como código. La ejecuta desplegar.sh con wp-cli
 * (`wp eval-file`), y se vuelve a ejecutar después de cada importación de la
 * base: el día del cambio el volcado nuevo pisa todo lo hecho a mano.
 *
 * Es idempotente: solo cambia lo que no está ya como debe, y dice qué ha hecho.
 */

defined('ABSPATH') || exit;

function almanzora_paso(string $texto): void
{
    echo $texto, PHP_EOL;
}

$plugin = 'almanzora-astro/almanzora-astro.php';
if (!is_plugin_active($plugin)) {
    $error = activate_plugin($plugin);
    almanzora_paso(is_wp_error($error) ? 'ERROR al activar el plugin: ' . $error->get_error_message() : 'plugin activado');
} else {
    almanzora_paso('plugin ya activo');
}

if (get_stylesheet() !== 'almanzora-sin-cabeza') {
    switch_theme('almanzora-sin-cabeza');
    almanzora_paso('tema sin cabeza activado');
} else {
    almanzora_paso('tema ya activo');
}

$menu = wp_get_nav_menu_object('Principal');
$ubicaciones = get_nav_menu_locations();
if (!$menu) {
    almanzora_paso('AVISO: no existe el menú «Principal»');
} elseif (($ubicaciones['principal'] ?? 0) !== $menu->term_id) {
    $ubicaciones['principal'] = $menu->term_id;
    set_theme_mod('nav_menu_locations', $ubicaciones);
    almanzora_paso('menú «Principal» asignado a la ubicación principal');
} else {
    almanzora_paso('menú ya asignado');
}

// El snippet «Css php Mancomunidad» mete HTML en el título que devuelve la API.
// Astro pone la etiqueta de Mancomunidad a partir de la categoría.
global $wpdb;
$tabla = $wpdb->prefix . 'snippets';
$snippet = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $tabla))
    ? $wpdb->get_row($wpdb->prepare("SELECT id, active FROM $tabla WHERE id = %d AND name = %s", 11, 'Css php Mancomunidad'))
    : null;
if (!$snippet) {
    almanzora_paso('AVISO: no está el snippet 11 «Css php Mancomunidad»');
} elseif ((int) $snippet->active) {
    if (function_exists('Code_Snippets\\deactivate_snippet')) {
        \Code_Snippets\deactivate_snippet(11);
    } else {
        $wpdb->update($tabla, ['active' => 0], ['id' => 11]);
    }
    almanzora_paso('snippet 11 (Mancomunidad) desactivado');
} else {
    almanzora_paso('snippet 11 ya desactivado');
}

// El mapa de autores de Rank Math lista la dirección de cada autor, que lleva su
// nombre de usuario. La web pública (Astro) tiene sus propios mapas del sitio.
$mapas = get_option('rank-math-options-sitemap');
if (!is_array($mapas)) {
    almanzora_paso('AVISO: Rank Math no tiene ajustes de mapas del sitio');
} elseif (($mapas['authors_sitemap'] ?? 'on') !== 'off') {
    $mapas['authors_sitemap'] = 'off';
    update_option('rank-math-options-sitemap', $mapas);
    almanzora_paso('mapa de autores de Rank Math apagado');
} else {
    almanzora_paso('mapa de autores ya apagado');
}
// Rank Math guarda cada mapa ya generado: se borra el de autores para que no se siga sirviendo.
if (class_exists('RankMath\Sitemap\Cache')) {
    \RankMath\Sitemap\Cache::invalidate_storage('author');
}

// El aviso instantáneo a buscadores (IndexNow) de Rank Math, apagado. Avisaba con la
// dirección de cms, que no es la que ven los lectores: cada noticia guardada mandaba a
// Bing y compañía una URL que redirige a la web. Lo que se indexa es la web pública.
$modulos = get_option('rank_math_modules');
if (!is_array($modulos)) {
    almanzora_paso('AVISO: Rank Math no tiene lista de módulos');
} elseif (in_array('instant-indexing', $modulos, true)) {
    update_option('rank_math_modules', array_values(array_diff($modulos, ['instant-indexing'])));
    almanzora_paso('Rank Math: aviso a buscadores (IndexNow) apagado');
} else {
    almanzora_paso('Rank Math: aviso a buscadores ya apagado');
}

// Las tablas del plugin (estadísticas y caché del asistente). dbDelta solo cambia lo que falte.
\Almanzora\Astro\crear_tablas();
almanzora_paso('tablas del plugin al día');

// Módulo «SEO Inteligente»: sus dos tablas, quién puede revisar (editores y
// administradores) o configurar (administradores) y la revisión diaria de los enlaces
// activos. La capa se enciende sola; para apagarla: `wp option update almanzora_seo_capa 0`.
\Almanzora\Astro\seo_crear_tablas();
\Almanzora\Astro\seo_dar_permisos();
\Almanzora\Astro\seo_programar();
almanzora_paso('SEO: tablas, permisos y revisión diaria al día');

// El candado de Access se comprueba también en WordPress (inc/acceso.php). Los datos son
// de cada instalación: ALMANZORA_ACCESO_EQUIPO y ALMANZORA_ACCESO_AUD en el entorno del
// gestor o, si no están, `wp option update almanzora_acceso '{"equipo":"…","aud":"…"}' --format=json`.
// Sin ninguno el despliegue acaba en error (al final de este fichero), Solid Security no se
// apaga y lo que llega de internet se queda fuera.
$acceso = \Almanzora\Astro\datos_de_acceso();
$con_candado = !empty($acceso['equipo']) && !empty($acceso['aud']);
if ($con_candado) {
    almanzora_paso('Cloudflare Access: pase comprobado');
}

// Plugins que sobran con Astro delante. Se desactivan, no se borran: para volver
// atrás basta con activarlos. Jorge los borró de cms el 16-dic: que falten es lo
// esperado y no es un aviso. Elementor y los suyos pintaban el tema; las páginas
// especiales ya son bloques (`wp almanzora paginas convertir`). La caché, la
// analítica y el aviso de cookies son cosa del frente. Code Snippets se va con
// sus snippets: el podcast del día y las relacionadas los pinta Astro, el estilo
// de ACF lo carga el plugin (escritorio.css) y el CORS de los PDF solo servía al
// visor de Elementor. Imagify (17-dic, Jorge «si»): las copias ligeras para el
// visitante las hace la web (/foto/, en WebP), y WordPress ya reduce solo las
// fotos de más de 2.560 px; sus WebP y copias de seguridad (unos 1,75 GB) se
// quedan en uploads, sin borrar. Solid Security (17-dic, Jorge «sí»): la entrada la
// guarda Cloudflare Access, y lo que escribía en .htaccess está en apache/ y en
// inc/seguridad.php. Rank Math Pro (17-dic, Jorge): el mapa de Google News lo hace la
// web y no tenía redirecciones; Rank Math, el gratuito, se queda.
$retirados = [
    'elementor/elementor.php', 'pro-elements/pro-elements.php', 'anywhere-elementor/anywhere-elementor.php',
    'actualidad-post-grid-ultra/actualidad-post-grid-ultra.php', 'independent-analytics-pro/iawp.php',
    'code-snippets-pro/code-snippets.php', 'code-snippets/code-snippets.php',
    'cookie-law-info/cookie-law-info.php', 'wp-rocket/wp-rocket.php', 'gp-premium/gp-premium.php',
    'imagify/imagify.php', 'ithemes-security-pro/ithemes-security-pro.php',
    'seo-by-rank-math-pro/rank-math-pro.php',
];
foreach ($retirados as $retirado) {
    if (!$con_candado && str_starts_with($retirado, 'ithemes-security-pro/')) {
        continue;
    }
    if (!file_exists(WP_PLUGIN_DIR . '/' . $retirado)) {
        almanzora_paso("$retirado ya no está");
    } elseif (is_plugin_active($retirado)) {
        deactivate_plugins($retirado);
        almanzora_paso(is_plugin_active($retirado) ? "ERROR: $retirado sigue activo" : "$retirado desactivado");
    } else {
        almanzora_paso("$retirado ya desactivado");
    }
}

if (!$con_candado) {
    WP_CLI::error('Faltan los datos de Cloudflare Access (ni ALMANZORA_ACCESO_* ni la opción almanzora_acceso; ¿se ha importado una base?): el gestor no deja entrar a nadie desde internet.');
}
