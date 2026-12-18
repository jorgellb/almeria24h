<?php
/**
 * Capa de enlaces del módulo «SEO Inteligente»: funciones puras, sin WordPress.
 *
 * Los enlaces internos que aprueba la redacción no se escriben en la noticia: se añaden
 * al HTML cuando el gestor lo entrega por la API (inc/seo.php). El texto guardado no
 * cambia nunca y Gutenberg no los ve.
 *
 * Cada anotación dice en qué párrafo va (la huella de su texto legible), qué palabras
 * se enlazan (el ancla), cuál de sus menciones dentro del párrafo (la ocurrencia) y
 * adónde lleva (una dirección de la casa, relativa). Si el párrafo ya no es el mismo,
 * o la mención ha quedado dentro de otro enlace, no se pone y se devuelve como fallida.
 *
 * Solo se recorren párrafos (p) y elementos de lista (li) sin listas dentro, y nunca
 * dentro de enlaces, títulos, citas, pies de foto, tablas ni código. Lo único que se
 * cambia es un texto, que pasa a ir dentro de <a href>: lo que lee el lector no cambia
 * (seo_aplicar lo comprueba y, si cambiara, devuelve el HTML tal cual).
 *
 * Sin mbstring: la imagen de PHP de las pruebas no lo trae y aquí no hace falta.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Dentro de estas etiquetas no se pone ningún enlace (las mismas que respeta el motor). */
const SEO_BLOQUEADAS = ['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption', 'blockquote', 'code', 'pre', 'script',
    'style', 'button', 'cite', 'q', 'table', 'figure', 'iframe'];

/** Etiquetas sin cierre: abrirlas no cuenta como entrar en ellas. */
const SEO_VACIAS = ['br', 'img', 'hr', 'wbr', 'input', 'source', 'embed', 'col', 'area', 'meta', 'link', 'track', 'param'];

/** Etiquetas cuyo texto no lee nadie. */
const SEO_OCULTAS = ['script', 'style'];

/**
 * El texto de un párrafo, comparable aunque WordPress lo pinte con otras comillas,
 * rayas o puntos suspensivos (wptexturize) o con otros espacios. En español,
 * wptexturize cambia las comillas rectas por latinas («»): todas cuentan como rectas.
 */
function seo_normalizar(string $texto): string
{
    $texto = strtr($texto, [
        "\u{00A0}" => ' ', "\u{2009}" => ' ', "\u{202F}" => ' ', "\u{2007}" => ' ',
        "\u{2018}" => "'", "\u{2019}" => "'", "\u{201A}" => "'", "\u{201B}" => "'", "\u{2032}" => "'",
        "\u{201C}" => '"', "\u{201D}" => '"', "\u{201E}" => '"', "\u{2033}" => '"',
        "\u{00AB}" => '"', "\u{00BB}" => '"', "\u{2039}" => "'", "\u{203A}" => "'",
        "\u{2026}" => '...', "\u{00D7}" => 'x',
    ]);
    $texto = str_replace(['---', '--', "\u{2014}", "\u{2013}"], '-', $texto);
    return trim((string) preg_replace('/\s+/u', ' ', $texto));
}

function seo_huella(string $texto): string
{
    return sha1(seo_normalizar($texto));
}

/**
 * Un trozo de HTML partido en etiquetas, comentarios y textos. Cada texto lleva lo que
 * se lee (entidades resueltas), dónde empieza dentro del texto legible (en bytes) y si
 * admite un enlace.
 */
function seo_trozos(string $html): array
{
    $partes = preg_split('~(<!--.*?-->|</?[a-zA-Z][^>]*>|<![^>]*>)~s', $html, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY);
    $trozos = [];
    $bloqueo = 0;
    $oculto = 0;
    $desde = 0;
    foreach ($partes ?: [] as $parte) {
        if (preg_match('~^<(/?)([a-zA-Z][a-zA-Z0-9-]*)~', $parte, $m)) {
            $nombre = strtolower($m[2]);
            $cierra = $m[1] === '/';
            $sin_cierre = in_array($nombre, SEO_VACIAS, true) || str_ends_with($parte, '/>');
            if (!$sin_cierre) {
                $paso = $cierra ? -1 : 1;
                if (in_array($nombre, SEO_BLOQUEADAS, true)) {
                    $bloqueo = max(0, $bloqueo + $paso);
                }
                if (in_array($nombre, SEO_OCULTAS, true)) {
                    $oculto = max(0, $oculto + $paso);
                }
            }
            $trozos[] = ['crudo' => $parte, 'texto' => null];
            continue;
        }
        if ($parte[0] === '<' && preg_match('~^<(!--|!)~', $parte)) {
            $trozos[] = ['crudo' => $parte, 'texto' => null];
            continue;
        }
        $texto = $oculto ? '' : html_entity_decode($parte, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $trozos[] = ['crudo' => $parte, 'texto' => $texto, 'desde' => $desde, 'enlazable' => $bloqueo === 0 && $oculto === 0];
        $desde += strlen($texto);
    }
    return $trozos;
}

/** Lo que lee el lector de un trozo de HTML, sin normalizar. */
function seo_texto(string $html): string
{
    return implode('', array_map(fn ($t) => (string) $t['texto'], seo_trozos($html)));
}

/**
 * Los párrafos y elementos de lista del HTML, en orden: dónde empieza su interior (en
 * bytes), cuánto mide, sus trozos, su texto legible y la huella de ese texto.
 */
function seo_bloques(string $html): array
{
    preg_match_all('~<(p|li)\b[^>]*>(.*?)</\1\s*>~is', $html, $encontrados, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
    $bloques = [];
    foreach ($encontrados as $m) {
        $interior = $m[2][0];
        if (preg_match('~<(?:p|li|ul|ol)\b~i', $interior)) {
            continue; // una lista dentro de otra: no se toca
        }
        $trozos = seo_trozos($interior);
        $texto = implode('', array_map(fn ($t) => (string) $t['texto'], $trozos));
        $bloques[] = ['desde' => $m[2][1], 'largo' => strlen($interior), 'trozos' => $trozos, 'texto' => $texto,
            'huella' => seo_huella($texto)];
    }
    return $bloques;
}

/** Dónde empieza (en bytes) cada mención del ancla como palabra entera. */
function seo_menciones(string $texto, string $ancla): array
{
    if ($ancla === '') {
        return [];
    }
    $patron = '~(?<![\p{L}\p{N}_])' . preg_quote($ancla, '~') . '(?![\p{L}\p{N}_])~u';
    if (!preg_match_all($patron, $texto, $m, PREG_OFFSET_CAPTURE)) {
        return [];
    }
    return array_map(fn ($x) => $x[1], $m[0]);
}

/** Una dirección de la casa: relativa, sin esquema ni caracteres raros. */
function seo_destino_valido(string $destino): bool
{
    return (bool) preg_match('~^/(?!/)[a-z0-9/_-]*$~', $destino);
}

/** Si el HTML ya enlaza ese destino, con dirección relativa o completa. */
function seo_ya_enlaza(string $html, string $destino): bool
{
    $ruta = rtrim($destino, '/');
    return (bool) preg_match('~\shref\s*=\s*(["\'])(?:https?://[^/"\']+)?' . preg_quote($ruta, '~') . '/?\1~i', $html);
}

/** El texto de un trozo, escrito otra vez como HTML. */
function seo_escribir(string $texto, bool $tal_cual): string
{
    return $tal_cual ? $texto : htmlspecialchars($texto, ENT_NOQUOTES | ENT_HTML5 | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Pone una anotación en el HTML. Devuelve ['html' => …] o ['error' => motivo].
 */
function seo_poner(string $html, array $anotacion): array
{
    $destino = (string) $anotacion['destino'];
    if (!seo_destino_valido($destino)) {
        return ['error' => 'destino no válido'];
    }
    if (seo_ya_enlaza($html, $destino)) {
        return ['error' => 'la noticia ya enlaza ese destino'];
    }
    $ancla = (string) $anotacion['ancla'];
    foreach (seo_bloques($html) as $bloque) {
        if ($bloque['huella'] !== $anotacion['huella']) {
            continue;
        }
        $menciones = seo_menciones($bloque['texto'], $ancla);
        $inicio = $menciones[(int) $anotacion['ocurrencia'] - 1] ?? null;
        if ($inicio === null) {
            return ['error' => 'la mención ya no está en el párrafo'];
        }
        $fin = $inicio + strlen($ancla);
        foreach ($bloque['trozos'] as $i => $trozo) {
            if ($trozo['texto'] === null || $trozo['desde'] > $inicio || $trozo['desde'] + strlen($trozo['texto']) < $fin) {
                continue;
            }
            if (!$trozo['enlazable']) {
                return ['error' => 'la mención está dentro de un enlace, un título o una cita'];
            }
            $texto = $trozo['texto'];
            $tal_cual = $texto === $trozo['crudo'];
            $a = $inicio - $trozo['desde'];
            $nuevo = seo_escribir(substr($texto, 0, $a), $tal_cual)
                . '<a href="' . htmlspecialchars($destino, ENT_QUOTES | ENT_HTML5, 'UTF-8') . '">'
                . seo_escribir(substr($texto, $a, strlen($ancla)), $tal_cual) . '</a>'
                . seo_escribir(substr($texto, $a + strlen($ancla)), $tal_cual);
            $trozos = $bloque['trozos'];
            $trozos[$i]['crudo'] = $nuevo;
            $interior = implode('', array_column($trozos, 'crudo'));
            return ['html' => substr_replace($html, $interior, $bloque['desde'], $bloque['largo'])];
        }
        return ['error' => 'la mención está partida entre dos etiquetas'];
    }
    return ['error' => 'el párrafo ha cambiado'];
}

/**
 * Pone las anotaciones que se puedan. Devuelve el HTML, los ids puestos y los fallidos
 * con su motivo. Si el texto legible cambiara, no se pone ninguna.
 */
function seo_aplicar(string $html, array $anotaciones): array
{
    $original = $html;
    $puestas = [];
    $fallidas = [];
    foreach ($anotaciones as $anotacion) {
        $resultado = seo_poner($html, $anotacion);
        if (isset($resultado['error'])) {
            $fallidas[$anotacion['id']] = $resultado['error'];
            continue;
        }
        $html = $resultado['html'];
        $puestas[] = $anotacion['id'];
    }
    if ($puestas && seo_texto($html) !== seo_texto($original)) {
        foreach ($puestas as $id) {
            $fallidas[$id] = 'cambiaría el texto que se lee';
        }
        return ['html' => $original, 'puestas' => [], 'fallidas' => $fallidas];
    }
    return ['html' => $html, 'puestas' => $puestas, 'fallidas' => $fallidas];
}

/** Los bytes que ocupan los primeros $caracteres caracteres del texto. */
function seo_bytes(string $texto, int $caracteres): int
{
    $letras = preg_split('//u', $texto, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    return strlen(implode('', array_slice($letras, 0, max(0, $caracteres))));
}

/**
 * Dónde cae en el HTML servido una propuesta del motor. El motor da el párrafo tal y
 * como lo leyó y la posición de la mención (en caracteres); aquí se busca el bloque con
 * ese texto y qué número de mención es. Devuelve huella, ocurrencia, número de bloque y
 * el texto legible del bloque, o ['error' => motivo] si no se puede poner tal cual.
 */
function seo_localizar(string $html, string $texto_parrafo, string $ancla, int $posicion): array
{
    $indice = array_search(seo_bytes($texto_parrafo, $posicion), seo_menciones($texto_parrafo, $ancla), true);
    if ($indice === false) {
        return ['error' => 'en esa posición no está el ancla'];
    }
    $buscado = seo_normalizar($texto_parrafo);
    foreach (seo_bloques($html) as $k => $bloque) {
        if (seo_normalizar($bloque['texto']) !== $buscado) {
            continue;
        }
        $prueba = seo_poner($html, ['huella' => $bloque['huella'], 'ancla' => $ancla, 'ocurrencia' => $indice + 1, 'destino' => '/prueba-de-colocacion/']);
        if (isset($prueba['error'])) {
            return $prueba;
        }
        return ['huella' => $bloque['huella'], 'ocurrencia' => $indice + 1, 'parrafo' => $k + 1, 'texto' => $bloque['texto']];
    }
    return ['error' => 'no se encuentra el párrafo en la noticia servida'];
}
