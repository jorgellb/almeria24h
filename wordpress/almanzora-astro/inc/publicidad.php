<?php
/**
 * Publicidad: los 22 huecos de la web (izq-1..7, der-1..7, centro-1..8).
 *
 * Cada hueco guarda sus ajustes (formato, interruptor, código de red y
 * velocidad) y una lista de piezas: una ficha por imagen, vídeo o YouTube, con
 * su empresa, su enlace, sus fechas y su interruptor. Se guarda en la opción
 * `aa_astro_anuncios` y sale en GET /almanzora/v1/portal solo con las piezas que
 * se ven hoy, más los campos de la forma antigua que lee la web sin actualizar.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const APERTURAS = ['auto' => 'Automático', 'misma' => 'Esta pestaña', 'nueva' => 'Pestaña nueva'];
const ROTACION_POR_DEFECTO = 6000;
const VUELTA_POR_DEFECTO = 40;
const MEDIOS_POR_HUECO = 20;
const DIAS_AVISO_FIN = 7;
const PATRON_PIEZA = '/^[a-z0-9]{6,20}$/';

/*
  LA PUBLICIDAD POR APARATO (19-dic). Dos campos opcionales, para que lo guardado
  antes siga valiendo tal cual:

  - `visibles`, en los huecos centrales: cuántas imágenes del carrusel pequeño se
    ven a la vez en escritorio, tableta y móvil. La web las hace del tamaño justo
    para llenar la columna. Sin él, los de fábrica.
  - `urlMovil`, en las piezas de imagen: la imagen de 300×250 que sale en el móvil
    en un hueco ancho, porque el banner de 970×330 encogido a 358×122 no se lee.
    Es la misma pieza (mismo id, enlace y cifras); sin ella, sale la de escritorio.
*/
const VISIBLES_DE_FABRICA = ['escritorio' => 3, 'tableta' => 3, 'movil' => 1];
const VISIBLES_MAXIMO = ['escritorio' => 5, 'tableta' => 4, 'movil' => 3];
const MENSAJE_URL_MOVIL = 'La dirección de la imagen de móvil no es válida.';

/** Los huecos con su rótulo, en el orden de la web. */
function huecos(): array
{
    $huecos = [];
    foreach (['izq' => 'Izquierda', 'der' => 'Derecha', 'centro' => 'Centro'] as $grupo => $nombre) {
        $numero = $grupo === 'centro' ? 8 : 7;
        for ($i = 1; $i <= $numero; $i++) {
            $huecos["$grupo-$i"] = "$nombre $i";
        }
    }
    return $huecos;
}

/**
 * La publicidad hecha a medida de la web, que no se edita en esta pantalla:
 * hoy, el escaparate de Comercial Vera en la portada
 * (src/components/EscaparateComercialVera.tsx), con su hueco y su ficha fijos.
 *
 * Está aquí solo para las estadísticas: sus vistas y clics se guardan como los
 * de cualquier anuncio, y la empresa sale de esta ficha y no del navegador. No
 * es uno de `huecos()`, así que ni sale en la pantalla de Publicidad ni en el
 * portal. La web manda los mismos nombres (src/data/escaparates.ts): si cambian
 * en un lado tienen que cambiar en el otro, o sus vistas se descartan.
 *
 * @return array<string, array{rotulo: string, piezas: list<array<string, string>>}>
 */
function escaparates(): array
{
    return [
        'escaparate' => [
            'rotulo' => 'Escaparate de portada',
            'piezas' => [[
                'id' => 'comercialvera50',
                'empresa' => 'Comercial Vera',
                'tipo' => 'youtube',
                'url' => 'https://www.youtube.com/watch?v=Iu752Gin1lI',
            ]],
        ],
    ];
}

/** Una dirección http(s) con host, o '' si no lo es. */
function url_http($valor): string
{
    if (!is_string($valor) || trim($valor) === '') {
        return '';
    }
    $url = esc_url_raw(trim($valor), ['https', 'http']);
    return $url && wp_parse_url($url, PHP_URL_HOST) ? $url : '';
}

/**
 * El enlace de un banner: una URL http(s) o una página de este periódico
 * («/marau-9-aniversario»), en relativo para que valga con cualquier dominio,
 * como en la web anterior. «//» y «/\» llevan a otro sitio y no valen.
 */
function enlace_anuncio($valor): string
{
    $valor = is_string($valor) ? trim($valor) : '';
    if (str_starts_with($valor, '/')) {
        return preg_match('~^/(?![/\\\\])[\p{L}\p{N}\-._\~!$&()*+,;=:@%/?#]*$~u', $valor) ? $valor : '';
    }
    return url_http($valor);
}

function tipo_de_medio(string $url): string
{
    $host = strtolower((string) wp_parse_url($url, PHP_URL_HOST));
    if (preg_match('~(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$~', $host)) {
        return 'youtube';
    }
    return preg_match('/\.(mp4|webm|mov)$/i', (string) wp_parse_url($url, PHP_URL_PATH)) ? 'video' : 'image';
}

function fecha_o_vacia($valor): string
{
    $valor = is_string($valor) ? trim($valor) : '';
    return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $valor, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $valor : '';
}

/** Solo los huecos centrales tienen formato; centro-1 es ancho de fábrica. */
function formato_de(string $hueco, ?string $formato): ?string
{
    if (!str_starts_with($hueco, 'centro-')) {
        return null;
    }
    return $formato ?? ($hueco === 'centro-1' ? 'ancho' : 'pequeno');
}

/** Cómo pasan las piezas: en carrusel los centrales pequeños, con fundido los demás. */
function movimiento_de(string $hueco, ?string $formato): string
{
    return formato_de($hueco, $formato) === 'pequeno' ? 'carrusel' : 'fundido';
}

function acotar(int $valor, int $minimo, int $maximo): int
{
    return max($minimo, min($maximo, $valor));
}

/**
 * Cuántas imágenes se ven a la vez en cada aparato, acotadas de 1 al máximo de
 * cada uno. Lo que falte o no sea un número se queda en el de fábrica.
 *
 * @return array{escritorio: int, tableta: int, movil: int}
 */
function visibles_de($bruto): array
{
    $bruto = is_array($bruto) ? $bruto : [];
    $visibles = [];
    foreach (VISIBLES_DE_FABRICA as $aparato => $fabrica) {
        $valor = $bruto[$aparato] ?? null;
        $visibles[$aparato] = is_numeric($valor) ? acotar((int) $valor, 1, VISIBLES_MAXIMO[$aparato]) : $fabrica;
    }
    return $visibles;
}

/** Milisegundos de ahora: la marca con la que la pantalla sabe si otro guardó entretanto. */
function marca_de_guardado(): int
{
    return (int) round(microtime(true) * 1000);
}

function pieza_id_nuevo(): string
{
    return 'p' . bin2hex(random_bytes(5));
}

/**
 * Una pieza saneada y sus errores (campo => mensaje), en el orden en que se enseñan.
 *
 * Las de YouTube no llevan enlace: al pinchar se reproduce el vídeo.
 *
 * @param array<string, true> $usados ids ya tomados en el hueco
 * @return array{0: array, 1: array<string, string>}
 */
function normalizar_pieza(array $cruda, array $usados): array
{
    $id = is_string($cruda['id'] ?? null) ? $cruda['id'] : '';
    if (!preg_match(PATRON_PIEZA, $id) || isset($usados[$id])) {
        $id = pieza_id_nuevo();
    }
    $url = url_http($cruda['url'] ?? '');
    $tipo = $url === '' ? 'image' : tipo_de_medio($url);
    $youtube = $tipo === 'youtube';
    $sin_enlace = !$youtube && filter_var($cruda['sinEnlace'] ?? false, FILTER_VALIDATE_BOOLEAN);
    $destino_bruto = is_string($cruda['destino'] ?? null) ? trim($cruda['destino']) : '';
    $apertura = (string) ($cruda['apertura'] ?? 'auto');
    $pieza = ['id' => $id, 'tipo' => $tipo, 'url' => $url];
    $poster = url_http($cruda['poster'] ?? '');
    if ($poster !== '') {
        $pieza['poster'] = $poster;
    }
    // Solo las imágenes llevan versión de móvil; vacía, la pieza no la tiene.
    $movil_bruta = $tipo === 'image' && is_string($cruda['urlMovil'] ?? null) ? trim($cruda['urlMovil']) : '';
    $movil = url_http($movil_bruta);
    if ($movil !== '') {
        $pieza['urlMovil'] = $movil;
    }
    $pieza += [
        'empresa' => sanitize_text_field((string) ($cruda['empresa'] ?? '')),
        'destino' => $youtube || $sin_enlace ? '' : enlace_anuncio($destino_bruto),
        'sinEnlace' => $sin_enlace,
        'apertura' => isset(APERTURAS[$apertura]) ? $apertura : 'auto',
        'inicio' => fecha_o_vacia($cruda['inicio'] ?? ''),
        'fin' => fecha_o_vacia($cruda['fin'] ?? ''),
        'activa' => array_key_exists('activa', $cruda) ? filter_var($cruda['activa'], FILTER_VALIDATE_BOOLEAN) : true,
    ];

    $errores = [];
    if ($pieza['empresa'] === '') {
        $errores['empresa'] = 'Falta el nombre de la empresa.';
    }
    if ($url === '') {
        $errores['url'] = 'La dirección de la imagen no es válida.';
    }
    if (!$youtube && !$sin_enlace) {
        if ($destino_bruto === '') {
            $errores['destino'] = 'Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».';
        } elseif ($pieza['destino'] === '') {
            $errores['destino'] = 'El enlace tiene que empezar por https://, http:// o por / si es una página de este periódico.';
        }
    }
    if ($movil_bruta !== '' && $movil === '') {
        $errores['urlMovil'] = MENSAJE_URL_MOVIL;
    }
    if ($pieza['inicio'] !== '' && $pieza['fin'] !== '' && $pieza['fin'] < $pieza['inicio']) {
        $errores['fechas'] = 'La fecha final es anterior a la inicial.';
    }
    return [$pieza, $errores];
}

/**
 * Comprueba y sanea un hueco. Acepta también la campaña de antes (sin `piezas`).
 *
 * El código de red solo cambia con $puede_html; si no, se queda el de $guardado.
 * En modo estricto (la pantalla) las piezas con error se quedan y quien llama
 * no guarda; sin él (importar) se quitan. `campana` es null si no queda ni
 * pieza ni código.
 *
 * @return array{campana: ?array, errores: list<array{pieza: ?string, campo: string, mensaje: string}>}
 */
function validar_hueco(string $hueco, array $bruto, bool $puede_html, array $guardado, bool $estricto): array
{
    if (!array_key_exists('piezas', $bruto)) {
        $bruto = convertir_campana_vieja($hueco, $bruto);
    }
    $errores = [];
    $lista = array_values(array_filter((array) $bruto['piezas'], 'is_array'));
    if (count($lista) > MEDIOS_POR_HUECO) {
        $errores[] = ['pieza' => null, 'campo' => 'piezas', 'mensaje' => 'Como mucho 20 imágenes por hueco.'];
        if (!$estricto) {
            $lista = array_slice($lista, 0, MEDIOS_POR_HUECO);
        }
    }
    $piezas = [];
    $usados = [];
    foreach ($lista as $cruda) {
        [$pieza, $fallos] = normalizar_pieza($cruda, $usados);
        $usados[$pieza['id']] = true;
        foreach ($fallos as $campo => $mensaje) {
            $errores[] = ['pieza' => $pieza['id'], 'campo' => $campo, 'mensaje' => $mensaje];
        }
        if ($fallos && !$estricto) {
            continue;
        }
        $piezas[] = $pieza;
    }

    $formato = $bruto['formato'] ?? null;
    $html = $puede_html ? trim((string) ($bruto['html'] ?? '')) : (string) ($guardado['html'] ?? '');
    $rotacion = is_numeric($bruto['rotacionMs'] ?? null) ? (int) $bruto['rotacionMs'] : ROTACION_POR_DEFECTO;
    $vuelta = is_numeric($bruto['vueltaS'] ?? null) ? (int) $bruto['vueltaS'] : VUELTA_POR_DEFECTO;
    $campana = [
        'anunciante' => sanitize_text_field((string) ($bruto['anunciante'] ?? '')),
        'formato' => str_starts_with($hueco, 'centro-') && in_array($formato, ['ancho', 'pequeno'], true) ? $formato : null,
        'activo' => array_key_exists('activo', $bruto) ? filter_var($bruto['activo'], FILTER_VALIDATE_BOOLEAN) : true,
        'html' => $html,
        'rotacionMs' => acotar($rotacion, 2000, 30000),
        'vueltaS' => acotar($vuelta, 10, 120),
        'piezas' => $piezas,
        'modificado' => (int) ($guardado['modificado'] ?? 0),
    ];
    if (str_starts_with($hueco, 'centro-')) {
        $campana['visibles'] = visibles_de($bruto['visibles'] ?? null);
    }
    return ['campana' => !$piezas && $html === '' ? null : $campana, 'errores' => $errores];
}

/**
 * La campaña de antes (una empresa y un enlace para todo el hueco) en fichas.
 *
 * Cada imagen hereda la empresa, el enlace, la apertura y las fechas de su
 * campaña; sin enlace, queda «Sin enlace». Los ids salen siempre iguales para
 * los mismos datos. En carrusel se conserva la velocidad que tenía de verdad la
 * web: los segundos de rotación, acotados a 10–120, eran los de cada vuelta.
 */
function convertir_campana_vieja(string $hueco, array $vieja): array
{
    $anunciante = sanitize_text_field((string) ($vieja['anunciante'] ?? ''));
    $destino = enlace_anuncio($vieja['destino'] ?? '');
    $apertura = (string) ($vieja['apertura'] ?? 'auto');
    $formato = in_array($vieja['formato'] ?? null, ['ancho', 'pequeno'], true) ? $vieja['formato'] : null;
    $rotacion = is_numeric($vieja['rotacionMs'] ?? null) ? (int) $vieja['rotacionMs'] : ROTACION_POR_DEFECTO;
    $piezas = [];
    foreach (array_values((array) ($vieja['medios'] ?? [])) as $indice => $medio) {
        $url = url_http(is_array($medio) ? ($medio['url'] ?? '') : $medio);
        if ($url === '' || count($piezas) >= MEDIOS_POR_HUECO) {
            continue;
        }
        $tipo = tipo_de_medio($url);
        $pieza = ['id' => 'm' . substr(md5("$hueco|$indice|$url"), 0, 10), 'tipo' => $tipo, 'url' => $url];
        $poster = is_array($medio) ? url_http($medio['poster'] ?? '') : '';
        if ($poster !== '') {
            $pieza['poster'] = $poster;
        }
        $piezas[] = $pieza + [
            'empresa' => $anunciante !== '' ? $anunciante : 'Sin nombre',
            'destino' => $tipo === 'youtube' ? '' : $destino,
            'sinEnlace' => $tipo !== 'youtube' && $destino === '',
            'apertura' => isset(APERTURAS[$apertura]) ? $apertura : 'auto',
            'inicio' => fecha_o_vacia($vieja['inicio'] ?? ''),
            'fin' => fecha_o_vacia($vieja['fin'] ?? ''),
            'activa' => true,
        ];
    }
    $activo = array_key_exists('activo', $vieja) ? filter_var($vieja['activo'], FILTER_VALIDATE_BOOLEAN) : true;
    $html = trim((string) ($vieja['html'] ?? ''));
    // Con código de red la web enseña el código, y el hueco nuevo no tiene fechas: fuera de
    // las de la campaña vieja (caducada o sin empezar) queda apagado, para que no salga.
    $inicio = fecha_o_vacia($vieja['inicio'] ?? '');
    $fin = fecha_o_vacia($vieja['fin'] ?? '');
    $hoy = wp_date('Y-m-d');
    if ($html !== '' && (($inicio !== '' && $hoy < $inicio) || ($fin !== '' && $hoy > $fin))) {
        $activo = false;
    }
    return [
        'anunciante' => $anunciante,
        'formato' => str_starts_with($hueco, 'centro-') ? $formato : null,
        'activo' => $activo,
        'html' => $html,
        'rotacionMs' => acotar($rotacion, 2000, 30000),
        'vueltaS' => movimiento_de($hueco, $formato) === 'carrusel' ? acotar((int) round($rotacion / 1000), 10, 120) : VUELTA_POR_DEFECTO,
        'piezas' => $piezas,
        'modificado' => 1,
    ];
}

/** Encendida y dentro de sus fechas; el primer y el último día cuentan. */
function pieza_vigente(array $pieza, string $hoy): bool
{
    return ($pieza['activa'] ?? true)
        && (empty($pieza['inicio']) || $hoy >= $pieza['inicio'])
        && (empty($pieza['fin']) || $hoy <= $pieza['fin']);
}

/** Las piezas que se ven hoy, en su orden; ninguna si el hueco está apagado. */
function piezas_vigentes(array $campana, string $hoy): array
{
    if (!($campana['activo'] ?? true)) {
        return [];
    }
    return array_values(array_filter((array) ($campana['piezas'] ?? []), fn ($pieza) => is_array($pieza) && pieza_vigente($pieza, $hoy)));
}

/** El color del hueco en el mapa. */
function estado_hueco(?array $campana, string $hoy): string
{
    $html = trim((string) ($campana['html'] ?? '')) !== '';
    if (!$campana || (empty($campana['piezas']) && !$html)) {
        return 'libre';
    }
    $vigentes = piezas_vigentes($campana, $hoy);
    if (!($campana['activo'] ?? true) || (!$vigentes && !$html)) {
        return 'parada';
    }
    $dia = new \DateTimeImmutable($hoy);
    foreach ($vigentes as $pieza) {
        if (!empty($pieza['fin']) && $dia->diff(new \DateTimeImmutable($pieza['fin']))->days <= DIAS_AVISO_FIN) {
            return 'pronto';
        }
    }
    return 'marcha';
}

/** Un nombre que se entienda aunque la pieza se borre: el fichero o, en YouTube, la dirección. */
function nombre_de_pieza(array $pieza): string
{
    $url = (string) ($pieza['url'] ?? '');
    if (($pieza['tipo'] ?? '') === 'youtube') {
        return $url;
    }
    $nombre = wp_basename((string) wp_parse_url($url, PHP_URL_PATH));
    return $nombre !== '' ? $nombre : $url;
}

/** Carpeta de subidas con las copias de nombre neutro de las imágenes de publicidad. */
const CARPETA_NEUTRA = 'piezas';

/** Lo único que se copia con nombre neutro: imágenes. */
const EXTENSIONES_NEUTRAS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'];

/**
 * La dirección con la que la web pública enseña una imagen de publicidad: una
 * copia en `uploads/piezas/` con un nombre que no dice nada (16 cifras de
 * un resumen de la ruta, el tamaño y la fecha del fichero).
 *
 * Existe porque los bloqueadores de anuncios quitan las imágenes por su nombre:
 * EasyList tiene reglas como `_300x600_` o `-300x250-`, y la redacción pone la
 * medida en el nombre de casi todos los banners. El 16-dic se quedaban sin ver
 * 12 de los 40 (Galasa, entre ellos). En el gestor se sigue viendo el fichero
 * de siempre; solo cambia lo que publica el portal. Si el fichero cambia, cambia
 * el nombre, y la copia nueva no choca con lo que tenga guardado el navegador.
 *
 * Cualquier cosa rara —otra web, una ruta fuera de las subidas, algo que no es
 * una imagen, un fichero que no está o que no se puede copiar— devuelve la
 * dirección tal cual: peor que se vea con su nombre que no se vea.
 */
function url_neutra(string $url): string
{
    $subidas = wp_upload_dir(null, false);
    $base = set_url_scheme((string) $subidas['baseurl'], 'https');
    $comparable = set_url_scheme($url, 'https');
    if (!empty($subidas['error']) || !str_starts_with($comparable, $base . '/')) {
        return $url;
    }
    $relativa = rawurldecode((string) parse_url(substr($comparable, strlen($base) + 1), PHP_URL_PATH));
    $extension = strtolower(pathinfo($relativa, PATHINFO_EXTENSION));
    if ($relativa === '' || str_contains($relativa, '..') || str_contains($relativa, "\0")
        || str_starts_with($relativa, CARPETA_NEUTRA . '/') || !in_array($extension, EXTENSIONES_NEUTRAS, true)) {
        return $url;
    }
    $raiz = realpath((string) $subidas['basedir']);
    $origen = realpath($subidas['basedir'] . '/' . $relativa);
    if ($raiz === false || $origen === false || !str_starts_with($origen, $raiz . '/') || !is_file($origen)) {
        return $url;
    }
    $nombre = substr(hash('sha256', $relativa . '|' . filesize($origen) . '|' . filemtime($origen)), 0, 16) . '.' . $extension;
    $carpeta = $raiz . '/' . CARPETA_NEUTRA;
    $destino = $carpeta . '/' . $nombre;
    if (!is_file($destino)) {
        $temporal = $destino . '.' . wp_generate_password(6, false) . '.tmp';
        if (!wp_mkdir_p($carpeta) || !@copy($origen, $temporal) || !@rename($temporal, $destino)) {
            @unlink($temporal);
            return $url;
        }
    }
    return $base . '/' . CARPETA_NEUTRA . '/' . $nombre;
}

/**
 * Lo que va en `portal.anuncios`: por hueco, las piezas que se ven hoy y, para
 * la web sin actualizar, `medios` con todas ellas y la empresa y el enlace de la
 * primera. En carrusel, `rotacionMs` lleva los milisegundos de cada vuelta, que
 * es como la web de antes lee esa velocidad.
 */
function anuncios_publicos(string $hoy): array
{
    $huecos = huecos();
    $publicos = [];
    foreach ((array) get_option('aa_astro_anuncios', []) as $hueco => $guardada) {
        if (!isset($huecos[$hueco]) || !is_array($guardada)) {
            continue;
        }
        $campana = array_key_exists('piezas', $guardada) ? $guardada : convertir_campana_vieja($hueco, $guardada);
        $html = trim((string) ($campana['html'] ?? ''));
        if (empty($campana['piezas']) && $html === '') {
            continue;
        }
        $formato = formato_de($hueco, $campana['formato'] ?? null);
        // La imagen de móvil solo sale en los huecos anchos: en un pequeño se conserva guardada por si vuelve a ancho.
        $con_movil = $formato === 'ancho';
        $vigentes = array_map(function ($pieza) use ($con_movil) {
            if (!$con_movil || ($pieza['tipo'] ?? '') !== 'image') {
                unset($pieza['urlMovil']);
            }
            $neutras = ($pieza['tipo'] ?? '') === 'image' ? ['url', 'poster', 'urlMovil'] : ['poster'];
            return array_merge($pieza, array_map(__NAMESPACE__ . '\\url_neutra', array_intersect_key($pieza, array_flip($neutras))));
        }, piezas_vigentes($campana, $hoy));
        $primera = $vigentes[0] ?? null;
        $vuelta = (int) ($campana['vueltaS'] ?? VUELTA_POR_DEFECTO);
        $publicos[$hueco] = [
            'anunciante' => $primera ? $primera['empresa'] : (string) ($campana['anunciante'] ?? ''),
            'destino' => $primera && empty($primera['sinEnlace']) ? (string) $primera['destino'] : '',
            'apertura' => $primera['apertura'] ?? 'auto',
            'formato' => $formato,
            'medios' => array_map(fn ($pieza) => array_intersect_key($pieza, array_flip(['tipo', 'url', 'poster'])), $vigentes),
            'html' => $html,
            'rotacionMs' => movimiento_de($hueco, $formato) === 'carrusel' ? $vuelta * 1000 : (int) ($campana['rotacionMs'] ?? ROTACION_POR_DEFECTO),
            'vueltaS' => $vuelta,
            'activo' => ($campana['activo'] ?? true) && ($vigentes || $html !== ''),
            'piezas' => array_map(fn ($pieza) => array_intersect_key($pieza, array_flip(['id', 'tipo', 'url', 'poster', 'urlMovil', 'empresa', 'apertura']))
                + ['destino' => empty($pieza['sinEnlace']) ? (string) $pieza['destino'] : ''], $vigentes),
        ];
        if ($formato === 'pequeno') {
            $publicos[$hueco]['visibles'] = visibles_de($campana['visibles'] ?? null);
        }
    }
    return $publicos;
}

/**
 * Sustituye todas las campañas por las de $entrada (hueco => campaña, en la
 * forma nueva o en la de antes). Es lo que usa la importación del portal: las
 * piezas con error se quitan y su motivo vuelve en la lista.
 *
 * @return string[] errores para enseñar
 */
function guardar_anuncios(array $entrada, bool $puede_html): array
{
    $huecos = huecos();
    $guardados = (array) get_option('aa_astro_anuncios', []);
    $anuncios = [];
    $errores = [];
    foreach ($entrada as $hueco => $bruto) {
        if (!isset($huecos[$hueco])) {
            $errores[] = sprintf('«%s» no es un hueco de publicidad.', $hueco);
            continue;
        }
        if (!is_array($bruto)) {
            continue;
        }
        $resultado = validar_hueco($hueco, $bruto, $puede_html, (array) ($guardados[$hueco] ?? []), false);
        foreach ($resultado['errores'] as $error) {
            $errores[] = sprintf('%s: %s', $huecos[$hueco], $error['mensaje']);
        }
        if ($resultado['campana'] !== null) {
            $anuncios[$hueco] = ['modificado' => marca_de_guardado()] + $resultado['campana'];
        }
    }
    update_option('aa_astro_anuncios', $anuncios, false);
    update_option('aa_astro_anuncios_forma', '2');
    return $errores;
}

/**
 * Pasa una sola vez las campañas de antes a fichas, guardando antes una copia
 * tal cual en `aa_astro_anuncios_v1`. Devuelve si convirtió algo.
 */
function migrar_anuncios(): bool
{
    if (get_option('aa_astro_anuncios_forma') === '2') {
        return false;
    }
    $crudas = get_option('aa_astro_anuncios', []);
    add_option('aa_astro_anuncios_v1', $crudas, '', false);
    $actuales = is_array($crudas) ? $crudas : [];
    $nuevas = [];
    $convertidas = false;
    foreach ($actuales as $hueco => $campana) {
        if (!is_array($campana)) {
            continue;
        }
        if (!array_key_exists('piezas', $campana)) {
            $campana = convertir_campana_vieja((string) $hueco, $campana);
            $convertidas = true;
        }
        $nuevas[$hueco] = $campana;
    }
    update_option('aa_astro_anuncios', $nuevas, false);
    update_option('aa_astro_anuncios_forma', '2');
    return $convertidas;
}
add_action('init', __NAMESPACE__ . '\\migrar_anuncios', 5);

/* ---------- Escritorio ---------- */

add_action('admin_menu', function () {
    $pagina = add_submenu_page('almanzora-astro', 'Publicidad', 'Publicidad', 'manage_options', 'almanzora-publicidad',
        __NAMESPACE__ . '\\pantalla_publicidad');
    add_action("load-$pagina", __NAMESPACE__ . '\\registrar_pantalla_publicidad');
}, 11);

/**
 * Carga la pantalla compilada (scripts/compilar-publicidad.mjs). La versión es
 * la fecha del fichero, para que el navegador no se quede con una vieja.
 */
function registrar_pantalla_publicidad(): void
{
    $base = dirname(__DIR__);
    $script = "$base/build/publicidad.js";
    if (!is_readable($script)) {
        add_action('admin_notices', function () {
            echo '<div class="notice notice-error"><p>Falta compilar la pantalla de publicidad (npm run build:publicidad).</p></div>';
        });
        return;
    }
    wp_enqueue_media();
    $url = plugins_url('build/', "$base/almanzora-astro.php");
    wp_enqueue_script('almanzora-publicidad', $url . 'publicidad.js', ['wp-element', 'wp-api-fetch'], (string) filemtime($script), true);
    if (is_readable("$base/build/publicidad.css")) {
        wp_enqueue_style('almanzora-publicidad', $url . 'publicidad.css', [], (string) filemtime("$base/build/publicidad.css"));
    }
}

/** La carcasa de la pantalla: el mapa y el editor los pinta su script. */
function pantalla_publicidad(): void
{
    ?>
    <div class="wrap">
        <h1>Publicidad</h1>
        <p>Pincha un hueco del mapa para ver y cambiar sus imágenes. Cada imagen lleva su empresa, su enlace y sus fechas.</p>
        <?php if (current_user_can('unfiltered_html')) : ?>
            <p class="description"><strong>Código de red.</strong> Si este código pone cookies (AdSense y otras redes), antes de activarlo hace falta el aviso de cookies: díselo a quien mantiene la web.</p>
        <?php endif; ?>
        <div id="almanzora-publicidad">Cargando la publicidad…</div>
    </div>
    <?php
}
