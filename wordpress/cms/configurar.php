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

// Seguridad (Solid Security Pro). Bloqueo por intentos y lista de bloqueados encendidos.
// El captcha va apagado en cms: las claves de hCaptcha de producción son del dominio www
// y aquí dejarían fuera a todo el mundo. No hace falta: delante está Cloudflare Access.
// La IP del visitante la resuelve Apache (apache/zz-almanzora-audios.conf) y llega ya buena
// en REMOTE_ADDR, así que Solid no tiene que mirar ninguna cabecera: las puede escribir
// cualquiera.
if (!class_exists('ITSEC_Modules')) {
    almanzora_paso('AVISO: Solid Security no está cargado');
} else {
    foreach (['brute-force', 'ban-users'] as $modulo) {
        if (ITSEC_Modules::is_active($modulo)) {
            almanzora_paso("Solid: $modulo ya encendido");
        } else {
            ITSEC_Modules::activate($modulo);
            almanzora_paso("Solid: $modulo encendido");
        }
    }
    if (ITSEC_Modules::is_active('recaptcha')) {
        ITSEC_Modules::deactivate('recaptcha');
        almanzora_paso('Solid: captcha apagado');
    } else {
        almanzora_paso('Solid: captcha ya apagado');
    }
    // XML-RPC lo cierra del todo el plugin (inc/seguridad.php); aquí se pone igual el
    // interruptor de Solid para que su pantalla no diga que está abierto.
    if (ITSEC_Modules::get_setting('wordpress-tweaks', 'disable_xmlrpc') !== 'disable') {
        ITSEC_Modules::set_setting('wordpress-tweaks', 'disable_xmlrpc', 'disable');
        almanzora_paso('Solid: XML-RPC apagado');
    } else {
        almanzora_paso('Solid: XML-RPC ya apagado');
    }
    $ip = ['proxy' => 'disabled'];
    foreach ($ip as $ajuste => $valor) {
        if (ITSEC_Modules::get_setting('global', $ajuste) !== $valor) {
            ITSEC_Modules::set_setting('global', $ajuste, $valor);
            almanzora_paso("Solid: $ajuste = $valor");
        } else {
            almanzora_paso("Solid: $ajuste ya es $valor");
        }
    }
}

// El candado de Access se comprueba también en WordPress (inc/acceso.php). Los datos son
// de cada instalación: `wp option update almanzora_acceso '{"equipo":"…","aud":"…"}' --format=json`.
$acceso = (array) get_option('almanzora_acceso', []);
almanzora_paso(empty($acceso['equipo']) || empty($acceso['aud'])
    ? 'AVISO: falta la opción almanzora_acceso; WordPress no comprueba el pase de Cloudflare Access'
    : 'Cloudflare Access: pase comprobado');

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
// quedan en uploads, sin borrar.
$retirados = [
    'elementor/elementor.php', 'pro-elements/pro-elements.php', 'anywhere-elementor/anywhere-elementor.php',
    'actualidad-post-grid-ultra/actualidad-post-grid-ultra.php', 'independent-analytics-pro/iawp.php',
    'code-snippets-pro/code-snippets.php', 'code-snippets/code-snippets.php',
    'cookie-law-info/cookie-law-info.php', 'wp-rocket/wp-rocket.php', 'gp-premium/gp-premium.php',
    'imagify/imagify.php',
];
foreach ($retirados as $retirado) {
    if (!file_exists(WP_PLUGIN_DIR . '/' . $retirado)) {
        almanzora_paso("$retirado ya no está");
    } elseif (is_plugin_active($retirado)) {
        deactivate_plugins($retirado);
        almanzora_paso(is_plugin_active($retirado) ? "ERROR: $retirado sigue activo" : "$retirado desactivado");
    } else {
        almanzora_paso("$retirado ya desactivado");
    }
}
