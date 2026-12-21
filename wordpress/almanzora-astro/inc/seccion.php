<?php
/**
 * Una sola sección por noticia (el director, 21-dic: «que no salgan en Cultura noticias que no
 * son de Cultura»; lo mismo con Agricultura y Turismo).
 *
 * La redacción marcaba varias casillas: las hermandades de Pulpí iban en Cultura y en Turismo,
 * dos de Lucía en Cultura y en Sucesos (en el texto sale la Consejería de Cultura), y cada una
 * salía en todos esos bloques de la portada. La sección «principal» de Rank Math no servía: la
 * de los detectores de metales tenía Cultura como principal.
 *
 * Ahora la sección se elige en el editor con un desplegable, «¿En qué sección va?» (seccion.js),
 * y las cinco casillas desaparecen de la lista de categorías del editor: así nadie marca dos
 * sin darse cuenta, y elegir una en el desplegable no borra a escondidas nada que el redactor
 * haya marcado a mano. Los pueblos y el resto de categorías siguen como siempre.
 *
 * Las noticias viejas no se tocan. La web (src/lib/cms/bloquesDePortada.ts) ya no pone en
 * ningún bloque de sección una noticia que esté en dos; sigue saliendo en «Noticias».
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/**
 * Las secciones con bloque propio en la portada, en el orden del desplegable. Son las de
 * src/data/categorias.ts que salen en el menú, sin «Noticias» ni las de banda propia
 * (scripts/probar-seccion-unica.mjs comprueba que no se separan).
 */
const SECCIONES_UNICAS = ['agricultura-cat', 'turismo-cat', 'sucesos-cat', 'cultura-cat', 'actividades-cat'];

/**
 * ¿Es la lista de casillas de categorías del editor de bloques? WordPress 7.2 la pide con
 * `_fields=id,name,parent` y `context=view` (DEFAULT_QUERY de wp-includes/js/dist/editor.js).
 * La web lee las categorías por dentro, sin usuario y con otros campos: a ella no le afecta.
 *
 * @param mixed $campos   El parámetro `_fields` tal y como llega.
 * @param mixed $contexto El parámetro `context`.
 */
function es_lista_del_editor($campos, $contexto, bool $puede_editar): bool
{
    if (!$puede_editar) {
        return false;
    }
    if (is_array($campos)) {
        $campos = implode(',', $campos);
    }
    if (!is_string($campos) || $campos === '') {
        return false;
    }
    if ($contexto !== null && $contexto !== 'view') {
        return false;
    }
    $pedidos = array_map('trim', explode(',', $campos));
    sort($pedidos);
    return $pedidos === ['id', 'name', 'parent'];
}

/**
 * Los argumentos de la consulta de categorías sin las secciones, sumadas a lo que ya se excluía.
 *
 * @param array<string, mixed> $args
 * @param int[]                $ids
 * @return array<string, mixed>
 */
function sin_secciones(array $args, array $ids): array
{
    if (!$ids) {
        return $args;
    }
    $previas = $args['exclude'] ?? [];
    if (is_string($previas)) {
        $previas = preg_split('/[\s,]+/', $previas, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    }
    $todas = array_map('intval', array_merge((array) $previas, $ids));
    $args['exclude'] = array_values(array_unique(array_filter($todas, fn (int $id): bool => $id > 0)));
    return $args;
}

/**
 * Las secciones que existen en el gestor, con su id y su nombre, en el orden del desplegable.
 *
 * @return array<int, array{id: int, nombre: string}>
 */
function secciones_unicas(): array
{
    $salida = [];
    foreach (SECCIONES_UNICAS as $slug) {
        $termino = get_term_by('slug', $slug, 'category');
        if ($termino instanceof \WP_Term) {
            $salida[] = ['id' => (int) $termino->term_id, 'nombre' => html_entity_decode($termino->name, ENT_QUOTES, 'UTF-8')];
        }
    }
    return $salida;
}

add_filter('rest_category_query', function (array $args, $request): array {
    if (!$request instanceof \WP_REST_Request) {
        return $args;
    }
    if (!es_lista_del_editor($request->get_param('_fields'), $request->get_param('context'), current_user_can('edit_posts'))) {
        return $args;
    }
    return sin_secciones($args, array_column(secciones_unicas(), 'id'));
}, 10, 2);

add_action('enqueue_block_editor_assets', function (): void {
    $pantalla = function_exists('get_current_screen') ? get_current_screen() : null;
    if (!$pantalla || $pantalla->post_type !== 'post') {
        return;
    }
    $secciones = secciones_unicas();
    if (!$secciones) {
        return;
    }
    $fichero = dirname(__DIR__) . '/seccion.js';
    wp_enqueue_script(
        'almanzora-seccion',
        plugins_url('seccion.js', dirname(__DIR__) . '/almanzora-astro.php'),
        ['wp-plugins', 'wp-editor', 'wp-components', 'wp-data', 'wp-element'],
        (string) filemtime($fichero),
        true
    );
    wp_add_inline_script(
        'almanzora-seccion',
        'window.almanzoraSecciones = ' . wp_json_encode([
            'secciones' => $secciones,
            'porDefecto' => (int) get_option('default_category'),
        ]) . ';',
        'before'
    );
});
