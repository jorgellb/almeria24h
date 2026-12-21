<?php
/**
 * Pruebas de inc/seccion.php sin necesitar WordPress: cuándo una lista de categorías es la
 * de las casillas del editor de bloques y cómo se le quitan las cinco secciones.
 * Lo lanza scripts/probar-seccion-unica.mjs.
 */

declare(strict_types=1);

namespace Almanzora\Astro;

\define('ABSPATH', '/');
// Lo mínimo de WordPress que el fichero llama al cargarse.
function add_action(...$argumentos): void {}
function add_filter(...$argumentos): void {}

require __DIR__ . '/../wordpress/almanzora-astro/inc/seccion.php';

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

// La lista de casillas del editor (WordPress 7.2: _fields=id,name,parent, context=view).
igual(es_lista_del_editor('id,name,parent', 'view', true), true, 'la del editor, con quien puede editar');
igual(es_lista_del_editor('parent, id,name', null, true), true, 'en otro orden y sin context');
igual(es_lista_del_editor(['id', 'name', 'parent'], 'view', true), true, 'pedida como lista');
igual(es_lista_del_editor('id,name,parent', 'view', false), false, 'sin usuario (la web por dentro, o un visitante)');
igual(es_lista_del_editor('id,name,slug,parent,count', 'view', true), false, 'la consulta de la web, aunque haya sesión');
igual(es_lista_del_editor(null, 'view', true), false, 'sin _fields (Entradas → Categorías, otras pantallas)');
igual(es_lista_del_editor('id,name,parent', 'edit', true), false, 'en contexto de edición');
igual(es_lista_del_editor('', 'view', true), false, 'vacío');

// Quitarle las secciones, sin perder lo que ya se excluía.
igual(sin_secciones(['hide_empty' => false], [9, 13]), ['hide_empty' => false, 'exclude' => [9, 13]], 'sin exclusiones previas');
igual(sin_secciones(['exclude' => []], [9]), ['exclude' => [9]], 'con la lista vacía que pone la API');
igual(sin_secciones(['exclude' => [5]], [9, 5]), ['exclude' => [5, 9]], 'sumando a lo que ya había, sin repetir');
igual(sin_secciones(['exclude' => '5,7'], [9]), ['exclude' => [5, 7, 9]], 'con lo previo en texto');
igual(sin_secciones(['hide_empty' => false], []), ['hide_empty' => false], 'sin secciones que quitar, igual');

// Las cinco secciones, en el orden del desplegable.
igual(SECCIONES_UNICAS, ['agricultura-cat', 'turismo-cat', 'sucesos-cat', 'cultura-cat', 'actividades-cat'], 'las cinco del director');

echo "$pruebas pruebas, $fallos fallos\n";
exit($fallos === 0 ? 0 : 1);
