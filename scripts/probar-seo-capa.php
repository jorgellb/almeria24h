<?php
/**
 * Pruebas de la capa de enlaces del módulo «SEO Inteligente» (inc/seo-capa.php).
 * Son funciones puras: se prueban sin WordPress. Lo lanza scripts/probar-seo-capa.mjs.
 */

declare(strict_types=1);

namespace Almanzora\Astro;

\define('ABSPATH', '/'); // global: la cabecera del fichero sale si no está
require __DIR__ . '/../wordpress/almanzora-astro/inc/seo-capa.php';

$fallos = 0;
$pruebas = 0;
function ok(bool $condicion, string $que): void
{
    global $fallos, $pruebas;
    $pruebas++;
    if (!$condicion) {
        $fallos++;
        fwrite(STDERR, "FALLA: $que\n");
    }
}
function igual($visto, $esperado, string $que): void
{
    ok($visto === $esperado, $que . "\n  visto:    " . var_export($visto, true) . "\n  esperado: " . var_export($esperado, true));
}

/** Una anotación con lo mínimo, sacando la huella del párrafo que se le da. */
function anotacion(int $id, string $parrafo, string $ancla, int $ocurrencia, string $destino): array
{
    return ['id' => $id, 'huella' => seo_huella($parrafo), 'ancla' => $ancla, 'ocurrencia' => $ocurrencia, 'destino' => $destino];
}

// --- Normalizar: lo que cambia wptexturize al pintar no cambia la huella ---
igual(seo_normalizar("dijo \u{201C}hola\u{201D} \u{2013} ya\u{2026}  y\u{00A0}más"), 'dijo "hola" - ya... y más', 'comillas, raya, puntos y espacios');
igual(seo_normalizar("el 'sí' -- y el --- no"), "el 'sí' - y el - no", 'dobles guiones de la redacción');
igual(seo_normalizar("dijo \u{00AB}hola\u{00BB} y \u{2039}ya\u{203A}"), 'dijo "hola" y \'ya\'', 'comillas latinas: wptexturize en español las pone en lugar de las rectas');
igual(seo_huella('el cierre de "condena anticipada"'), seo_huella("el cierre de \u{00AB}condena anticipada\u{00BB}"), 'el motor lee rectas y la web pinta latinas');
igual(seo_huella('Dijo "hola" -- ya...'), seo_huella("Dijo \u{201C}hola\u{201D} \u{2013} ya\u{2026}"), 'misma huella antes y después de pintar');

// --- Bloques: párrafos y elementos de lista, con su texto legible ---
$html = '<h2>Vera</h2><p class="x">Uno &amp; <strong>dos</strong></p><ul><li>tres</li><li>cuatro<ul><li>cinco</li></ul></li></ul><figure><figcaption>pie</figcaption></figure>';
$textos = array_column(seo_bloques($html), 'texto');
igual($textos, ['Uno & dos', 'tres'], 'solo p y li sin listas dentro; entidades leídas');

// --- Poner un enlace sin tocar nada más ---
$p = 'El pleno de Vera aprobó ayer el presupuesto de Vera para 2027.';
$html = "<!-- wp:paragraph -->\n<p>$p</p>\n<!-- /wp:paragraph -->\n<p>Otro párrafo.</p>";
$r = seo_aplicar($html, [anotacion(7, $p, 'Vera', 1, '/seccion/vera')]);
igual($r['html'], "<!-- wp:paragraph -->\n<p>El pleno de <a href=\"/seccion/vera\">Vera</a> aprobó ayer el presupuesto de Vera para 2027.</p>\n<!-- /wp:paragraph -->\n<p>Otro párrafo.</p>", 'enlace en la primera mención; lo demás, byte a byte igual');
igual($r['puestas'], [7], 'anotación puesta');
igual(seo_texto($r['html']), seo_texto($html), 'texto legible idéntico');

$r = seo_aplicar($html, [anotacion(8, $p, 'Vera', 2, '/seccion/vera')]);
ok(str_contains($r['html'], 'presupuesto de <a href="/seccion/vera">Vera</a> para'), 'la segunda mención cuando se pide la segunda');
ok(str_contains($r['html'], 'pleno de Vera aprobó'), 'la primera queda como estaba');

// --- Límites de palabra: «Veratenses» no es «Vera» ---
$p = 'Los veratenses y Veratur no son Vera.';
$r = seo_aplicar("<p>$p</p>", [anotacion(1, $p, 'Vera', 1, '/seccion/vera')]);
igual($r['html'], '<p>Los veratenses y Veratur no son <a href="/seccion/vera">Vera</a>.</p>', 'solo la palabra entera');

// --- Lo que no se enlaza nunca ---
$p = 'Según Vera, el <a href="/x/">plan de Vera</a> sigue.';
$html = "<p>$p</p>";
$r = seo_aplicar($html, [anotacion(1, seo_texto($html), 'Vera', 2, '/seccion/vera')]);
igual($r['html'], $html, 'una mención dentro de otro enlace no se toca');
ok(isset($r['fallidas'][1]), 'y queda como fallida');

$html = '<p>La consejera de <strong>Mojácar</strong> y el <cite>Diario de Mojácar</cite> hablaron de Garrucha y Mojácar.</p>';
$texto = seo_texto($html);
$r = seo_aplicar($html, [anotacion(1, $texto, 'Diario de Mojácar', 1, '/seccion/mojacar')]);
ok(isset($r['fallidas'][1]), 'dentro de <cite> no se enlaza');
$r = seo_aplicar($html, [anotacion(2, $texto, 'Mojácar', 1, '/seccion/mojacar')]);
ok(str_contains($r['html'], '<strong><a href="/seccion/mojacar">Mojácar</a></strong>'), 'dentro de <strong> sí, sin romper la negrita');

$html = '<p>El hospital La <em>Inmaculada</em> amplía.</p>';
$r = seo_aplicar($html, [anotacion(1, seo_texto($html), 'La Inmaculada', 1, '/hospital/')]);
igual($r['html'], $html, 'una mención partida entre etiquetas no se toca');
ok(isset($r['fallidas'][1]), 'y queda como fallida');

// --- Entidades en el texto del párrafo ---
$html = '<p>Turre &amp; Bédar firman con el &#8220;Ayuntamiento de Turre&#8221; hoy.</p>';
$r = seo_aplicar($html, [anotacion(1, seo_texto($html), 'Bédar', 1, '/seccion/bedar')]);
igual(seo_texto($r['html']), seo_texto($html), 'con entidades, el texto legible no cambia');
ok(str_contains($r['html'], '<a href="/seccion/bedar">Bédar</a>'), 'enlace puesto con entidades alrededor');
ok(str_contains($r['html'], 'Turre &amp; '), 'el & sigue escapado');

// --- El párrafo ha cambiado: no se pone y se avisa ---
$r = seo_aplicar('<p>El pleno de Vera aprobó ayer otra cosa.</p>', [anotacion(3, 'El pleno de Vera aprobó ayer el presupuesto.', 'Vera', 1, '/seccion/vera')]);
igual($r['puestas'], [], 'con el párrafo cambiado no se pone');
igual(array_keys($r['fallidas']), [3], 'y queda como fallida');

// --- Varias en el mismo párrafo, y el destino ya enlazado ---
$p = 'Antas y Bédar comparten con Vera la depuradora.';
$r = seo_aplicar("<p>$p</p>", [anotacion(1, $p, 'Antas', 1, '/seccion/antas'), anotacion(2, $p, 'Vera', 1, '/seccion/vera')]);
igual($r['html'], '<p><a href="/seccion/antas">Antas</a> y Bédar comparten con <a href="/seccion/vera">Vera</a> la depuradora.</p>', 'dos enlaces en un párrafo');
$html = "<p>$p</p><p>Más en <a href=\"https://www.actualidadalmanzora.es/seccion/vera\">la sección</a>.</p>";
$r = seo_aplicar($html, [anotacion(1, $p, 'Vera', 1, '/seccion/vera')]);
igual($r['html'], $html, 'si la redacción ya enlaza ese destino, no se repite');

// --- Destinos que no son de la casa ---
foreach (['https://otra.web/', 'javascript:alert(1)', '//otra.web/x', '/con espacio/', '/"x'] as $malo) {
    $r = seo_aplicar("<p>$p</p>", [anotacion(1, $p, 'Antas', 1, $malo)]);
    igual($r['html'], "<p>$p</p>", "destino rechazado: $malo");
}

// --- Localizar una propuesta del motor en el HTML servido ---
$motor = 'El consejero visitó Huércal-Overa y después "Vera" -- dos veces en Vera.';
$servido = '<p>Entradilla.</p><p>El consejero visitó Huércal-Overa y después &#8220;Vera&#8221; &#8211; dos veces en Vera.</p>';
$posicion = 67; // la segunda «Vera», contada en caracteres (la «é» es uno)
igual(substr($motor, strlen(implode('', array_slice(preg_split('//u', $motor, -1, PREG_SPLIT_NO_EMPTY), 0, $posicion))), 4), 'Vera', 'la posición de la prueba es la segunda Vera');
$l = seo_localizar($servido, $motor, 'Vera', $posicion);
igual($l['ocurrencia'] ?? null, 2, 'es la segunda mención');
igual($l['parrafo'] ?? null, 2, 'en el segundo bloque');
$r = seo_aplicar($servido, [['id' => 1, 'huella' => $l['huella'], 'ancla' => 'Vera', 'ocurrencia' => $l['ocurrencia'], 'destino' => '/seccion/vera']]);
ok(str_contains($r['html'], 'dos veces en <a href="/seccion/vera">Vera</a>.'), 'lo localizado se pone donde dijo el motor');
ok(isset(seo_localizar($servido, 'Un párrafo que no está.', 'Vera', 0)['error']), 'párrafo que no está: error');
ok(isset(seo_localizar($servido, $motor, 'Vera', 5)['error']), 'posición que no es la mención: error');

// --- La huella de la anotación se calcula con el texto legible del bloque ---
$html = '<p>Hola <br>mundo</p>';
igual(seo_bloques($html)[0]['huella'], seo_huella('Hola mundo'), 'br no cuenta');

echo "$pruebas pruebas, $fallos fallos\n";
exit($fallos ? 1 : 0);
