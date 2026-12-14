<?php
/**
 * Estadísticas propias, sin cookies: el sistema de `src/lib/stats` de Astro
 * pasado a tablas de WordPress.
 *
 * Los lectores nunca hablan con el gestor. Astro junta los sucesos de sus
 * lectores y los manda en lotes a POST /almanzora/v1/estadisticas con la clave
 * compartida. Ni la IP ni el navegador llegan aquí: Astro manda una huella
 * sha256(ip|ua), y el visitante se guarda como sha256(sal del día|huella)
 * recortado. La sesión del navegador tampoco se guarda tal cual: se cifra con
 * la misma sal, así que se corta a medianoche. La sal cambia cada día de
 * Madrid y se borra a los 7 días, así que nadie puede seguir a un lector de un
 * día a otro.
 *
 * El anunciante de cada impresión no lo dice el navegador: sale de la campaña
 * guardada en ese hueco, y un hueco sin campaña no cuenta.
 *
 * Retención: 400 días visitas y sesiones; 800 la publicidad, que se factura.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const VERSION_BD = '3';
const DIAS_VISITAS = 400;
const DIAS_ANUNCIOS = 800;
const DIAS_SALES = 7;
const DIAS_ASISTENTE = 365;
const MAX_SUCESOS = 500;
const MAX_LOTE_BYTES = 262144;

function tabla(string $nombre): string
{
    global $wpdb;
    return $wpdb->prefix . 'almanzora_' . $nombre;
}

/** Crea o pone al día las tablas del plugin. Es DDL: nunca dentro de una transacción. */
function crear_tablas(): void
{
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $juego = $wpdb->get_charset_collate();
    dbDelta([
        'CREATE TABLE ' . tabla('sesiones') . " (
  id varchar(40) NOT NULL,
  visitante char(32) NOT NULL,
  inicio datetime NOT NULL,
  ultima_actividad datetime NOT NULL,
  fecha date NOT NULL,
  paginas int unsigned NOT NULL DEFAULT 0,
  segundos int unsigned NOT NULL DEFAULT 0,
  referente varchar(255) DEFAULT NULL,
  referente_tipo varchar(20) DEFAULT NULL,
  utm_source varchar(80) DEFAULT NULL,
  utm_medium varchar(80) DEFAULT NULL,
  utm_campaign varchar(80) DEFAULT NULL,
  pais varchar(8) DEFAULT NULL,
  region varchar(80) DEFAULT NULL,
  ciudad varchar(80) DEFAULT NULL,
  navegador varchar(40) DEFAULT NULL,
  sistema varchar(40) DEFAULT NULL,
  dispositivo varchar(40) DEFAULT NULL,
  idioma varchar(12) DEFAULT NULL,
  ancho smallint unsigned DEFAULT NULL,
  PRIMARY KEY  (id),
  KEY fecha (fecha)
) $juego;",
        'CREATE TABLE ' . tabla('visitas') . " (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  sesion_id varchar(40) NOT NULL,
  visitante char(32) NOT NULL,
  ruta varchar(300) NOT NULL,
  titulo varchar(300) DEFAULT NULL,
  seccion varchar(60) DEFAULT NULL,
  segundos smallint unsigned NOT NULL DEFAULT 0,
  profundidad tinyint unsigned NOT NULL DEFAULT 0,
  creada_en datetime NOT NULL,
  fecha date NOT NULL,
  PRIMARY KEY  (id),
  KEY fecha (fecha),
  KEY fecha_visitante (fecha,visitante),
  KEY sesion_ruta (sesion_id,ruta(191))
) $juego;",
        'CREATE TABLE ' . tabla('anuncios') . " (
  fecha date NOT NULL,
  hueco varchar(40) NOT NULL,
  anunciante varchar(120) NOT NULL DEFAULT '',
  impresiones int unsigned NOT NULL DEFAULT 0,
  clics int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha,hueco)
) $juego;",
        // La caché del asistente de los lectores (inc/asistente.php).
        'CREATE TABLE ' . tabla('asistente') . " (
  llave varchar(191) NOT NULL,
  texto mediumtext NOT NULL,
  creada datetime NOT NULL,
  PRIMARY KEY  (llave),
  KEY creada (creada)
) $juego;",
    ]);
    update_option('almanzora_bd', VERSION_BD, false);
}

add_action('admin_init', function () {
    if (get_option('almanzora_bd') !== VERSION_BD) {
        crear_tablas();
    }
});

/** El día de Madrid (la zona del sitio) de un instante. */
function fecha_local(int $ts): string
{
    return wp_date('Y-m-d', $ts);
}

/**
 * La sal de un día, creada la primera vez que se pide. Va con INSERT IGNORE y
 * no con add_option, que hace ON DUPLICATE KEY UPDATE: dos lotes a la vez
 * acabarían con dos sales distintas el mismo día.
 */
function sal_del_dia(string $fecha): string
{
    global $wpdb;
    $nombre = 'almanzora_sal_' . $fecha;
    $wpdb->query($wpdb->prepare(
        "INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'off')",
        $nombre, bin2hex(random_bytes(32))
    ));
    return (string) $wpdb->get_var($wpdb->prepare("SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $nombre));
}

/** La sesión del navegador, cifrada con la sal del día: no une un día con otro. */
function id_de_sesion(string $sesion, string $sal): string
{
    return substr(hash('sha256', $sal . '|sesion|' . $sesion), 0, 40);
}

/** Cómo queda guardada una sesión del navegador un día dado. */
function sesion_del_dia(string $sesion, string $fecha): string
{
    return id_de_sesion($sesion, sal_del_dia($fecha));
}

/** Texto sin caracteres de control y recortado, o null si queda vacío. */
function texto_suceso($valor, int $largo): ?string
{
    if (!is_scalar($valor)) {
        return null;
    }
    $limpio = preg_replace('/[\x00-\x1F\x7F]+/u', '', trim((string) $valor));
    return $limpio === null || $limpio === '' ? null : mb_substr($limpio, 0, $largo);
}

/** Entero acotado; lo que no es número cuenta como el mínimo. */
function entero_suceso($valor, int $minimo, int $maximo): int
{
    return is_numeric($valor) ? max($minimo, min($maximo, (int) round((float) $valor))) : $minimo;
}

/**
 * Guarda un lote en orden. Un suceso malformado se descarta sin parar el resto.
 *
 * @return array{guardados: int, descartados: int}
 */
function guardar_lote(array $sucesos, int $ahora): array
{
    $sucesos = array_values($sucesos);
    $fecha = fecha_local($ahora);
    $contexto = [
        'fecha' => $fecha,
        'momento' => gmdate('Y-m-d H:i:s', $ahora),
        'huecos' => huecos(),
        'sal' => sal_del_dia($fecha),
        'campanas' => (array) get_option('aa_astro_anuncios', []),
    ];
    $guardados = 0;
    foreach (array_slice($sucesos, 0, MAX_SUCESOS) as $suceso) {
        $guardados += is_array($suceso) && guardar_suceso($suceso, $contexto) ? 1 : 0;
    }
    return ['guardados' => $guardados, 'descartados' => count($sucesos) - $guardados];
}

function guardar_suceso(array $suceso, array $contexto): bool
{
    switch ($suceso['t'] ?? null) {
        case 'vista':
            return guardar_vista($suceso, $contexto);
        case 'salida':
            return guardar_salida($suceso, $contexto);
        case 'anuncios':
            return guardar_anuncios_vistos($suceso, $contexto);
    }
    return false;
}

function guardar_vista(array $s, array $contexto): bool
{
    global $wpdb;
    $sesion = texto_suceso($s['sesion'] ?? null, 40);
    $ruta = texto_suceso($s['ruta'] ?? null, 300);
    $huella = $s['huella'] ?? null;
    if ($sesion === null || $ruta === null || !is_string($huella) || !preg_match('/^[a-f0-9]{64}$/', $huella)) {
        return false;
    }
    $visitante = substr(hash('sha256', $contexto['sal'] . '|' . $huella), 0, 32);
    $sesion = id_de_sesion($sesion, $contexto['sal']);
    $momento = $contexto['momento'];

    // La procedencia y el dispositivo se quedan los de la primera página de la sesión.
    $sumada = $wpdb->query($wpdb->prepare(
        'UPDATE ' . tabla('sesiones') . ' SET paginas = paginas + 1, ultima_actividad = %s WHERE id = %s', $momento, $sesion
    ));
    if (!$sumada) {
        $insertada = $wpdb->insert(tabla('sesiones'), [
            'id' => $sesion, 'visitante' => $visitante, 'inicio' => $momento, 'ultima_actividad' => $momento,
            'fecha' => $contexto['fecha'], 'paginas' => 1, 'segundos' => 0,
            'referente' => texto_suceso($s['referente'] ?? null, 255),
            'referente_tipo' => texto_suceso($s['referenteTipo'] ?? null, 20),
            'utm_source' => texto_suceso($s['utmSource'] ?? null, 80),
            'utm_medium' => texto_suceso($s['utmMedium'] ?? null, 80),
            'utm_campaign' => texto_suceso($s['utmCampaign'] ?? null, 80),
            'pais' => texto_suceso($s['pais'] ?? null, 8),
            'region' => texto_suceso($s['region'] ?? null, 80),
            'ciudad' => texto_suceso($s['ciudad'] ?? null, 80),
            'navegador' => texto_suceso($s['navegador'] ?? null, 40),
            'sistema' => texto_suceso($s['sistema'] ?? null, 40),
            'dispositivo' => texto_suceso($s['dispositivo'] ?? null, 40),
            'idioma' => texto_suceso($s['idioma'] ?? null, 12),
            'ancho' => is_numeric($s['ancho'] ?? null) ? entero_suceso($s['ancho'], 0, 20000) : null,
        ]);
        if (!$insertada) {
            // Otro lote la creó a la vez: se suma la página a esa.
            $wpdb->query($wpdb->prepare(
                'UPDATE ' . tabla('sesiones') . ' SET paginas = paginas + 1, ultima_actividad = %s WHERE id = %s', $momento, $sesion
            ));
        }
    }
    return (bool) $wpdb->insert(tabla('visitas'), [
        'sesion_id' => $sesion, 'visitante' => $visitante, 'ruta' => $ruta,
        'titulo' => texto_suceso($s['titulo'] ?? null, 300),
        'seccion' => texto_suceso($s['seccion'] ?? null, 60),
        'segundos' => 0, 'profundidad' => 0, 'creada_en' => $momento, 'fecha' => $contexto['fecha'],
    ]);
}

function guardar_salida(array $s, array $contexto): bool
{
    global $wpdb;
    $sesion = texto_suceso($s['sesion'] ?? null, 40);
    $ruta = texto_suceso($s['ruta'] ?? null, 300);
    if ($sesion === null || $ruta === null) {
        return false;
    }
    $sesion = id_de_sesion($sesion, $contexto['sal']);
    $segundos = entero_suceso($s['segundos'] ?? 0, 0, 1800);
    $profundidad = entero_suceso($s['profundidad'] ?? 0, 0, 100);
    $visita = $wpdb->get_var($wpdb->prepare(
        'SELECT id FROM ' . tabla('visitas') . ' WHERE sesion_id = %s AND ruta = %s ORDER BY id DESC LIMIT 1', $sesion, $ruta
    ));
    if (!$visita) {
        return false;
    }
    $wpdb->query($wpdb->prepare(
        'UPDATE ' . tabla('visitas') . ' SET segundos = GREATEST(segundos, %d), profundidad = GREATEST(profundidad, %d) WHERE id = %d',
        $segundos, $profundidad, $visita
    ));
    $wpdb->query($wpdb->prepare(
        'UPDATE ' . tabla('sesiones') . ' SET segundos = segundos + %d, ultima_actividad = %s WHERE id = %s',
        $segundos, $contexto['momento'], $sesion
    ));
    return true;
}

function guardar_anuncios_vistos(array $s, array $contexto): bool
{
    global $wpdb;
    if (!is_array($s['a'] ?? null) || !array_is_list($s['a'])) {
        return false;
    }
    foreach (array_slice($s['a'], 0, 40) as $elemento) {
        $hueco = is_array($elemento) && is_string($elemento['slot'] ?? null) ? $elemento['slot'] : '';
        $campana = $contexto['campanas'][$hueco] ?? null;
        if (!isset($contexto['huecos'][$hueco]) || !is_array($campana)) {
            continue;
        }
        $impresiones = entero_suceso($elemento['impresiones'] ?? 0, 0, 20);
        $clics = entero_suceso($elemento['clics'] ?? 0, 0, 20);
        if ($impresiones === 0 && $clics === 0) {
            continue;
        }
        $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . tabla('anuncios') . ' (fecha, hueco, anunciante, impresiones, clics) VALUES (%s, %s, %s, %d, %d)
             ON DUPLICATE KEY UPDATE impresiones = impresiones + VALUES(impresiones), clics = clics + VALUES(clics),
             anunciante = IF(VALUES(anunciante) = \'\', anunciante, VALUES(anunciante))',
            $contexto['fecha'], $hueco, texto_suceso($campana['anunciante'] ?? '', 120) ?? '', $impresiones, $clics
        ));
    }
    return true;
}

/** Borra lo que pasa de la retención y las sales que ya no hacen falta. */
function limpiar_estadisticas(string $hoy): void
{
    global $wpdb;
    $antes = fn (int $dias) => (new \DateTimeImmutable($hoy))->modify("-$dias days")->format('Y-m-d');
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('visitas') . ' WHERE fecha < %s', $antes(DIAS_VISITAS)));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('sesiones') . ' WHERE fecha < %s', $antes(DIAS_VISITAS)));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('anuncios') . ' WHERE fecha < %s', $antes(DIAS_ANUNCIOS)));
    $wpdb->query($wpdb->prepare(
        "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND option_name < %s",
        $wpdb->esc_like('almanzora_sal_') . '%', 'almanzora_sal_' . $antes(DIAS_SALES)
    ));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('asistente') . ' WHERE creada < %s', $antes(DIAS_ASISTENTE)));
}

/** La clave que comparten el gestor y Astro para que Astro escriba aquí. */
function clave_compartida(): string
{
    return (string) getenv('ALMANZORA_CLAVE');
}

/** Solo Astro, con la clave compartida. Sin clave en el gestor, nadie. */
function clave_de_astro(\WP_REST_Request $peticion)
{
    $clave = clave_compartida();
    $dada = (string) $peticion->get_header('x-almanzora-clave');
    if ($clave === '' || $dada === '' || !hash_equals($clave, $dada)) {
        return new \WP_Error('almanzora_clave', 'Falta la clave de Astro.', ['status' => 401]);
    }
    return true;
}

function recibir_estadisticas(\WP_REST_Request $peticion)
{
    if (strlen($peticion->get_body()) > MAX_LOTE_BYTES) {
        return new \WP_Error('almanzora_lote', 'El lote es demasiado grande.', ['status' => 400]);
    }
    $datos = $peticion->get_json_params();
    if (!is_array($datos) || !is_array($datos['sucesos'] ?? null) || !array_is_list($datos['sucesos'])) {
        return new \WP_Error('almanzora_lote', 'Falta la lista de sucesos.', ['status' => 400]);
    }
    if (get_option('almanzora_bd') !== VERSION_BD) {
        crear_tablas();
    }
    $ahora = time();
    $resultado = guardar_lote($datos['sucesos'], $ahora);
    if (wp_rand(1, 200) === 1) {
        limpiar_estadisticas(fecha_local($ahora));
    }
    $respuesta = new \WP_REST_Response($resultado);
    $respuesta->header('Cache-Control', 'no-store');
    return $respuesta;
}

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/estadisticas', [
        'methods' => 'POST',
        'permission_callback' => __NAMESPACE__ . '\\clave_de_astro',
        'callback' => __NAMESPACE__ . '\\recibir_estadisticas',
    ]);
});
