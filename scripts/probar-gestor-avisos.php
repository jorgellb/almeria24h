<?php
/**
 * Pruebas del aviso a los buscadores (inc/indexnow.php) sin necesitar WordPress:
 * qué cambios de una pieza se avisan, con qué direcciones y qué se manda a IndexNow.
 * Lo lanza scripts/probar-gestor-avisos.mjs.
 */

declare(strict_types=1);

namespace Almanzora\Astro;

\define('ABSPATH', '/');
// Lo mínimo de WordPress que el fichero llama al cargarse.
function add_action(...$argumentos): void {}
function wp_parse_url(string $url, int $parte = -1) { return parse_url($url, $parte); }

require __DIR__ . '/../wordpress/almanzora-astro/inc/indexnow.php';

$fallos = 0;
$pruebas = 0;
function igual($visto, $esperado, string $que): void
{
    global $fallos, $pruebas;
    $pruebas++;
    if ($visto !== $esperado) {
        $fallos++;
        fwrite(STDERR, "FALLA: $que\n  visto:    " . var_export($visto, true) . "\n  esperado: " . var_export($esperado, true) . "\n");
    }
}

$publicada = ['estado' => 'publish', 'ruta' => '/vera-feria/', 'huella' => 'a'];
$borrador = ['estado' => 'draft', 'ruta' => '/vera-feria/', 'huella' => 'a'];

// Qué cambios se avisan.
igual(indexnow_rutas('post', null, $publicada), ['/vera-feria/'], 'noticia nueva publicada de una vez');
igual(indexnow_rutas('post', $borrador, $publicada), ['/vera-feria/'], 'borrador que se publica');
igual(indexnow_rutas('post', ['estado' => 'future'] + $publicada, $publicada), ['/vera-feria/'], 'programada que sale');
igual(indexnow_rutas('post', $publicada, $borrador), ['/vera-feria/'], 'publicada que se retira (Bing debe verla desaparecer)');
igual(indexnow_rutas('post', $publicada, ['estado' => 'trash', 'ruta' => '/vera-feria__trashed/', 'huella' => 'a']), ['/vera-feria/'], 'a la papelera: la dirección de antes');
igual(indexnow_rutas('post', $publicada, $publicada), [], 'guardar sin cambiar nada (o solo el orden)');
igual(indexnow_rutas('post', $publicada, ['huella' => 'b'] + $publicada), ['/vera-feria/'], 'corrección del texto o del titular');
igual(indexnow_rutas('post', $publicada, ['ruta' => '/vera-feria-2026/'] + $publicada), ['/vera-feria-2026/', '/vera-feria/'], 'cambio de dirección: la nueva y la vieja');
igual(indexnow_rutas('post', $borrador, ['huella' => 'b'] + $borrador), [], 'un borrador que se guarda');
igual(indexnow_rutas('post', null, $borrador), [], 'un borrador nuevo');
igual(indexnow_rutas('podcast', $borrador, ['ruta' => '/podcast/informativo-18-12-2026'] + $publicada), ['/podcast/informativo-18-12-2026'], 'informativo publicado');
igual(indexnow_rutas('page', null, ['ruta' => '/marau-9-aniversario/'] + $publicada), ['/marau-9-aniversario/'], 'página publicada');
igual(indexnow_rutas('attachment', null, $publicada), [], 'un medio');
igual(indexnow_rutas('nav_menu_item', null, $publicada), [], 'un elemento de menú');
igual(indexnow_rutas('aa_edicion', null, $publicada), [], 'un tipo que la web no enseña');
igual(indexnow_rutas('post', null, ['ruta' => '/?p=123'] + $publicada), [], 'sin dirección bonita no se avisa');
igual(indexnow_rutas('post', null, ['ruta' => ''] + $publicada), [], 'sin dirección');
igual(indexnow_rutas('post', null, ['ruta' => 'https://otra.web/x/'] + $publicada), [], 'una dirección entera no es una ruta');

// La ruta de la web a partir del enlace del gestor.
igual(indexnow_ruta_publica('post', 'https://cms.actualidadalmanzora.es/vera-feria/'), '/vera-feria/', 'noticia: con barra final, como su canónico');
igual(indexnow_ruta_publica('page', 'https://cms.actualidadalmanzora.es/feria-de-cuevas/'), '/feria-de-cuevas/', 'página: igual');
igual(indexnow_ruta_publica('podcast', 'https://cms.actualidadalmanzora.es/podcast/informativo-18-12-2026/'), '/podcast/informativo-18-12-2026', 'informativo: sin barra final, como su canónico');
igual(indexnow_ruta_publica('post', 'https://cms.actualidadalmanzora.es/?p=123'), null, 'enlace feo de un borrador');
igual(indexnow_ruta_publica('post', ''), null, 'sin enlace');

// Lo que se manda a IndexNow.
$clave = INDEXNOW_CLAVE;
igual(preg_match('/^[0-9a-f]{32}$/', $clave), 1, 'la clave tiene la forma que pide IndexNow');
igual(indexnow_cuerpo('https://www.actualidadalmanzora.es', ['/vera-feria/', '/podcast/x']), [
    'host' => 'www.actualidadalmanzora.es',
    'key' => $clave,
    'keyLocation' => "https://www.actualidadalmanzora.es/$clave.txt",
    'urlList' => ['https://www.actualidadalmanzora.es/vera-feria/', 'https://www.actualidadalmanzora.es/podcast/x'],
], 'el cuerpo, con las direcciones de la web (www) y no las del gestor');
igual(indexnow_cuerpo('https://www.actualidadalmanzora.es', ['/a/', '/a/']), [
    'host' => 'www.actualidadalmanzora.es',
    'key' => $clave,
    'keyLocation' => "https://www.actualidadalmanzora.es/$clave.txt",
    'urlList' => ['https://www.actualidadalmanzora.es/a/'],
], 'sin repetidas');
igual(indexnow_cuerpo('', ['/a/']), null, 'sin dirección de la web no se avisa');
igual(indexnow_cuerpo('http://www.actualidadalmanzora.es', ['/a/']), null, 'solo https');
igual(indexnow_cuerpo('https://www.actualidadalmanzora.es', []), null, 'sin rutas no se avisa');
igual(indexnow_cuerpo('https://www.actualidadalmanzora.es', ['/?p=1']), null, 'solo rutas limpias');

// Qué respuestas de IndexNow son buenas: 200 recibido, 202 recibido y clave por comprobar.
igual(indexnow_respuesta_buena(200), true, '200');
igual(indexnow_respuesta_buena(202), true, '202');
igual(indexnow_respuesta_buena(403), false, '403 clave no válida');
igual(indexnow_respuesta_buena(422), false, '422 direcciones de otro sitio');
igual(indexnow_respuesta_buena(429), false, '429 demasiadas');
igual(indexnow_respuesta_buena(0), false, 'sin respuesta');

echo "$pruebas pruebas, $fallos fallos\n";
exit($fallos === 0 ? 0 : 1);
