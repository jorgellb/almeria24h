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
 *
 * La publicidad se factura, así que un lector no puede inflarla: con la huella que
 * manda Astro, cada lector cuenta como mucho un clic y 50 vistas por imagen y día
 * (tabla `anuncios_lectores`, que solo guarda dos días). Sin huella no cuenta:
 * la web siempre la pone, así que un suceso sin ella no viene de un lector.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const VERSION_BD = '7';
const DIAS_VISITAS = 400;
const DIAS_ANUNCIOS = 800;
const DIAS_SALES = 7;
const DIAS_ASISTENTE = 365;
const MAX_SUCESOS = 500;
const MAX_LOTE_BYTES = 262144;
/** Por lector, imagen (o hueco sin imagen) y día. Una página vista cuenta una vista de cada imagen. */
const TOPE_VISTAS_POR_LECTOR = 50;
const TOPE_CLICS_POR_LECTOR = 1;
const DIAS_LECTORES_ANUNCIOS = 2;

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
    poner_clave_anuncios();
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
        // Totales de cada día cerrado, para el informe (inc/estadisticas-informe.php):
        // solo recuentos y sumas, sin visitantes ni sesiones. Se borran con la retención de las visitas.
        'CREATE TABLE ' . tabla('dias') . " (
  fecha date NOT NULL,
  visitas int unsigned NOT NULL DEFAULT 0,
  visitantes int unsigned NOT NULL DEFAULT 0,
  lectura_suma bigint unsigned NOT NULL DEFAULT 0,
  lectura_n int unsigned NOT NULL DEFAULT 0,
  profundidad_suma bigint unsigned NOT NULL DEFAULT 0,
  profundidad_n int unsigned NOT NULL DEFAULT 0,
  sesiones int unsigned NOT NULL DEFAULT 0,
  sesion_suma bigint unsigned NOT NULL DEFAULT 0,
  sesion_n int unsigned NOT NULL DEFAULT 0,
  paginas int unsigned NOT NULL DEFAULT 0,
  rebotes int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha)
) $juego;",
        'CREATE TABLE ' . tabla('dias_repartos') . " (
  clave varchar(12) NOT NULL,
  fecha date NOT NULL,
  etiqueta varchar(255) NOT NULL DEFAULT '',
  valor int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (clave,fecha,etiqueta)
) $juego;",
        'CREATE TABLE ' . tabla('dias_paginas') . " (
  fecha date NOT NULL,
  ruta varchar(300) NOT NULL,
  visitas int unsigned NOT NULL DEFAULT 0,
  lectura_suma bigint unsigned NOT NULL DEFAULT 0,
  lectura_n int unsigned NOT NULL DEFAULT 0,
  profundidad_suma bigint unsigned NOT NULL DEFAULT 0,
  profundidad_n int unsigned NOT NULL DEFAULT 0,
  ultima bigint unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha,ruta)
) $juego;",
        'CREATE TABLE ' . tabla('anuncios') . " (
  fecha date NOT NULL,
  hueco varchar(40) NOT NULL,
  anunciante varchar(120) NOT NULL DEFAULT '',
  impresiones int unsigned NOT NULL DEFAULT 0,
  clics int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha,hueco,anunciante)
) $juego;",
        // Vistas y clics de cada imagen; la empresa y el nombre se copian al contar.
        'CREATE TABLE ' . tabla('anuncios_piezas') . " (
  fecha date NOT NULL,
  hueco varchar(40) NOT NULL,
  pieza varchar(20) NOT NULL,
  empresa varchar(120) NOT NULL DEFAULT '',
  imagen varchar(255) NOT NULL DEFAULT '',
  impresiones int unsigned NOT NULL DEFAULT 0,
  clics int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha,hueco,pieza),
  KEY hueco_pieza (hueco,pieza)
) $juego;",
        // Lo que ya ha contado hoy cada lector en cada imagen, para los topes. `objetivo` es
        // el id de la imagen ('' sin imagen); `tipo`: i (vistas), c (clics), e (vistas de empresa).
        'CREATE TABLE ' . tabla('anuncios_lectores') . " (
  fecha date NOT NULL,
  visitante char(32) NOT NULL,
  hueco varchar(40) NOT NULL,
  objetivo varchar(20) NOT NULL DEFAULT '',
  tipo char(1) NOT NULL,
  cuenta smallint unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (fecha,visitante,hueco,objetivo,tipo)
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
    rehacer_totales_de_campanas();
    update_option('almanzora_bd', VERSION_BD, false);
}

/**
 * En la versión 5 la campaña de los totales llevaba un separador que la
 * colación no ve, y dos campañas distintas podían juntarse. Se borran esas
 * filas y la marca de los días: se rehacen solas al pedir el informe y lo demás
 * no se duplica (INSERT IGNORE). Son totales que salen de visitas y sesiones.
 */
function rehacer_totales_de_campanas(): void
{
    global $wpdb;
    if (get_option('almanzora_bd') !== '5') {
        return;
    }
    $wpdb->query('DELETE FROM ' . tabla('dias_repartos') . " WHERE clave = 'campana'");
    $wpdb->query('DELETE FROM ' . tabla('dias'));
}

/**
 * Hasta la versión 3, `anuncios` tenía una empresa por hueco y día. dbDelta no
 * cambia claves primarias, así que se amplía aquí, antes de dbDelta. Las filas
 * de antes valen tal cual.
 */
function poner_clave_anuncios(): void
{
    global $wpdb;
    $tabla = tabla('anuncios');
    if (!$wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($tabla)))) {
        return;
    }
    if ($wpdb->get_col("SHOW KEYS FROM $tabla WHERE Key_name = 'PRIMARY'", 4) === ['fecha', 'hueco']) {
        $wpdb->query("ALTER TABLE $tabla DROP PRIMARY KEY, ADD PRIMARY KEY (fecha, hueco, anunciante)");
    }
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
    // El escaparate de la portada cuenta como un hueco más, y su ficha fija manda
    // sobre cualquier cosa guardada con su nombre en la pantalla de Publicidad.
    $contexto = [
        'fecha' => $fecha,
        'momento' => gmdate('Y-m-d H:i:s', $ahora),
        'huecos' => huecos() + array_map(fn ($e) => $e['rotulo'], escaparates()),
        'sal' => sal_del_dia($fecha),
        'campanas' => array_merge((array) get_option('aa_astro_anuncios', []), escaparates()),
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

/**
 * Lo que el navegador vio de la publicidad en una página.
 *
 * Con `pieza`, la imagen tiene que estar en ese hueco: sus vistas y clics van a
 * `anuncios_piezas`, y `vistasEmpresa` (una por hueco y página, la cuenta el
 * navegador) y los clics, a la empresa de la ficha en `anuncios`. Sin `pieza`
 * (una web sin actualizar o un código de red) cuenta para la empresa de la
 * primera imagen que se ve hoy o, si no hay, para el anunciante del hueco. El
 * nombre de la empresa nunca sale del navegador.
 */
function guardar_anuncios_vistos(array $s, array $contexto): bool
{
    if (!is_array($s['a'] ?? null) || !array_is_list($s['a'])) {
        return false;
    }
    $huella = $s['huella'] ?? null;
    if (!is_string($huella) || !preg_match('/^[a-f0-9]{64}$/', $huella)) {
        return false;
    }
    $lector = new TopesDelLector($contexto['fecha'], substr(hash('sha256', $contexto['sal'] . '|' . $huella), 0, 32));
    foreach (array_slice($s['a'], 0, 40) as $elemento) {
        $hueco = is_array($elemento) && is_string($elemento['slot'] ?? null) ? $elemento['slot'] : '';
        $campana = $contexto['campanas'][$hueco] ?? null;
        if (!isset($contexto['huecos'][$hueco]) || !is_array($campana)) {
            continue;
        }
        $impresiones = entero_suceso($elemento['impresiones'] ?? 0, 0, 20);
        $clics = entero_suceso($elemento['clics'] ?? 0, 0, 20);
        if (array_key_exists('pieza', $elemento)) {
            $pieza = pieza_de_campana($campana, $elemento['pieza']);
            if ($pieza === null) {
                continue;
            }
            $empresa = texto_suceso($pieza['empresa'] ?? '', 120) ?? '';
            $vistasEmpresa = entero_suceso($elemento['vistasEmpresa'] ?? 0, 0, 20);
            $impresiones = $lector->cuentan($hueco, $pieza['id'], 'i', $impresiones, TOPE_VISTAS_POR_LECTOR);
            $clics = $lector->cuentan($hueco, $pieza['id'], 'c', $clics, TOPE_CLICS_POR_LECTOR);
            $vistasEmpresa = $lector->cuentan($hueco, $pieza['id'], 'e', $vistasEmpresa, TOPE_VISTAS_POR_LECTOR);
            sumar_pieza($contexto['fecha'], $hueco, $pieza, $empresa, $impresiones, $clics);
            sumar_empresa($contexto['fecha'], $hueco, $empresa, $vistasEmpresa, $clics);
            continue;
        }
        $impresiones = $lector->cuentan($hueco, '', 'i', $impresiones, TOPE_VISTAS_POR_LECTOR);
        $clics = $lector->cuentan($hueco, '', 'c', $clics, TOPE_CLICS_POR_LECTOR);
        // Sin imagen: con código de red la web solo enseña el código, así que la vista es de la red
        // (su «Nombre para las estadísticas»); sin código, de la primera imagen que se ve.
        $vigentes = trim((string) ($campana['html'] ?? '')) === '' ? piezas_vigentes($campana, $contexto['fecha']) : [];
        $empresa = $vigentes ? ($vigentes[0]['empresa'] ?? '') : ($campana['anunciante'] ?? '');
        sumar_empresa($contexto['fecha'], $hueco, texto_suceso($empresa, 120) ?? '', $impresiones, $clics);
    }
    return true;
}

/**
 * Lo que un lector lleva contado hoy en la publicidad. Se lee una vez por suceso
 * (una consulta) y se apunta solo lo que cuenta.
 */
final class TopesDelLector
{
    private ?array $llevaba = null;

    public function __construct(private string $fecha, private string $visitante)
    {
    }

    /** Cuántas de las `$n` cuentan sin pasar de `$tope` hoy, y las apunta. */
    public function cuentan(string $hueco, string $objetivo, string $tipo, int $n, int $tope): int
    {
        global $wpdb;
        if ($n <= 0) {
            return 0;
        }
        $tabla = tabla('anuncios_lectores');
        if ($this->llevaba === null) {
            $this->llevaba = [];
            $filas = $wpdb->get_results($wpdb->prepare(
                "SELECT hueco, objetivo, tipo, cuenta FROM $tabla WHERE fecha = %s AND visitante = %s", $this->fecha, $this->visitante
            ), ARRAY_A);
            foreach ((array) $filas as $fila) {
                $this->llevaba["{$fila['hueco']}|{$fila['objetivo']}|{$fila['tipo']}"] = (int) $fila['cuenta'];
            }
        }
        $clave = "$hueco|$objetivo|$tipo";
        $cuentan = max(0, min($n, $tope - ($this->llevaba[$clave] ?? 0)));
        if ($cuentan > 0) {
            $this->llevaba[$clave] = ($this->llevaba[$clave] ?? 0) + $cuentan;
            $wpdb->query($wpdb->prepare(
                "INSERT INTO $tabla (fecha, visitante, hueco, objetivo, tipo, cuenta) VALUES (%s, %s, %s, %s, %s, %d)
                 ON DUPLICATE KEY UPDATE cuenta = cuenta + VALUES(cuenta)",
                $this->fecha, $this->visitante, $hueco, $objetivo, $tipo, $cuentan
            ));
        }
        return $cuentan;
    }
}

/** La ficha con ese id en el hueco, o null. */
function pieza_de_campana(array $campana, $id): ?array
{
    if (!is_string($id) || !preg_match(PATRON_PIEZA, $id)) {
        return null;
    }
    foreach ((array) ($campana['piezas'] ?? []) as $pieza) {
        if (is_array($pieza) && ($pieza['id'] ?? null) === $id) {
            return $pieza;
        }
    }
    return null;
}

function sumar_pieza(string $fecha, string $hueco, array $pieza, string $empresa, int $impresiones, int $clics): void
{
    global $wpdb;
    if ($impresiones === 0 && $clics === 0) {
        return;
    }
    $wpdb->query($wpdb->prepare(
        'INSERT INTO ' . tabla('anuncios_piezas') . ' (fecha, hueco, pieza, empresa, imagen, impresiones, clics) VALUES (%s, %s, %s, %s, %s, %d, %d)
         ON DUPLICATE KEY UPDATE impresiones = impresiones + VALUES(impresiones), clics = clics + VALUES(clics),
           empresa = VALUES(empresa), imagen = VALUES(imagen)',
        $fecha, $hueco, $pieza['id'], $empresa, mb_substr(nombre_de_pieza($pieza), 0, 255), $impresiones, $clics
    ));
}

function sumar_empresa(string $fecha, string $hueco, string $empresa, int $impresiones, int $clics): void
{
    global $wpdb;
    if ($impresiones === 0 && $clics === 0) {
        return;
    }
    $wpdb->query($wpdb->prepare(
        'INSERT INTO ' . tabla('anuncios') . ' (fecha, hueco, anunciante, impresiones, clics) VALUES (%s, %s, %s, %d, %d)
         ON DUPLICATE KEY UPDATE impresiones = impresiones + VALUES(impresiones), clics = clics + VALUES(clics)',
        $fecha, $hueco, $empresa, $impresiones, $clics
    ));
}

/**
 * Las cifras de cada imagen de un hueco para el editor: este mes (desde el día
 * 1 del mes de $hoy) y desde que se puso.
 *
 * @return array<string, array{mes: array{impresiones: int, clics: int}, total: array{impresiones: int, clics: int}}>
 */
function cifras_de_hueco(string $hueco, string $hoy): array
{
    global $wpdb;
    $mes = substr($hoy, 0, 8) . '01';
    $filas = $wpdb->get_results($wpdb->prepare(
        'SELECT pieza, SUM(impresiones) AS i, SUM(clics) AS c, SUM(IF(fecha >= %s, impresiones, 0)) AS im, SUM(IF(fecha >= %s, clics, 0)) AS cm
         FROM ' . tabla('anuncios_piezas') . ' WHERE hueco = %s AND fecha <= %s GROUP BY pieza',
        $mes, $mes, $hueco, $hoy
    ), ARRAY_A);
    $cifras = [];
    foreach ($filas as $fila) {
        $cifras[$fila['pieza']] = [
            'mes' => ['impresiones' => (int) $fila['im'], 'clics' => (int) $fila['cm']],
            'total' => ['impresiones' => (int) $fila['i'], 'clics' => (int) $fila['c']],
        ];
    }
    return $cifras;
}

/** Borra lo que pasa de la retención y las sales que ya no hacen falta. */
function limpiar_estadisticas(string $hoy): void
{
    global $wpdb;
    $antes = fn (int $dias) => (new \DateTimeImmutable($hoy))->modify("-$dias days")->format('Y-m-d');
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('visitas') . ' WHERE fecha < %s', $antes(DIAS_VISITAS)));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('sesiones') . ' WHERE fecha < %s', $antes(DIAS_VISITAS)));
    foreach (['dias', 'dias_repartos', 'dias_paginas'] as $totales) {
        $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla($totales) . ' WHERE fecha < %s', $antes(DIAS_VISITAS)));
    }
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('anuncios') . ' WHERE fecha < %s', $antes(DIAS_ANUNCIOS)));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('anuncios_piezas') . ' WHERE fecha < %s', $antes(DIAS_ANUNCIOS)));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . tabla('anuncios_lectores') . ' WHERE fecha < %s', $antes(DIAS_LECTORES_ANUNCIOS)));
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

/** Una clave de menos de esto no se acepta: mejor nada que una adivinable. */
const LARGO_MINIMO_CLAVE = 32;

/**
 * La clave con la que el gestor llama a la web (texto alternativo y transcripción).
 * Cada sentido tiene la suya (auditoría del 18-dic, hallazgo 16): ALMANZORA_CLAVE es la
 * de la web hacia aquí y ALMANZORA_CLAVE_GESTOR la de aquí hacia la web. Mientras la
 * nueva no esté puesta se usa la de siempre.
 */
function clave_hacia_la_web(): string
{
    $propia = (string) getenv('ALMANZORA_CLAVE_GESTOR');
    return $propia !== '' ? $propia : clave_compartida();
}

/** Solo Astro, con la clave compartida. Sin clave en el gestor, nadie. */
function clave_de_astro(\WP_REST_Request $peticion)
{
    $clave = clave_compartida();
    $dada = (string) $peticion->get_header('x-almanzora-clave');
    if (strlen($clave) < LARGO_MINIMO_CLAVE || $dada === '' || !hash_equals($clave, $dada)) {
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
