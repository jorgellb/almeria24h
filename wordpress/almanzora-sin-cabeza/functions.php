<?php
/**
 * Tema «sin cabeza» del gestor de Actualidad Almanzora.
 *
 * El gestor ya no pinta la web: la sirve Astro, que lee de la API. Este tema
 * solo registra las ubicaciones de menú y manda a Astro cualquier visita a una
 * página pública, para que no haya dos webs con el mismo contenido.
 *
 * No toca el escritorio, el acceso, la API, los medios ni wp-cron: ninguno de
 * ellos pasa por `template_redirect`. Las descargas del podcast se excluyen a
 * propósito: Seriously Simple Podcasting las cuenta aquí antes de entregar el MP3.
 */

defined('ABSPATH') || exit;

add_action('after_setup_theme', function () {
    register_nav_menus(['principal' => 'Menú principal']);
    // Imagen destacada en todos los tipos, como el tema anterior (GeneratePress). Sin esto solo
    // la tendrían las ediciones, que la piden para sí, y el editor de noticias no enseñaría el panel.
    add_theme_support('post-thumbnails');
});

/** La web pública (Astro), sin barra final. Vacía si no está bien configurada. */
function almanzora_frente(): string
{
    $frente = rtrim((string) getenv('ALMANZORA_FRENTE'), '/');
    return preg_match('~^https://[^/\s]+$~i', $frente) ? $frente : '';
}

/**
 * A dónde mandar una petición pública, o null si se queda en el gestor.
 * Sin frente configurado no se redirige nada: mejor la página mínima que un bucle.
 */
function almanzora_destino_redireccion(string $frente, string $uri): ?string
{
    if ($frente === '' || str_starts_with($uri, '/podcast-download/')) {
        return null;
    }
    return $frente . (str_starts_with($uri, '/') ? $uri : '/' . $uri);
}

add_action('template_redirect', function () {
    $destino = almanzora_destino_redireccion(almanzora_frente(), $_SERVER['REQUEST_URI'] ?? '/');
    if ($destino !== null) {
        // wp_redirect y no wp_safe_redirect: el frente es otro dominio, fijado por el servidor.
        wp_redirect($destino, 301, 'Almanzora');
        exit;
    }
}, 1);

add_action('send_headers', function () {
    if (!is_admin()) {
        header('X-Robots-Tag: noindex');
    }
});
