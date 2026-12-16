<?php
/**
 * El recuadro «Entrevista» del editor: quién habla y qué es (17-dic).
 *
 * La web enseña en cada entrevista el nombre y el cargo de la persona
 * entrevistada (src/lib/entrevistas.ts). Los escribe la redacción aquí, solo
 * en las noticias de la categoría Entrevista.
 *
 * - Los campos empiezan por `almanzora_`: así traer-del-original no los borra
 *   cuando pone al día una pieza desde la web de siempre (inc/original.php).
 * - El recuadro de la web de siempre («entrevistado portada», «entrevistado
 *   texto») se deja de enseñar en el editor, porque con los dos a la vista
 *   nadie sabría cuál rellenar. Su dato no se toca: si el campo nuevo está
 *   vacío, la API y el propio campo lo usan de respaldo.
 * - Todo vive en código: la base de cms no se toca.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const GRUPO_ENTREVISTA = 'group_almanzora_entrevista';
/** El recuadro «entrevista» que trajo la web de siempre. */
const GRUPO_ENTREVISTA_VIEJO = 'group_67d1c75971d61';

add_action('acf/include_fields', function () {
    if (!function_exists('acf_add_local_field_group')) {
        return;
    }
    acf_add_local_field_group([
        'key' => GRUPO_ENTREVISTA,
        'title' => 'Entrevista',
        'fields' => [
            [
                'key' => 'field_almanzora_entrevistado',
                'name' => 'almanzora_entrevistado',
                'label' => 'Entrevistado',
                'type' => 'text',
                'instructions' => 'Nombre de la persona entrevistada, tal como debe salir en la web. Ejemplo: Rodrigo Valero.',
                'maxlength' => 80,
            ],
            [
                'key' => 'field_almanzora_entrevistado_cargo',
                'name' => 'almanzora_entrevistado_cargo',
                'label' => 'Cargo',
                'type' => 'text',
                'instructions' => 'Qué es o qué hace, en pocas palabras. Ejemplo: Fotógrafo.',
                'maxlength' => 120,
            ],
        ],
        'location' => [[
            ['param' => 'post_type', 'operator' => '==', 'value' => 'post'],
            ['param' => 'post_category', 'operator' => '==', 'value' => 'category:entrevista-cat'],
        ]],
        'position' => 'normal',
        'style' => 'default',
        'menu_order' => 0,
        'active' => true,
    ]);
});

// El recuadro viejo fuera del editor. En «Campos personalizados» sigue: allí se gestiona.
add_filter('acf/load_field_groups', function ($grupos) {
    if (!is_array($grupos)) {
        return $grupos;
    }
    $pantalla = function_exists('get_current_screen') ? get_current_screen() : null;
    if ($pantalla && $pantalla->post_type === 'acf-field-group') {
        return $grupos;
    }
    return array_values(array_filter($grupos, fn ($g) => ($g['key'] ?? '') !== GRUPO_ENTREVISTA_VIEJO));
});

// Con el campo nuevo vacío, el editor enseña el nombre que trajo la web de siempre.
add_filter('acf/load_value/name=almanzora_entrevistado', function ($valor, $post_id) {
    if (is_string($valor) && trim($valor) !== '') {
        return $valor;
    }
    return is_numeric($post_id) ? (string) get_post_meta((int) $post_id, 'entrevistado', true) : $valor;
}, 10, 2);
