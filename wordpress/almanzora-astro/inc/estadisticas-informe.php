<?php
/**
 * El informe de la pantalla «Estadísticas»: lo que lee wordpress/estadisticas-panel
 * por la API (GET almanzora/v1/estadisticas/informe). Su forma está escrita en
 * docs/superpowers/plans/2026-12-15-estadisticas-periodico.md («El contrato del
 * informe») y la comprueban las pruebas de scripts/probar-cms.mjs.
 *
 * El periodo acaba ayer: hoy está a medias y se da aparte. Los visitantes se
 * cuentan por día (la sal cambia cada día), así que en un periodo son la suma
 * de los de cada día. Una «noticia» es una visita con sección.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const RANGOS_ESTADISTICAS = [7, 30, 90, 365];

function ctr(int $impresiones, int $clics): float
{
    return $impresiones > 0 ? round($clics / $impresiones, 4) : 0.0;
}

/**
 * Las fechas del periodo y del anterior, del mismo largo.
 *
 * @return array{desde: string, hasta: string, anterior_desde: string, anterior_hasta: string}
 */
function periodo_estadisticas(int $dias, string $hoy): array
{
    $dia = new \DateTimeImmutable($hoy, new \DateTimeZone('UTC'));
    $fecha = fn (int $atras) => $dia->modify("-$atras days")->format('Y-m-d');
    return [
        'desde' => $fecha($dias),
        'hasta' => $fecha(1),
        'anterior_desde' => $fecha(2 * $dias),
        'anterior_hasta' => $fecha($dias + 1),
    ];
}

/**
 * Un reparto desde filas «etiqueta → valor»: el total de lo que tiene dato,
 * lo que no lo tiene (NULL o vacío) y las filas de mayor a menor, cortadas.
 *
 * @param array<int, array{etiqueta: ?string, valor: int|string}> $filas
 * @return array{total: int, sinDato: int, filas: list<array{etiqueta: string, valor: int}>}
 */
function reparto(array $filas, int $tope): array
{
    $total = 0;
    $sin_dato = 0;
    $con_dato = [];
    foreach ($filas as $fila) {
        $valor = (int) $fila['valor'];
        $etiqueta = $fila['etiqueta'];
        if ($etiqueta === null || $etiqueta === '') {
            $sin_dato += $valor;
            continue;
        }
        $total += $valor;
        $con_dato[] = ['etiqueta' => (string) $etiqueta, 'valor' => $valor];
    }
    usort($con_dato, fn ($a, $b) => [$b['valor'], $a['etiqueta']] <=> [$a['valor'], $b['etiqueta']]);
    return ['total' => $total, 'sinDato' => $sin_dato, 'filas' => array_slice($con_dato, 0, $tope)];
}

/**
 * Las vistas de cada hora del día en hora de Madrid, desde filas por día y
 * hora UTC. Cada par se pasa con la zona del sitio, así que el cambio de hora
 * cae donde toca (MariaDB del contenedor no trae zonas para CONVERT_TZ).
 *
 * @param array<int, array{dia: string, hora: int|string, n: int|string}> $filas
 * @return list<int> 24 valores
 */
function horas_de_madrid(array $filas): array
{
    $horas = array_fill(0, 24, 0);
    $utc = new \DateTimeZone('UTC');
    $zona = wp_timezone();
    foreach ($filas as $fila) {
        $momento = new \DateTimeImmutable(sprintf('%s %02d:30:00', $fila['dia'], (int) $fila['hora']), $utc);
        $horas[(int) $momento->setTimezone($zona)->format('G')] += (int) $fila['n'];
    }
    return $horas;
}

/** Las columnas de las sesiones que se reparten, con su clave en los totales por día. */
const REPARTOS_DE_SESION = [
    'procedencia' => 'referente_tipo', 'referente' => 'referente', 'pais' => 'pais', 'region' => 'region',
    'ciudad' => 'ciudad', 'dispositivo' => 'dispositivo', 'navegador' => 'navegador', 'sistema' => 'sistema',
    'idioma' => 'idioma',
];

/**
 * Los días sin totales entre $desde y $hasta, en tramos seguidos [desde, hasta].
 *
 * @return list<array{0: string, 1: string}>
 */
function tramos_sin_totales(string $desde, string $hasta): array
{
    global $wpdb;
    $hechos = array_flip($wpdb->get_col($wpdb->prepare(
        'SELECT fecha FROM ' . tabla('dias') . ' WHERE fecha BETWEEN %s AND %s', $desde, $hasta
    )));
    $tramos = [];
    $tramo = null;
    $utc = new \DateTimeZone('UTC');
    for ($dia = new \DateTimeImmutable($desde, $utc); $dia->format('Y-m-d') <= $hasta; $dia = $dia->modify('+1 day')) {
        $fecha = $dia->format('Y-m-d');
        if (isset($hechos[$fecha])) {
            $tramo = null;
            continue;
        }
        if ($tramo === null) {
            $tramos[] = [$fecha, $fecha];
            $tramo = count($tramos) - 1;
        }
        $tramos[$tramo][1] = $fecha;
    }
    return $tramos;
}

/**
 * Guarda los totales de unos días ya cerrados, sacados de las visitas y las
 * sesiones. Todo va en SQL (nada calculado en PHP), así que se puede repetir
 * tal cual en otra base para medirlo (scripts/medir-informe.mjs). La fila de
 * `dias` va la última: marca el día como hecho, así que si falla cualquier
 * consulta anterior se para ahí, se apunta en el registro de PHP y el día se
 * vuelve a calcular la vez siguiente. INSERT IGNORE: lo que ya se guardó, o lo
 * que guarde a la vez otro informe, no se duplica.
 *
 * La campaña va como «7:5:boletinemailnavidad»: los largos de la fuente y del
 * medio y las tres partes seguidas. Con un separador invisible, la colación de
 * las tablas daba por iguales «boletin, email, —» y «boletin, —, email».
 */
function guardar_totales(string $desde, string $hasta): bool
{
    global $wpdb;
    $v = tabla('visitas');
    $s = tabla('sesiones');
    $r = tabla('dias_repartos');
    $hacer = function (string $sql) use ($wpdb, $desde, $hasta): bool {
        if ($wpdb->query($wpdb->prepare($sql, $desde, $hasta)) !== false) {
            return true;
        }
        error_log("Almanzora: no se guardaron los totales del $desde al $hasta: " . $wpdb->last_error);
        return false;
    };
    $campana = "LEFT(CONCAT(CHAR_LENGTH(utm_source), ':', CHAR_LENGTH(COALESCE(utm_medium, '')), ':',
        utm_source, COALESCE(utm_medium, ''), COALESCE(utm_campaign, '')), 255)";

    foreach (REPARTOS_DE_SESION as $clave => $columna) {
        $ok = $hacer("INSERT IGNORE INTO $r (clave, fecha, etiqueta, valor)
            SELECT '$clave', fecha, LEFT(COALESCE($columna, ''), 255), COUNT(*) FROM $s
            WHERE fecha BETWEEN %s AND %s GROUP BY fecha, LEFT(COALESCE($columna, ''), 255)");
        if (!$ok) {
            return false;
        }
    }
    $ok = $hacer("INSERT IGNORE INTO $r (clave, fecha, etiqueta, valor)
        SELECT 'seccion', fecha, seccion, COUNT(*) FROM $v
        WHERE fecha BETWEEN %s AND %s AND seccion IS NOT NULL AND seccion <> '' GROUP BY fecha, seccion")
        && $hacer("INSERT IGNORE INTO $r (clave, fecha, etiqueta, valor)
        SELECT 'campana', fecha, $campana, COUNT(*) FROM $s
        WHERE fecha BETWEEN %s AND %s AND utm_source IS NOT NULL AND utm_source <> '' GROUP BY fecha, $campana")
        // La hora va en UTC («2030-06-15 10») y se pasa a la de Madrid al leerla (horas_de_madrid).
        && $hacer("INSERT IGNORE INTO $r (clave, fecha, etiqueta, valor)
        SELECT 'hora', fecha, DATE_FORMAT(creada_en, '%%Y-%%m-%%d %%H'), COUNT(*) FROM $v
        WHERE fecha BETWEEN %s AND %s GROUP BY fecha, DATE_FORMAT(creada_en, '%%Y-%%m-%%d %%H')")
        && $hacer('INSERT IGNORE INTO ' . tabla('dias_paginas') . " (fecha, ruta, visitas, lectura_suma, lectura_n,
            profundidad_suma, profundidad_n, ultima)
        SELECT fecha, ruta, COUNT(*), SUM(segundos), SUM(segundos > 0), SUM(profundidad), SUM(profundidad > 0), MAX(id) FROM $v
        WHERE fecha BETWEEN %s AND %s AND seccion IS NOT NULL AND seccion <> '' GROUP BY fecha, ruta");
    if (!$ok) {
        return false;
    }

    $fechas = [];
    $utc = new \DateTimeZone('UTC');
    for ($dia = new \DateTimeImmutable($desde, $utc); $dia->format('Y-m-d') <= $hasta; $dia = $dia->modify('+1 day')) {
        $fechas[] = $wpdb->prepare('SELECT %s AS fecha', $dia->format('Y-m-d'));
    }
    $hecho = $wpdb->query($wpdb->prepare('INSERT IGNORE INTO ' . tabla('dias') . " (fecha, visitas, visitantes, lectura_suma, lectura_n,
            profundidad_suma, profundidad_n, sesiones, sesion_suma, sesion_n, paginas, rebotes)
        SELECT f.fecha, COALESCE(v.visitas, 0), COALESCE(v.visitantes, 0), COALESCE(v.lectura_suma, 0), COALESCE(v.lectura_n, 0),
            COALESCE(v.profundidad_suma, 0), COALESCE(v.profundidad_n, 0), COALESCE(s.sesiones, 0), COALESCE(s.sesion_suma, 0),
            COALESCE(s.sesion_n, 0), COALESCE(s.paginas, 0), COALESCE(s.rebotes, 0)
        FROM (" . implode(' UNION ALL ', $fechas) . ") f
        LEFT JOIN (SELECT fecha, COUNT(*) AS visitas, COUNT(DISTINCT visitante) AS visitantes, SUM(segundos) AS lectura_suma,
                SUM(segundos > 0) AS lectura_n, SUM(profundidad) AS profundidad_suma, SUM(profundidad > 0) AS profundidad_n
            FROM $v WHERE fecha BETWEEN %s AND %s GROUP BY fecha) v ON v.fecha = f.fecha
        LEFT JOIN (SELECT fecha, COUNT(*) AS sesiones, SUM(segundos) AS sesion_suma, SUM(segundos > 0) AS sesion_n,
                SUM(paginas) AS paginas, SUM(paginas = 1) AS rebotes
            FROM $s WHERE fecha BETWEEN %s AND %s GROUP BY fecha) s ON s.fecha = f.fecha",
        $desde, $hasta, $desde, $hasta
    ));
    if ($hecho === false) {
        error_log("Almanzora: no se marcaron los días del $desde al $hasta: " . $wpdb->last_error);
        return false;
    }
    return true;
}

/**
 * Que todos los días cerrados de [$desde, $hasta] tengan sus totales. Si un
 * tramo falla se para: lo que falte sale a cero y se repite en el próximo informe.
 */
function asegurar_totales(string $desde, string $hasta): void
{
    foreach (tramos_sin_totales($desde, $hasta) as [$inicio, $fin]) {
        if (!guardar_totales($inicio, $fin)) {
            return;
        }
    }
}

/** Visitas, lectura y sesiones de unos días cerrados, desde sus totales. */
function resumen_estadisticas(string $desde, string $hasta): array
{
    global $wpdb;
    $f = $wpdb->get_row($wpdb->prepare(
        'SELECT SUM(visitas) AS visitas, SUM(visitantes) AS visitantes, SUM(lectura_suma) AS lectura_suma, SUM(lectura_n) AS lectura_n,
            SUM(profundidad_suma) AS profundidad_suma, SUM(profundidad_n) AS profundidad_n, SUM(sesiones) AS sesiones,
            SUM(sesion_suma) AS sesion_suma, SUM(sesion_n) AS sesion_n, SUM(paginas) AS paginas, SUM(rebotes) AS rebotes
        FROM ' . tabla('dias') . ' WHERE fecha BETWEEN %s AND %s',
        $desde, $hasta
    ), ARRAY_A);
    $parte = fn ($suma, $n) => (float) $n > 0 ? (float) $suma / (float) $n : 0.0;
    return [
        'visitas' => (int) $f['visitas'],
        'visitantes' => (int) $f['visitantes'],
        'sesiones' => (int) $f['sesiones'],
        'segundosLectura' => (int) round($parte($f['lectura_suma'], $f['lectura_n'])),
        // Null si no se midió en ninguna visita: las traídas de la web antigua no lo saben.
        'profundidad' => (int) $f['profundidad_n'] > 0 ? (int) round($parte($f['profundidad_suma'], $f['profundidad_n'])) : null,
        'segundosSesion' => (int) round($parte($f['sesion_suma'], $f['sesion_n'])),
        'paginasPorSesion' => round($parte($f['paginas'], $f['sesiones']), 2),
        'rebote' => round($parte($f['rebotes'], $f['sesiones']), 4),
    ];
}

/**
 * Visitas, visitantes y sesiones de cada día cerrado del periodo, sin saltarse
 * ninguno: los días sin tráfico van con 0.
 *
 * @return list<array{fecha: string, visitas: int, visitantes: int, sesiones: int}>
 */
function serie_estadisticas(string $desde, string $hasta): array
{
    global $wpdb;
    $dias = $wpdb->get_results($wpdb->prepare(
        'SELECT fecha, visitas, visitantes, sesiones FROM ' . tabla('dias') . ' WHERE fecha BETWEEN %s AND %s', $desde, $hasta
    ), OBJECT_K);
    $serie = [];
    $utc = new \DateTimeZone('UTC');
    for ($dia = new \DateTimeImmutable($desde, $utc); $dia->format('Y-m-d') <= $hasta; $dia = $dia->modify('+1 day')) {
        $fecha = $dia->format('Y-m-d');
        $serie[] = [
            'fecha' => $fecha,
            'visitas' => (int) ($dias[$fecha]->visitas ?? 0),
            'visitantes' => (int) ($dias[$fecha]->visitantes ?? 0),
            'sesiones' => (int) ($dias[$fecha]->sesiones ?? 0),
        ];
    }
    return $serie;
}

/** Las filas «etiqueta → valor» de una clave de los totales, sumadas en el periodo. */
function filas_de_totales(string $clave, string $desde, string $hasta): array
{
    global $wpdb;
    return $wpdb->get_results($wpdb->prepare(
        'SELECT etiqueta, SUM(valor) AS valor FROM ' . tabla('dias_repartos') . ' WHERE clave = %s AND fecha BETWEEN %s AND %s GROUP BY etiqueta',
        $clave, $desde, $hasta
    ), ARRAY_A);
}

/**
 * Las noticias más leídas (visitas con sección). El título y la sección son
 * los de la última visita de cada una: se buscan solo para las elegidas.
 */
function noticias_mas_leidas(string $desde, string $hasta, int $tope): array
{
    global $wpdb;
    $filas = $wpdb->get_results($wpdb->prepare(
        'SELECT ruta, SUM(visitas) AS visitas, SUM(lectura_suma) / NULLIF(SUM(lectura_n), 0) AS segundos,
            SUM(profundidad_suma) / NULLIF(SUM(profundidad_n), 0) AS profundidad, MAX(ultima) AS ultima
        FROM ' . tabla('dias_paginas') . ' WHERE fecha BETWEEN %s AND %s GROUP BY ruta ORDER BY visitas DESC, ruta LIMIT %d',
        $desde, $hasta, $tope
    ), ARRAY_A);
    if (!$filas) {
        return [];
    }
    $ultimas = $wpdb->get_results('SELECT id, titulo, seccion FROM ' . tabla('visitas') . ' WHERE id IN ('
        . implode(',', array_map('intval', array_column($filas, 'ultima'))) . ')', OBJECT_K);
    return array_map(fn ($f) => [
        'ruta' => $f['ruta'],
        'titulo' => ($ultimas[$f['ultima']]->titulo ?? '') === '' ? null : $ultimas[$f['ultima']]->titulo,
        'seccion' => (string) ($ultimas[$f['ultima']]->seccion ?? ''),
        'visitas' => (int) $f['visitas'],
        'segundosMedia' => (int) round((float) $f['segundos']),
        'profundidadMedia' => $f['profundidad'] === null ? null : (int) round((float) $f['profundidad']),
    ], $filas);
}

/**
 * El día con más visitas (empate: el más reciente) y su noticia más leída;
 * null si el periodo no tiene ninguna visita.
 */
function pico_estadisticas(array $serie): ?array
{
    $pico = null;
    foreach ($serie as $dia) {
        if ($dia['visitas'] > 0 && ($pico === null || $dia['visitas'] >= $pico['visitas'])) {
            $pico = $dia;
        }
    }
    if ($pico === null) {
        return null;
    }
    $noticia = noticias_mas_leidas($pico['fecha'], $pico['fecha'], 1)[0] ?? null;
    return [
        'fecha' => $pico['fecha'],
        'visitas' => $pico['visitas'],
        'titulo' => $noticia['titulo'] ?? null,
        'ruta' => $noticia['ruta'] ?? null,
    ];
}

/** Las campañas (fuente, medio y campaña) con más sesiones. */
function campanas_estadisticas(string $desde, string $hasta, int $tope): array
{
    $campanas = [];
    foreach (filas_de_totales('campana', $desde, $hasta) as $f) {
        // «7:5:boletinemailnavidad»: ver guardar_totales.
        if (!preg_match('/^(\d+):(\d+):(.*)$/su', $f['etiqueta'], $m)) {
            continue;
        }
        $medio = mb_substr($m[3], (int) $m[1], (int) $m[2]);
        $campana = mb_substr($m[3], (int) $m[1] + (int) $m[2]);
        $campanas[] = [
            'fuente' => mb_substr($m[3], 0, (int) $m[1]),
            'medio' => $medio === '' ? null : $medio,
            'campana' => $campana === '' ? null : $campana,
            'sesiones' => (int) $f['valor'],
        ];
    }
    usort($campanas, fn ($a, $b) => [$b['sesiones'], $a['fuente'], (string) $a['medio'], (string) $a['campana']]
        <=> [$a['sesiones'], $b['fuente'], (string) $b['medio'], (string) $b['campana']]);
    return array_slice($campanas, 0, $tope);
}

/**
 * El informe completo de los $dias días que acaban ayer, con el periodo
 * anterior del mismo largo si se puede comparar.
 */
function informe_estadisticas(int $dias, string $hoy): array
{
    global $wpdb;
    $dias = in_array($dias, RANGOS_ESTADISTICAS, true) ? $dias : 30;
    $periodo = periodo_estadisticas($dias, $hoy);
    ['desde' => $desde, 'hasta' => $hasta] = $periodo;
    $v = tabla('visitas');
    $s = tabla('sesiones');
    $a = tabla('anuncios');
    $rango = fn (string $sql, ...$mas) => $wpdb->prepare($sql, $desde, $hasta, ...$mas);

    // Se compara si hay datos de todo el periodo anterior y si aún se guardan.
    $primera = $wpdb->get_var("SELECT MIN(fecha) FROM $v");
    $limite = (new \DateTimeImmutable($hoy, new \DateTimeZone('UTC')))->modify('-' . DIAS_VISITAS . ' days')->format('Y-m-d');
    $comparable = $primera !== null && $primera <= $periodo['anterior_desde'] && $periodo['anterior_desde'] >= $limite;

    $hoy_visitas = $wpdb->get_row($wpdb->prepare(
        "SELECT COUNT(*) AS visitas, COUNT(DISTINCT visitante) AS visitantes FROM $v WHERE fecha = %s", $hoy
    ), ARRAY_A);
    $hoy_sesiones = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $s WHERE fecha = %s", $hoy));

    // Todo el periodo (y el anterior) está cerrado: sale de los totales por día.
    asegurar_totales($comparable ? $periodo['anterior_desde'] : $desde, $hasta);
    $serie = serie_estadisticas($desde, $hasta);
    $serie_anterior = $comparable
        ? array_map(fn ($d) => ['fecha' => $d['fecha'], 'visitas' => $d['visitas']],
            serie_estadisticas($periodo['anterior_desde'], $periodo['anterior_hasta']))
        : null;
    $repartido = fn (string $clave, int $tope) => reparto(filas_de_totales($clave, $desde, $hasta), $tope);
    $horas = horas_de_madrid(array_map(fn ($f) => [
        'dia' => substr($f['etiqueta'], 0, 10), 'hora' => (int) substr($f['etiqueta'], 11, 2), 'n' => $f['valor'],
    ], filas_de_totales('hora', $desde, $hasta)));

    $publicidad = fn (array $f) => [
        'impresiones' => (int) $f['impresiones'], 'clics' => (int) $f['clics'],
        'ctr' => ctr((int) $f['impresiones'], (int) $f['clics']),
    ];
    $anunciantes = array_map(fn ($f) => ['anunciante' => $f['anunciante']] + $publicidad($f),
        $wpdb->get_results($rango("SELECT anunciante, SUM(impresiones) AS impresiones, SUM(clics) AS clics FROM $a
            WHERE fecha BETWEEN %s AND %s GROUP BY anunciante ORDER BY impresiones DESC, anunciante"), ARRAY_A));
    $huecos = array_map(fn ($f) => ['hueco' => $f['hueco'], 'anunciante' => $f['anunciante']] + $publicidad($f),
        $wpdb->get_results($rango("SELECT hueco, anunciante, SUM(impresiones) AS impresiones, SUM(clics) AS clics FROM $a
            WHERE fecha BETWEEN %s AND %s GROUP BY hueco, anunciante ORDER BY hueco, anunciante"), ARRAY_A));

    return [
        'dias' => $dias,
        'desde' => $desde,
        'hasta' => $hasta,
        'anterior' => ['desde' => $periodo['anterior_desde'], 'hasta' => $periodo['anterior_hasta'], 'comparable' => $comparable],
        'generado' => wp_date('H:i'),
        'hoy' => [
            'fecha' => $hoy,
            'visitas' => (int) $hoy_visitas['visitas'],
            'visitantes' => (int) $hoy_visitas['visitantes'],
            'sesiones' => $hoy_sesiones,
        ],
        'resumen' => resumen_estadisticas($desde, $hasta),
        'resumenAnterior' => $comparable ? resumen_estadisticas($periodo['anterior_desde'], $periodo['anterior_hasta']) : null,
        'serie' => $serie,
        'serieAnterior' => $serie_anterior,
        'pico' => pico_estadisticas($serie),
        'paginas' => noticias_mas_leidas($desde, $hasta, 25),
        'secciones' => $repartido('seccion', 15),
        'procedencias' => $repartido('procedencia', 8),
        'referentes' => $repartido('referente', 15),
        'campanas' => campanas_estadisticas($desde, $hasta, 15),
        'horas' => $horas,
        'paises' => $repartido('pais', 15),
        'regiones' => $repartido('region', 15),
        'ciudades' => $repartido('ciudad', 15),
        'dispositivos' => $repartido('dispositivo', PHP_INT_MAX),
        'navegadores' => $repartido('navegador', 10),
        'sistemas' => $repartido('sistema', 10),
        'idiomas' => $repartido('idioma', 10),
        'anunciantes' => $anunciantes,
        'huecos' => $huecos,
    ];
}

/**
 * El informe guardado diez minutos: con un año de visitas son varios
 * recorridos de las tablas, y el servidor lo comparte con más cosas.
 */
function informe_guardado(int $dias, string $hoy): array
{
    $dias = in_array($dias, RANGOS_ESTADISTICAS, true) ? $dias : 30;
    $clave = 'almanzora_informe3_' . $dias . '_' . $hoy;
    $informe = get_transient($clave);
    if (!is_array($informe)) {
        $informe = informe_estadisticas($dias, $hoy);
        set_transient($clave, $informe, 10 * MINUTE_IN_SECONDS);
    }
    return $informe;
}
