<?php
/**
 * Lo que la API no debe enseñar a quien no tiene sesión.
 *
 * WordPress lista en público a todos los usuarios (nombres de acceso incluidos),
 * y PublishPress Authors añade a cada noticia el ID y el slug de su autor. Para
 * la web basta con el nombre que se muestra. Con sesión (el escritorio, el
 * editor de bloques) todo sigue igual.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

// Los términos de autor de PublishPress llevan como slug el nombre de usuario.
const RUTAS_CON_SESION = ['/wp/v2/users', '/wp/v2/ppma_author'];

add_filter('rest_endpoints', function (array $rutas): array {
    if (is_user_logged_in()) {
        return $rutas;
    }
    foreach (array_keys($rutas) as $ruta) {
        if (array_filter(RUTAS_CON_SESION, fn ($cerrada) => str_starts_with($ruta, $cerrada))) {
            unset($rutas[$ruta]);
        }
    }
    return $rutas;
});

add_filter('rest_prepare_post', function ($respuesta) {
    if (is_user_logged_in() || !$respuesta instanceof \WP_REST_Response) {
        return $respuesta;
    }
    $datos = $respuesta->get_data();
    if (isset($datos['authors']) && is_array($datos['authors'])) {
        $datos['authors'] = array_map(function ($autor) {
            $nombre = is_array($autor) ? ($autor['display_name'] ?? '') : ($autor->display_name ?? '');
            return ['display_name' => (string) $nombre];
        }, $datos['authors']);
        $respuesta->set_data($datos);
    }
    return $respuesta;
}, 20);

/*
 * Los usuarios de la web de WordPress con su nombre, para que /autor/<usuario> de entonces lleve a
 * la página de su persona en la web (plan SEO T11; revisión del 20-dic: daban 404). Solo para
 * Astro, con su clave: la parte pública de la API sigue sin dar nombres de usuario.
 */
add_action('rest_api_init', function (): void {
    register_rest_route('almanzora/v1', '/autores-antiguos', [
        'methods' => 'GET',
        'permission_callback' => __NAMESPACE__ . '\\clave_de_astro',
        'callback' => function () {
            $terminos = get_terms(['taxonomy' => 'author', 'hide_empty' => false]);
            if (is_wp_error($terminos)) {
                return $terminos;
            }
            $lista = array_map(
                fn (\WP_Term $t) => [(string) $t->slug, html_entity_decode((string) $t->name, ENT_QUOTES | ENT_HTML5, 'UTF-8')],
                $terminos
            );
            $respuesta = new \WP_REST_Response(array_values($lista));
            $respuesta->header('Cache-Control', 'no-store');
            return $respuesta;
        },
    ]);
});

// El oEmbed enlaza al archivo del autor, cuya dirección lleva su nombre de usuario.
add_filter('oembed_response_data', function (array $datos): array {
    unset($datos['author_url']);
    return $datos;
});

/*
 * XML-RPC cerrado del todo.
 *
 * Con la web en Astro nadie publica por XML-RPC: el escritorio y la web van por
 * la API REST. Abierto solo servía para probar contraseñas a cientos por
 * petición (system.multicall) y para usar cms en ataques de rebote (pingback).
 * El servidor tampoco sirve xmlrpc.php (cms/apache); esto quita los métodos por si
 * esa regla falta en una instalación nueva.
 */
add_filter('xmlrpc_enabled', '__return_false');
add_filter('xmlrpc_methods', '__return_empty_array');

// Sin editor de código ni instalación de plugins y temas desde el escritorio: quien
// robe una sesión de administrador no puede meter PHP desde «Apariencia» o «Plugins».
// Las actualizaciones (núcleo, plugins y temas) las hace cada semana la rutina del
// servidor (wordpress/cms/mantenimiento.sh), con wp-cli, que no está sujeto a esto.
defined('DISALLOW_FILE_EDIT') || define('DISALLOW_FILE_EDIT', true);
defined('DISALLOW_FILE_MODS') || define('DISALLOW_FILE_MODS', true);

/*
 * Ni páginas, ni programas, ni SVG en la biblioteca de medios: se servirían desde
 * cms y un enlace a uno bastaría para actuar con la sesión de quien lo abra. Apache
 * los sirve además encerrados (cms/apache), por los que ya hay.
 */
add_filter('upload_mimes', function (array $tipos): array {
    return array_filter($tipos, fn ($tipo, $extensiones) => !preg_match('/(^|\|)(html?|xhtml|shtml|xml|xsl|svgz?|js|mjs)(\||$)/i', $extensiones)
        && !preg_match('#(html|javascript|svg|xml)#i', (string) $tipo), ARRAY_FILTER_USE_BOTH);
}, 99);

/*
 * Tope de intentos de entrada. Desde internet solo llega a la página de acceso quien
 * ha pasado Cloudflare Access; esto es para lo que llega por dentro del servidor.
 * Cinco fallos con el mismo usuario desde la misma dirección cierran la puerta un cuarto de hora.
 */
const FALLOS_DE_ENTRADA = 5;
const ESPERA_TRAS_FALLOS = 15 * MINUTE_IN_SECONDS;

function clave_de_intentos(string $usuario): string
{
    return 'almanzora_intentos_' . md5(strtolower(trim($usuario)) . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
}

add_action('wp_login_failed', function ($usuario): void {
    $clave = clave_de_intentos((string) $usuario);
    set_transient($clave, (int) get_transient($clave) + 1, ESPERA_TRAS_FALLOS);
});

add_filter('authenticate', function ($usuario, $nombre) {
    if (!is_string($nombre) || $nombre === '' || (int) get_transient(clave_de_intentos($nombre)) < FALLOS_DE_ENTRADA) {
        return $usuario;
    }
    return new \WP_Error('almanzora_demasiados_intentos', 'Demasiados intentos fallidos. Espera un cuarto de hora y vuelve a probar.');
}, 99, 2);

add_action('wp_login', function (string $nombre): void {
    delete_transient(clave_de_intentos($nombre));
});
