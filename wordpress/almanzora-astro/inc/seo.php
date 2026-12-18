<?php
/**
 * Módulo «SEO Inteligente» (fase 3 del plan SEO): enlaces internos que aprueba la
 * redacción y que se añaden al servir la noticia por la API. La capa que los pone está
 * en seo-capa.php; el panel, en seo-panel.php; la carga de propuestas, en seo-cli.php.
 *
 * Tablas propias:
 *   - almanzora_seo_anotaciones: cada enlace propuesto, con el párrafo (su huella), las
 *     palabras que se enlazan, adónde lleva, su puntuación y su estado.
 *   - almanzora_seo_historial: cada cambio de estado, con quién, cuándo y por qué. Solo
 *     se añaden filas.
 *
 * Estados: propuesta → aprobada → activa. Solo las activas salen en la web. Al aprobar
 * se comprueba el destino en la web pública (responde 200, sin noindex y es su propia
 * canónica) y que el enlace se puede poner en la noticia tal y como se sirve hoy; si
 * algo falla, se queda en «aprobada» con el motivo. Rechazadas y retiradas no se borran.
 *
 * Servir una noticia nunca cambia nada: el enlace que no encaja en esa respuesta (la
 * redacción cambió el párrafo, o es una vista previa con otro texto) simplemente no se
 * pone. Lo pasan a «suspendida», con el motivo, la revisión que se hace al guardar la
 * noticia, la tarea diaria (almanzora_seo_revisar) y el botón del panel; y la noticia de
 * destino que deja de estar publicada suspende al momento los enlaces que llevan a ella.
 *
 * Volver atrás: retirar una, retirar un lote entero desde el historial, o apagar la
 * capa (opción almanzora_seo_capa = '0'). El texto guardado de la noticia no cambia
 * nunca.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

require_once __DIR__ . '/seo-capa.php';

const SEO_ESTADOS = ['propuesta', 'aprobada', 'activa', 'suspendida', 'rechazada', 'retirada'];
const SEO_OPCION_CAPA = 'almanzora_seo_capa';
const SEO_GRUPO_CACHE = 'almanzora_seo';

function seo_tabla(): string
{
    return tabla('seo_anotaciones');
}

function seo_tabla_historial(): string
{
    return tabla('seo_historial');
}

/** Crea o pone al día las tablas del módulo. Es DDL: nunca dentro de una transacción. */
function seo_crear_tablas(): void
{
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $juego = $wpdb->get_charset_collate();
    dbDelta([
        'CREATE TABLE ' . seo_tabla() . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  noticia bigint(20) unsigned NOT NULL,
  tipo varchar(10) NOT NULL DEFAULT 'enlace',
  parrafo smallint(5) unsigned NOT NULL DEFAULT 0,
  huella char(40) NOT NULL,
  texto_parrafo text NOT NULL,
  ancla varchar(190) NOT NULL,
  ocurrencia tinyint(3) unsigned NOT NULL DEFAULT 1,
  destino varchar(190) NOT NULL,
  destino_id bigint(20) unsigned DEFAULT NULL,
  destino_tipo varchar(20) NOT NULL DEFAULT '',
  destino_titulo varchar(255) NOT NULL DEFAULT '',
  entidad varchar(190) NOT NULL DEFAULT '',
  tipo_entidad varchar(40) NOT NULL DEFAULT '',
  puntuacion decimal(4,3) NOT NULL DEFAULT 0,
  desglose text NOT NULL,
  confianza varchar(10) NOT NULL DEFAULT '',
  motivo text NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'propuesta',
  nota varchar(255) NOT NULL DEFAULT '',
  origen varchar(40) NOT NULL DEFAULT '',
  grupo varchar(40) NOT NULL DEFAULT '',
  lote varchar(40) NOT NULL DEFAULT '',
  version_motor varchar(20) NOT NULL DEFAULT '',
  creado datetime NOT NULL,
  actualizado datetime NOT NULL,
  quien bigint(20) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  UNIQUE KEY noticia_destino (noticia,destino),
  KEY estado_noticia (estado,noticia),
  KEY destino_id (destino_id),
  KEY grupo (grupo),
  KEY lote (lote)
) $juego;",
        'CREATE TABLE ' . seo_tabla_historial() . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  cuando datetime NOT NULL,
  quien bigint(20) unsigned NOT NULL DEFAULT 0,
  anotacion bigint(20) unsigned NOT NULL,
  noticia bigint(20) unsigned NOT NULL,
  accion varchar(20) NOT NULL,
  antes varchar(12) NOT NULL DEFAULT '',
  despues varchar(12) NOT NULL DEFAULT '',
  lote varchar(40) NOT NULL DEFAULT '',
  nota varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY anotacion (anotacion),
  KEY cuando (cuando),
  KEY lote (lote)
) $juego;",
    ]);
}

/**
 * Revisar y aprobar (aa_seo_revisar): editores y administradores, y solo en noticias
 * que puedan editar. Aprobar o retirar lotes enteros y apagar la capa
 * (aa_seo_configurar): solo administradores.
 */
function seo_dar_permisos(): void
{
    $permisos = ['administrator' => ['aa_seo_revisar', 'aa_seo_configurar'], 'editor' => ['aa_seo_revisar']];
    foreach ($permisos as $nombre => $capacidades) {
        $rol = get_role($nombre);
        foreach ($rol ? $capacidades : [] as $capacidad) {
            if (!$rol->has_cap($capacidad)) {
                $rol->add_cap($capacidad);
            }
        }
    }
}

function seo_capa_encendida(): bool
{
    return get_option(SEO_OPCION_CAPA, '1') !== '0';
}

/** Para leer una noticia sin la capa (y ver qué no encaja), mientras dura la lectura. */
function seo_capa_en_pausa(?bool $pausa = null): bool
{
    static $en_pausa = false;
    if ($pausa !== null) {
        $en_pausa = $pausa;
    }
    return $en_pausa;
}

/** La tarea diaria que suspende los enlaces activos que ya no encajan. */
function seo_programar(): void
{
    if (!wp_next_scheduled('almanzora_seo_revisar')) {
        wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', 'almanzora_seo_revisar');
    }
}

function seo_ahora(): string
{
    return gmdate('Y-m-d H:i:s');
}

/** Un nombre para lo que se hace de una vez: fecha, hora y quién. */
function seo_nuevo_lote(): string
{
    return gmdate('Ymd-His') . '-u' . get_current_user_id();
}

function seo_fila(int $id): ?object
{
    global $wpdb;
    return $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . seo_tabla() . ' WHERE id = %d', $id)) ?: null;
}

/** Las noticias con algún enlace activo, como claves. Una consulta por petición. */
function seo_noticias_activas(): array
{
    $ids = wp_cache_get('activas', SEO_GRUPO_CACHE);
    if (is_array($ids)) {
        return $ids;
    }
    global $wpdb;
    $ids = array_fill_keys(array_map('intval', $wpdb->get_col(
        $wpdb->prepare('SELECT DISTINCT noticia FROM ' . seo_tabla() . ' WHERE estado = %s', 'activa')
    ) ?: []), true);
    wp_cache_set('activas', $ids, SEO_GRUPO_CACHE, 300);
    return $ids;
}

function seo_olvidar_activas(): void
{
    wp_cache_delete('activas', SEO_GRUPO_CACHE);
}

/** Lo que necesita la capa de las anotaciones de una noticia en un estado. */
function seo_anotaciones_de(int $noticia, string $estado = 'activa'): array
{
    global $wpdb;
    return $wpdb->get_results($wpdb->prepare(
        'SELECT id, huella, ancla, ocurrencia, destino FROM ' . seo_tabla() . ' WHERE noticia = %d AND estado = %s ORDER BY id',
        $noticia,
        $estado
    ), ARRAY_A) ?: [];
}

function seo_apuntar(object $fila, string $accion, string $antes, string $despues, string $lote = '', string $nota = '', ?int $quien = null): void
{
    global $wpdb;
    $wpdb->insert(seo_tabla_historial(), [
        'cuando' => seo_ahora(),
        'quien' => $quien ?? get_current_user_id(),
        'anotacion' => (int) $fila->id,
        'noticia' => (int) $fila->noticia,
        'accion' => $accion,
        'antes' => $antes,
        'despues' => $despues,
        'lote' => $lote,
        'nota' => wp_html_excerpt($nota, 250, '…'),
    ]);
}

/**
 * Pasa una anotación a otro estado si está en uno de los de $desde, y lo apunta en el
 * historial. Solo «aprobar» cambia el lote de la anotación (es el que se retira junto).
 */
function seo_cambiar(int $id, array $desde, string $hasta, string $accion, string $lote = '', string $nota = '', ?int $quien = null): bool
{
    global $wpdb;
    $fila = seo_fila($id);
    if (!$fila || $fila->estado === $hasta || !in_array($fila->estado, $desde, true)) {
        return false;
    }
    $quien ??= get_current_user_id();
    $datos = ['estado' => $hasta, 'nota' => wp_html_excerpt($nota, 250, '…'), 'actualizado' => seo_ahora(), 'quien' => $quien];
    if ($accion === 'aprobar' && $lote !== '') {
        $datos['lote'] = $lote;
    }
    // Con el estado en la condición: si dos peticiones cambian la misma a la vez, solo una lo apunta.
    if ($wpdb->update(seo_tabla(), $datos, ['id' => $id, 'estado' => $fila->estado]) !== 1) {
        return false;
    }
    seo_apuntar($fila, $accion, $fila->estado, $hasta, $lote, $nota, $quien);
    seo_olvidar_activas();
    return true;
}

/** Deja el motivo de la última comprobación a la vista, sin cambiar de estado. */
function seo_anotar(object $fila, string $nota, string $lote = ''): void
{
    global $wpdb;
    $wpdb->update(seo_tabla(), ['nota' => wp_html_excerpt($nota, 250, '…'), 'actualizado' => seo_ahora()], ['id' => (int) $fila->id]);
    seo_apuntar($fila, 'comprobar', $fila->estado, $fila->estado, $lote, $nota);
}

/**
 * El HTML de la noticia tal y como lo entrega hoy la API a la web, con los enlaces
 * activos ya puestos (o sin ellos, con $con_capa = false). Null si no se puede leer.
 */
function seo_html_servido(int $id, bool $con_capa = true): ?string
{
    $peticion = new \WP_REST_Request('GET', '/wp/v2/posts/' . $id);
    $peticion->set_param('context', 'view');
    $peticion->set_param('_fields', 'content');
    $antes = seo_capa_en_pausa();
    seo_capa_en_pausa(!$con_capa);
    try {
        $respuesta = rest_do_request($peticion);
    } finally {
        seo_capa_en_pausa($antes);
    }
    if ($respuesta->is_error()) {
        return null;
    }
    $datos = $respuesta->get_data();
    $html = $datos['content']['rendered'] ?? null;
    return is_string($html) && empty($datos['content']['protected']) ? $html : null;
}

/**
 * La dirección de la noticia de destino, puesta al día si cambió de slug. Null si ya no
 * está publicada.
 */
function seo_ruta_de_noticia(int $id): ?string
{
    $noticia = $id ? get_post($id) : null;
    if (!$noticia || $noticia->post_type !== 'post' || $noticia->post_status !== 'publish' || $noticia->post_name === '') {
        return null;
    }
    return '/' . $noticia->post_name . '/';
}

/** Por qué no vale hoy el destino de una anotación, o null si vale. Mira la web pública. */
function seo_destino_no_vale(object $fila): ?string
{
    global $wpdb;
    if (!seo_destino_valido($fila->destino)) {
        return 'la dirección de destino no es de la casa';
    }
    if (str_starts_with($fila->destino, '/seccion/')) {
        if (!get_term_by('slug', substr($fila->destino, strlen('/seccion/')), 'category')) {
            return 'la sección de destino ya no existe';
        }
    } else {
        $ruta = seo_ruta_de_noticia((int) $fila->destino_id);
        if ($ruta === null) {
            return 'la noticia de destino no está publicada';
        }
        if ($ruta !== $fila->destino) {
            $wpdb->update(seo_tabla(), ['destino' => $ruta], ['id' => (int) $fila->id]);
            seo_apuntar($fila, 'redirigir', $fila->estado, $fila->estado, '', "el destino cambió de dirección: {$fila->destino} → $ruta");
            $fila->destino = $ruta;
        }
    }
    static $vistos = [];
    return $vistos[$fila->destino] ??= seo_comprobar_en_la_web($fila->destino);
}

/** El destino visto como lo ve Google: sin seguir redirecciones. */
function seo_comprobar_en_la_web(string $destino): ?string
{
    $web = frente();
    if ($web === '') {
        return 'el gestor no sabe la dirección de la web (ALMANZORA_FRENTE)';
    }
    $url = $web . $destino;
    $respuesta = wp_remote_get($url, ['redirection' => 0, 'timeout' => 10, 'limit_response_size' => 600000, 'user-agent' => 'almanzora-seo']);
    if (is_wp_error($respuesta)) {
        return 'no se pudo abrir el destino: ' . $respuesta->get_error_message();
    }
    $codigo = (int) wp_remote_retrieve_response_code($respuesta);
    if ($codigo !== 200) {
        return "el destino responde $codigo";
    }
    $cuerpo = (string) wp_remote_retrieve_body($respuesta);
    if (preg_match('~<meta\b[^>]*\bname=["\']robots["\'][^>]*\bnoindex~i', $cuerpo) || preg_match('~<meta\b[^>]*\bnoindex[^>]*\bname=["\']robots["\']~i', $cuerpo)) {
        return 'el destino tiene noindex';
    }
    if (preg_match_all('~<link\b[^>]*>~i', $cuerpo, $etiquetas)) {
        foreach ($etiquetas[0] as $etiqueta) {
            if (preg_match('~\brel=["\']canonical["\']~i', $etiqueta) && preg_match('~\bhref=["\']([^"\']+)~i', $etiqueta, $m)
                && rtrim(html_entity_decode($m[1]), '/') !== rtrim($url, '/')) {
                return 'el destino dice que su dirección buena es otra';
            }
        }
    }
    return null;
}

/**
 * Aprueba una propuesta y la activa si se puede. Devuelve el estado en que queda, o ''
 * si no estaba para aprobar.
 */
function seo_aprobar(int $id, string $lote): string
{
    if (!seo_cambiar($id, ['propuesta'], 'aprobada', 'aprobar', $lote)) {
        return '';
    }
    return seo_activar($id, $lote);
}

/**
 * Activa una aprobada (o una suspendida que se vuelve a mirar) si el destino vale y el
 * enlace se puede poner hoy en la noticia. Si no, se queda como está, con el motivo.
 */
function seo_activar(int $id, string $lote): string
{
    $fila = seo_fila($id);
    if (!$fila || !in_array($fila->estado, ['aprobada', 'suspendida'], true)) {
        return $fila->estado ?? '';
    }
    $motivo = seo_ruta_de_noticia((int) $fila->noticia) === null ? 'la noticia ya no está publicada' : seo_destino_no_vale($fila);
    if ($motivo === null) {
        $html = seo_html_servido((int) $fila->noticia);
        $prueba = $html === null ? ['error' => 'no se pudo leer la noticia'] : seo_poner($html, (array) $fila);
        $motivo = $prueba['error'] ?? null;
    }
    if ($motivo !== null) {
        seo_anotar($fila, $motivo, $lote);
        return $fila->estado;
    }
    seo_cambiar($id, [$fila->estado], 'activa', 'activar', $lote);
    return 'activa';
}

/** Por qué se rechaza: sirve para ajustar el motor con lo que decide la redacción. */
const SEO_MOTIVOS_RECHAZO = [
    'destino' => 'El destino no tiene que ver',
    'palabras' => 'Esas palabras no deberían ser un enlace',
    'sitio' => 'Mal sitio dentro del texto',
    'sobra' => 'La noticia no lo necesita',
    'otro' => 'Otro motivo',
];

/** Lo que puede hacer la redacción con cada estado: acción => [desde, hasta]. */
const SEO_ACCIONES = [
    'aprobar' => [['propuesta'], 'aprobada'],
    'activar' => [['aprobada', 'suspendida'], 'activa'],
    'rechazar' => [['propuesta', 'aprobada', 'suspendida'], 'rechazada'],
    'retirar' => [['activa'], 'retirada'],
    'reabrir' => [['rechazada', 'retirada'], 'propuesta'],
];

/** Hace una acción del panel sobre una anotación. Devuelve el estado en que queda o ''. */
function seo_hacer(string $accion, int $id, string $lote, string $nota = ''): string
{
    if ($accion === 'aprobar') {
        return seo_aprobar($id, $lote);
    }
    if ($accion === 'activar') {
        return seo_activar($id, $lote);
    }
    if (!isset(SEO_ACCIONES[$accion])) {
        return '';
    }
    [$desde, $hasta] = SEO_ACCIONES[$accion];
    return seo_cambiar($id, $desde, $hasta, $accion, $lote, $nota) ? $hasta : '';
}

/**
 * Pasa a «suspendida» las activas de una noticia que ya no encajan en ella tal y como se
 * sirve hoy. Devuelve cuántas.
 */
function seo_revisar_noticia(int $noticia): int
{
    $activas = seo_anotaciones_de($noticia);
    if (!$activas) {
        return 0;
    }
    $html = seo_ruta_de_noticia($noticia) === null ? null : seo_html_servido($noticia, false);
    $fallidas = $html === null
        ? array_fill_keys(array_column($activas, 'id'), 'la noticia ya no está publicada')
        : seo_aplicar($html, $activas)['fallidas'];
    $n = 0;
    foreach ($fallidas as $id => $motivo) {
        $n += seo_cambiar((int) $id, ['activa'], 'suspendida', 'suspender', '', $motivo, 0) ? 1 : 0;
    }
    return $n;
}

/** Revisa todas las noticias con enlaces activos. Devuelve cuántos se suspendieron. */
function seo_revisar_todas(): int
{
    $n = 0;
    foreach (array_keys(seo_noticias_activas()) as $noticia) {
        $n += seo_revisar_noticia((int) $noticia);
    }
    return $n;
}

/** Suspende las activas que llevan a una noticia que deja de estar donde estaba. */
function seo_suspender_hacia(int $destino_id, string $motivo): void
{
    global $wpdb;
    $ids = $wpdb->get_col($wpdb->prepare(
        'SELECT id FROM ' . seo_tabla() . ' WHERE destino_id = %d AND estado = %s',
        $destino_id,
        'activa'
    )) ?: [];
    foreach ($ids as $id) {
        seo_cambiar((int) $id, ['activa'], 'suspendida', 'suspender', '', $motivo, 0);
    }
}

/* ---------- La capa, al servir la noticia ---------- */

add_filter('rest_prepare_post', function ($respuesta, $post, $peticion) {
    if (!$respuesta instanceof \WP_REST_Response || ($peticion['context'] ?? 'view') !== 'view'
        || seo_capa_en_pausa() || !seo_capa_encendida()) {
        return $respuesta;
    }
    $datos = $respuesta->get_data();
    $html = $datos['content']['rendered'] ?? null;
    if (!is_string($html) || !empty($datos['content']['protected']) || !isset(seo_noticias_activas()[(int) $post->ID])) {
        return $respuesta;
    }
    // Lo que no encaje en esta respuesta no se pone, y aquí no se cambia nada: leer no escribe.
    $resultado = seo_aplicar($html, seo_anotaciones_de((int) $post->ID));
    if ($resultado['puestas']) {
        $datos['content']['rendered'] = $resultado['html'];
        $respuesta->set_data($datos);
    }
    return $respuesta;
}, 20, 3);

// Al guardar una noticia con enlaces activos: si la redacción cambió el párrafo, manda lo suyo.
add_action('wp_after_insert_post', function ($id, $post) {
    if ($post instanceof \WP_Post && $post->post_type === 'post' && isset(seo_noticias_activas()[(int) $id])) {
        seo_revisar_noticia((int) $id);
    }
}, 20, 2);

add_action('almanzora_seo_revisar', __NAMESPACE__ . '\\seo_revisar_todas');

// Una noticia que deja de estar publicada, o que cambia de dirección, deja de recibir enlaces.
add_action('transition_post_status', function ($nuevo, $viejo, $post) {
    if ($post instanceof \WP_Post && $post->post_type === 'post' && $viejo === 'publish' && $nuevo !== 'publish') {
        seo_suspender_hacia((int) $post->ID, 'la noticia de destino dejó de estar publicada');
    }
}, 10, 3);

add_action('post_updated', function ($id, $despues, $antes) {
    if ($despues->post_type === 'post' && $antes->post_status === 'publish' && $despues->post_status === 'publish'
        && $antes->post_name !== $despues->post_name) {
        seo_suspender_hacia((int) $id, 'la noticia de destino cambió de dirección: vuelve a activarla para usar la nueva');
    }
}, 10, 3);
