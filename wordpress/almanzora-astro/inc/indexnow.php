<?php
/**
 * Aviso a los buscadores por IndexNow (Bing, Yandex, Seznam, Naver…) cuando se publica,
 * se corrige o se retira una pieza (21-dic).
 *
 * Google no usa IndexNow; Bing sí, y de Bing beben también otros buscadores y asistentes.
 * Rank Math tiene el suyo, pero mandaba las direcciones del gestor (cms.) y se apagó el
 * 16-dic: aquí se mandan las de la web (www.), que son las que se indexan.
 *
 * Qué se avisa (indexnow_rutas):
 *   - una noticia, página o informativo que pasa a publicado;
 *   - uno publicado que se corrige (titular, texto, entradilla o dirección), no si solo
 *     cambia el orden o un dato interno: los buscadores castigan los avisos sin cambios;
 *   - uno publicado que se retira (borrador, privado, papelera), con su dirección de antes,
 *     para que el buscador lo vea desaparecer.
 *
 * Cómo: lo de cada petición se junta y se deja una tarea del cron del gestor (pasa cada
 * 5 minutos), así que guardar en el editor no espera a IndexNow. WordPress no programa dos
 * veces la misma tarea con los mismos datos en diez minutos: el doble guardado del editor
 * (bloques y cajas de ACF) deja un solo aviso.
 *
 * La clave de IndexNow es pública por diseño: la web la sirve en /<clave>.txt (public/ del
 * repositorio) para demostrar que el aviso viene del dueño del sitio. No da acceso a nada.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const INDEXNOW_CLAVE = 'e38d34abe25146f92452158cff9ba70a';
const INDEXNOW_API = 'https://api.indexnow.org/indexnow';
/** Lo que la web enseña con dirección propia. */
const INDEXNOW_TIPOS = ['post', 'page', 'podcast'];

/**
 * Las rutas que hay que avisar por un cambio de una pieza; [] si no hay que avisar.
 *
 * @param array{estado: string, ruta: ?string, huella: string}|null $antes  null si la pieza es nueva
 * @param array{estado: string, ruta: ?string, huella: string}      $despues
 * @return list<string>
 */
function indexnow_rutas(string $tipo, ?array $antes, array $despues): array
{
    if (!in_array($tipo, INDEXNOW_TIPOS, true)) {
        return [];
    }
    $estabaPublicada = ($antes['estado'] ?? '') === 'publish';
    $estaPublicada = $despues['estado'] === 'publish';
    $rutas = [];
    if ($estaPublicada && !$estabaPublicada) {
        $rutas[] = $despues['ruta'];
    } elseif ($estabaPublicada && !$estaPublicada) {
        $rutas[] = $antes['ruta'];
    } elseif ($estabaPublicada && $estaPublicada) {
        if ($antes['ruta'] !== $despues['ruta']) {
            $rutas = [$despues['ruta'], $antes['ruta']];
        } elseif ($antes['huella'] !== $despues['huella']) {
            $rutas[] = $despues['ruta'];
        }
    }
    return array_values(array_unique(array_filter($rutas, __NAMESPACE__ . '\\indexnow_es_ruta')));
}

/** Una ruta limpia de la web: empieza por una sola barra y sin «?» (un borrador da «/?p=123»). */
function indexnow_es_ruta(?string $ruta): bool
{
    return is_string($ruta) && preg_match('~^/(?!/)[^?#\s]*$~', $ruta) === 1;
}

/**
 * La ruta de la web para el enlace del gestor: la misma (el tema manda cada dirección del
 * gestor a la misma en la web), salvo los informativos, cuyo canónico va sin barra final.
 */
function indexnow_ruta_publica(string $tipo, string $enlace): ?string
{
    $ruta = (string) wp_parse_url($enlace, PHP_URL_PATH);
    if ($ruta === '' || $ruta === '/' || wp_parse_url($enlace, PHP_URL_QUERY) !== null) {
        return null;
    }
    if ($tipo === 'podcast') {
        $ruta = rtrim($ruta, '/');
    }
    return indexnow_es_ruta($ruta) ? $ruta : null;
}

/** Lo que se manda a IndexNow, o null si falta algo. */
function indexnow_cuerpo(string $frente, array $rutas): ?array
{
    $host = strtolower((string) wp_parse_url($frente, PHP_URL_HOST));
    if (!str_starts_with($frente, 'https://') || !preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host)) {
        return null;
    }
    $rutas = array_values(array_unique(array_filter($rutas, __NAMESPACE__ . '\\indexnow_es_ruta')));
    if ($rutas === []) {
        return null;
    }
    $base = "https://{$host}";
    return [
        'host' => $host,
        'key' => INDEXNOW_CLAVE,
        'keyLocation' => $base . '/' . INDEXNOW_CLAVE . '.txt',
        'urlList' => array_map(fn ($ruta) => $base . $ruta, $rutas),
    ];
}

/** 200: recibido; 202: recibido y la clave, por comprobar. Lo demás es un fallo. */
function indexnow_respuesta_buena(int $codigo): bool
{
    return $codigo === 200 || $codigo === 202;
}

/* ------------------------------------------------------------------ */
/* WordPress                                                            */
/* ------------------------------------------------------------------ */

/** Estado, ruta de la web y huella del contenido de una pieza, como está en ese momento. */
function indexnow_foto(\WP_Post $post): array
{
    // Con el estado de publicada, para que get_permalink dé la dirección bonita también de
    // un borrador o de la papelera (de la pieza de antes, que aún tiene su nombre).
    $publicada = clone $post;
    $publicada->post_status = 'publish';
    $enlace = (string) get_permalink($publicada);
    return [
        'estado' => $post->post_status,
        'ruta' => indexnow_ruta_publica($post->post_type, $enlace),
        'huella' => md5($post->post_title . "\0" . $post->post_content . "\0" . $post->post_excerpt),
    ];
}

/** @return array<string, true> las rutas de esta petición */
function &indexnow_pendientes(): array
{
    static $rutas = [];
    return $rutas;
}

/** @param list<string> $rutas */
function indexnow_apuntar(array $rutas): void
{
    if ($rutas === []) {
        return;
    }
    $pendientes = &indexnow_pendientes();
    if ($pendientes === []) {
        add_action('shutdown', __NAMESPACE__ . '\\indexnow_programar');
    }
    foreach ($rutas as $ruta) {
        $pendientes[$ruta] = true;
    }
}

/** Al terminar la petición: una tarea del cron con todas las rutas juntas. */
function indexnow_programar(): void
{
    $rutas = array_keys(indexnow_pendientes());
    sort($rutas);
    if ($rutas !== []) {
        wp_schedule_single_event(time(), 'almanzora_indexnow', [$rutas]);
    }
}

// Lo que pasa a publicado sin haberlo estado: nuevas, borradores y programadas que salen.
add_action('transition_post_status', function (string $nuevo, string $antes, \WP_Post $post): void {
    if ($nuevo === 'publish' && $antes !== 'publish' && in_array($post->post_type, INDEXNOW_TIPOS, true)) {
        indexnow_apuntar(indexnow_rutas($post->post_type, ['estado' => $antes, 'ruta' => null, 'huella' => ''], indexnow_foto($post)));
    }
}, 10, 3);

// Lo que estaba publicado y se corrige o se retira: aquí se tiene la pieza de antes.
add_action('post_updated', function (int $id, \WP_Post $despues, \WP_Post $antes): void {
    if ($antes->post_status === 'publish' && in_array($despues->post_type, INDEXNOW_TIPOS, true)) {
        indexnow_apuntar(indexnow_rutas($despues->post_type, indexnow_foto($antes), indexnow_foto($despues)));
    }
}, 10, 3);

add_action('almanzora_indexnow', function ($rutas): void {
    indexnow_enviar(array_values(array_filter((array) $rutas, 'is_string')));
});

/** @param list<string> $rutas */
function indexnow_enviar(array $rutas): bool
{
    $cuerpo = indexnow_cuerpo(frente(), $rutas);
    if ($cuerpo === null) {
        error_log('[almanzora indexnow] sin dirección de la web (ALMANZORA_FRENTE) o sin rutas: no se avisa');
        return false;
    }
    $respuesta = wp_remote_post(INDEXNOW_API, [
        'headers' => ['Content-Type' => 'application/json; charset=utf-8'],
        'body' => wp_json_encode($cuerpo),
        'timeout' => 10,
    ]);
    $codigo = is_wp_error($respuesta) ? 0 : (int) wp_remote_retrieve_response_code($respuesta);
    $ok = indexnow_respuesta_buena($codigo);
    error_log(sprintf('[almanzora indexnow] %d dirección(es), %s: %s', count($cuerpo['urlList']),
        $ok ? "aceptado (HTTP {$codigo})" : 'FALLÓ (' . (is_wp_error($respuesta) ? $respuesta->get_error_message() : "HTTP {$codigo}") . ')',
        implode(' ', array_slice($cuerpo['urlList'], 0, 3)) . (count($cuerpo['urlList']) > 3 ? ' …' : '')));
    return $ok;
}
