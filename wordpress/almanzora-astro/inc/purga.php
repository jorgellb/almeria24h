<?php
/**
 * Una noticia retirada desaparece de la web al momento (auditoría del 18-dic, hallazgo 28).
 *
 * Cloudflare guarda las páginas de la web (s-maxage de 60 s y hasta 10 min más «caducadas
 * mientras se renuevan»), así que una noticia que se despublica por un motivo legal podía
 * seguir viéndose unos minutos. Cuando algo publicado deja de estarlo (borrador, privado,
 * pendiente, papelera…), el gestor pide a Cloudflare que olvide todo lo guardado de la web
 * (purga por nombre de host: la noticia, la portada, las secciones y los mapas del sitio).
 * También si se le pone contraseña o se borra del todo sin pasar por la papelera.
 * Lo pide dos veces: al terminar la petición y a los 45 s o algo más (el cron del gestor pasa
 * cada 5 minutos), cuando ya ha caducado la copia de 30 s que la web guarda en memoria; si no,
 * Cloudflare podría volver a guardar la versión vieja. Una acción en bloque (20 noticias a la
 * papelera) pide una sola purga al terminar y deja una sola segunda vuelta: antes eran 20
 * llamadas seguidas a Cloudflare con el editor esperando (revisión del 20-dic).
 *
 * Necesita en el entorno del gestor (Coolify, servicio de cms):
 *   - ALMANZORA_PURGA_TOKEN: un token de Cloudflare con solo «Zona · Purgar caché» de esta
 *     zona (mejor limitado a las direcciones del servidor);
 *   - ALMANZORA_PURGA_ZONA: el identificador de la zona.
 * Sin ellos no hace nada, y lo apunta en el registro.
 */

namespace Almanzora\Astro;

const PURGA_SEGUNDA_VUELTA = 45;
/** Siempre la misma, para que haya una sola segunda vuelta pendiente. */
const PURGA_SEGUNDA_VUELTA_CLAVE = 'retiradas';
const PURGA_TIPOS = ['post', 'page', 'podcast'];

add_action('transition_post_status', function (string $nuevo, string $antes, \WP_Post $post): void {
    if (hay_que_purgar($nuevo, $antes, $post->post_type) && apuntar_retirada($post->ID)) {
        add_action('shutdown', __NAMESPACE__ . '\\purgar_retiradas');
    }
}, 10, 3);

/*
  Dos maneras más de dejar de ser pública que no cambian de estado: ponerle contraseña y
  borrarla del todo sin pasar por la papelera (wp-cli o un plugin). Sin esto seguían en la
  caché de Cloudflare hasta que caducaban (26-dic).
*/
add_action('post_updated', function (int $id, \WP_Post $ahora, \WP_Post $antes): void {
    if (se_cierra_con_clave($antes->post_status, $antes->post_password, $ahora->post_status, $ahora->post_password, $ahora->post_type)
        && apuntar_retirada($id)) {
        add_action('shutdown', __NAMESPACE__ . '\\purgar_retiradas');
    }
}, 10, 3);

add_action('before_delete_post', function (int $id, \WP_Post $post): void {
    if (hay_que_purgar('', $post->post_status, $post->post_type) && apuntar_retirada($id)) {
        add_action('shutdown', __NAMESPACE__ . '\\purgar_retiradas');
    }
}, 10, 2);

/** Una publicada sin contraseña que pasa a tenerla. */
function se_cierra_con_clave(string $estado_antes, string $clave_antes, string $estado, string $clave, string $tipo): bool
{
    return $estado_antes === 'publish' && $estado === 'publish' && $clave_antes === '' && $clave !== '' && in_array($tipo, PURGA_TIPOS, true);
}

/** @return array<int, true> las retiradas de esta petición, por id */
function &retiradas_de_la_peticion(): array
{
    static $ids = [];
    return $ids;
}

/** Apunta una retirada; true solo con la primera de la petición (la que deja la purga pedida). */
function apuntar_retirada(int $id): bool
{
    $ids = &retiradas_de_la_peticion();
    $primera = $ids === [];
    $ids[$id] = true;
    return $primera;
}

/** @return list<int> */
function retiradas_apuntadas(): array
{
    return array_keys(retiradas_de_la_peticion());
}

/** @param list<int> $ids */
function motivo_de_retiradas(array $ids): string
{
    if (count($ids) === 1) {
        return 'retirada de ' . $ids[0];
    }
    return sprintf('retiradas de %d (%s%s)', count($ids), implode(', ', array_slice($ids, 0, 5)), count($ids) > 5 ? '…' : '');
}

/** Al terminar la petición: una purga ya y una segunda vuelta, que se aplaza si ya había otra. */
function purgar_retiradas(): void
{
    $ids = retiradas_apuntadas();
    if ($ids === []) {
        return;
    }
    $motivo = motivo_de_retiradas($ids);
    pedir_purga($motivo);
    wp_clear_scheduled_hook('almanzora_purga_cloudflare', [PURGA_SEGUNDA_VUELTA_CLAVE]);
    wp_schedule_single_event(time() + PURGA_SEGUNDA_VUELTA, 'almanzora_purga_cloudflare', [PURGA_SEGUNDA_VUELTA_CLAVE]);
}

add_action('almanzora_purga_cloudflare', function ($motivo): void {
    if (pedir_purga((string) $motivo . ' (segunda vuelta)')) {
        return;
    }
    // Han fallado las dos: quien ha retirado la noticia cree que ya no se ve.
    wp_mail(
        (string) get_option('admin_email'),
        'Cloudflare no ha borrado una noticia retirada',
        "El gestor ha pedido a Cloudflare que olvide las páginas guardadas de la web y no lo ha conseguido.\n\n"
        . "Lo que se haya retirado hoy puede seguir viéndose unos diez minutos. Si corre prisa, se puede hacer a mano "
        . "en Cloudflare: Caché → Configuración → Purgar todo.\n\nSi se repite, habrá que revisar el permiso "
        . "(ALMANZORA_PURGA_TOKEN) en Coolify."
    );
});

const PURGA_FALLO = 'almanzora_purga_fallo';

/** Apunta si la última purga falló; con una buena se olvida. */
function apuntar_purga(bool $ok): void
{
    if ($ok) {
        delete_option(PURGA_FALLO);
    } else {
        update_option(PURGA_FALLO, time(), false);
    }
}

/** El aviso del escritorio se quita solo: con la siguiente purga buena o a la semana. */
function purga_fallida_reciente(int $cuando, int $ahora): bool
{
    return $cuando > 0 && $ahora - $cuando < 7 * 86400;
}

add_action('admin_notices', function (): void {
    $cuando = (int) get_option(PURGA_FALLO, 0);
    if (!current_user_can('edit_others_posts') || !purga_fallida_reciente($cuando, time())) {
        return;
    }
    echo '<div class="notice notice-warning"><p>' . esc_html(sprintf(
        'El %s no se pudo avisar a Cloudflare de que se había retirado una noticia: ha podido seguir viéndose unos diez minutos.',
        wp_date('j \d\e F \a \l\a\s H:i', $cuando)
    )) . '</p></div>';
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
        apuntar_purga(false);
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
    apuntar_purga($ok);
    return $ok;
}
