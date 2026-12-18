<?php
/**
 * Una noticia retirada desaparece de la web al momento (auditoría del 18-dic, hallazgo 28).
 *
 * Cloudflare guarda las páginas de la web (s-maxage de 60 s y hasta 10 min más «caducadas
 * mientras se renuevan»), así que una noticia que se despublica por un motivo legal podía
 * seguir viéndose unos minutos. Cuando algo publicado deja de estarlo (borrador, privado,
 * pendiente, papelera…), el gestor pide a Cloudflare que olvide todo lo guardado de la web
 * (purga por nombre de host: la noticia, la portada, las secciones y los mapas del sitio).
 * Lo pide dos veces: al momento y a los 45 s, cuando ya ha caducado la copia de 30 s que la
 * web guarda en memoria; si no, Cloudflare podría volver a guardar la versión vieja.
 *
 * Necesita en el entorno del gestor (Coolify, servicio de cms):
 *   - ALMANZORA_PURGA_TOKEN: un token de Cloudflare con solo «Zona · Purgar caché» de esta
 *     zona (mejor limitado a las direcciones del servidor);
 *   - ALMANZORA_PURGA_ZONA: el identificador de la zona.
 * Sin ellos no hace nada, y lo apunta en el registro.
 */

namespace Almanzora\Astro;

const PURGA_SEGUNDA_VUELTA = 45;
const PURGA_TIPOS = ['post', 'page', 'podcast'];

add_action('transition_post_status', function (string $nuevo, string $antes, \WP_Post $post): void {
    if (!hay_que_purgar($nuevo, $antes, $post->post_type)) {
        return;
    }
    $motivo = 'retirada de ' . $post->ID;
    pedir_purga($motivo);
    if (!wp_next_scheduled('almanzora_purga_cloudflare', [$motivo])) {
        wp_schedule_single_event(time() + PURGA_SEGUNDA_VUELTA, 'almanzora_purga_cloudflare', [$motivo]);
    }
}, 10, 3);

add_action('almanzora_purga_cloudflare', function ($motivo): void {
    pedir_purga((string) $motivo . ' (segunda vuelta)');
});

/** Solo cuando algo que la web enseña deja de estar publicado. */
function hay_que_purgar(string $nuevo, string $antes, string $tipo): bool
{
    return $antes === 'publish' && $nuevo !== 'publish' && in_array($tipo, PURGA_TIPOS, true);
}

/** El cuerpo de la petición a Cloudflare, o null si falta algo. */
function purga_por_host(string $frente): ?array
{
    $host = strtolower((string) wp_parse_url($frente, PHP_URL_HOST));
    return preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host) ? ['hosts' => [$host]] : null;
}

function pedir_purga(string $motivo): bool
{
    $token = trim((string) getenv('ALMANZORA_PURGA_TOKEN'));
    $zona = trim((string) getenv('ALMANZORA_PURGA_ZONA'));
    $cuerpo = purga_por_host(frente());
    if ($token === '' || !preg_match('/^[0-9a-f]{32}$/', $zona) || $cuerpo === null) {
        error_log("[almanzora purga] {$motivo}: sin token, zona o dirección de la web; Cloudflare no se purga");
        return false;
    }
    $respuesta = wp_remote_post("https://api.cloudflare.com/client/v4/zones/{$zona}/purge_cache", [
        'headers' => ['Authorization' => 'Bearer ' . $token, 'Content-Type' => 'application/json'],
        'body' => wp_json_encode($cuerpo),
        'timeout' => 5,
    ]);
    $codigo = is_wp_error($respuesta) ? 0 : (int) wp_remote_retrieve_response_code($respuesta);
    $ok = $codigo === 200 && (json_decode((string) wp_remote_retrieve_body($respuesta), true)['success'] ?? false) === true;
    error_log(sprintf('[almanzora purga] %s: %s', $motivo,
        $ok ? 'hecha' : 'FALLÓ (' . (is_wp_error($respuesta) ? $respuesta->get_error_message() : "HTTP {$codigo}") . ')'));
    return $ok;
}
