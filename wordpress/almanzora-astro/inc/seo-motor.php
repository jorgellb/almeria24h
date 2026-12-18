<?php
/**
 * El motor permanente (fase 10 del plan SEO, 18-dic).
 *
 * El motor de propuestas corre en el servidor, fuera de WordPress, cada media hora:
 * si se ha publicado o cambiado alguna noticia desde la última vez, vuelve a leer el
 * archivo y deja las propuestas nuevas en «Enlaces SEO», sin decidir. Cada noche hace
 * la pasada completa aunque no haya nada nuevo. Nada llega a la web sin que alguien
 * lo apruebe en el panel.
 *
 * Aquí solo está lo que le toca a WordPress:
 *  - la cola: al publicar una noticia, o al cambiar una ya publicada, se apunta;
 *  - el resumen de la última pasada, que el motor deja y el panel enseña.
 *
 * El motor habla con WordPress por WP-CLI dentro del servidor (`wp almanzora seo cola`
 * y `wp almanzora seo salud`): no hay ninguna dirección nueva abierta.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const SEO_OPCION_COLA = 'almanzora_seo_cola';
const SEO_OPCION_SALUD = 'almanzora_seo_salud';
/** Más de esto en la cola no tiene sentido: el motor recalcula todo de una vez. */
const SEO_COLA_MAXIMO = 500;

/** La cola: noticia => cuándo se apuntó (UTC, Y-m-d H:i:s). */
function seo_cola(): array
{
    $cola = get_option(SEO_OPCION_COLA, []);
    return is_array($cola) ? $cola : [];
}

function seo_encolar(int $id): void
{
    $cola = seo_cola();
    $cola[$id] = seo_ahora();
    if (count($cola) > SEO_COLA_MAXIMO) {
        $cola = array_slice($cola, -SEO_COLA_MAXIMO, null, true);
    }
    update_option(SEO_OPCION_COLA, $cola, false);
}

/** Saca de la cola lo que el motor ya leyó (lo apuntado después se queda para la próxima). */
function seo_desencolar(array $hasta): int
{
    $cola = seo_cola();
    $quitadas = 0;
    foreach ($hasta as $id => $cuando) {
        if (isset($cola[$id]) && $cola[$id] <= $cuando) {
            unset($cola[$id]);
            $quitadas++;
        }
    }
    update_option(SEO_OPCION_COLA, $cola, false);
    return $quitadas;
}

// Una noticia que se publica entra en la cola.
add_action('transition_post_status', function ($nuevo, $viejo, $post) {
    if ($post instanceof \WP_Post && $post->post_type === 'post' && $nuevo === 'publish' && $viejo !== 'publish') {
        seo_encolar((int) $post->ID);
    }
}, 20, 3);

// Una publicada que cambia de texto o de titular, también (sus menciones pueden ser otras).
add_action('post_updated', function ($id, $despues, $antes) {
    if ($despues->post_type === 'post' && $antes->post_status === 'publish' && $despues->post_status === 'publish'
        && ($antes->post_content !== $despues->post_content || $antes->post_title !== $despues->post_title)) {
        seo_encolar((int) $id);
    }
}, 20, 3);

/**
 * El resumen que deja el motor tras cada pasada. Solo números y fechas: se guarda lo que
 * se reconoce y nada más.
 */
function seo_guardar_salud(array $datos): array
{
    $enteros = ['noticias', 'en_cola', 'propuestas_nuevas', 'descartadas', 'huerfanas', 'sin_ningun_entrante',
        'enlaces_rotos', 'canibalizacion', 'duracion'];
    $salud = ['cuando' => seo_ahora(), 'modo' => ($datos['modo'] ?? '') === 'noche' ? 'noche' : 'cola'];
    foreach ($enteros as $clave) {
        if (isset($datos[$clave]) && is_numeric($datos[$clave])) {
            $salud[$clave] = max(0, (int) $datos[$clave]);
        }
    }
    update_option(SEO_OPCION_SALUD, $salud, false);
    return $salud;
}

function seo_salud(): array
{
    $salud = get_option(SEO_OPCION_SALUD, []);
    return is_array($salud) ? $salud : [];
}

/** Una línea para el panel con la última pasada del motor. */
function seo_pintar_salud(): void
{
    $salud = seo_salud();
    $cola = count(seo_cola());
    if (!$salud) {
        echo '<p class="aa-seo-motor">El motor todavía no ha pasado' . ($cola ? esc_html(sprintf(' (%d noticias esperando).', $cola)) : '.') . '</p>';
        return;
    }
    $cuando = get_date_from_gmt($salud['cuando'], 'j M, H:i');
    $partes = [sprintf('Última pasada del motor: %s', $cuando)];
    if (isset($salud['propuestas_nuevas'])) {
        $partes[] = sprintf(_n('%d propuesta nueva', '%d propuestas nuevas', $salud['propuestas_nuevas']), $salud['propuestas_nuevas']);
    }
    if (isset($salud['sin_ningun_entrante'])) {
        $partes[] = sprintf('%d noticias a las que no llega ningún enlace desde otra', $salud['sin_ningun_entrante']);
    }
    if (!empty($salud['enlaces_rotos'])) {
        $partes[] = sprintf(_n('%d enlace roto en el texto de las noticias', '%d enlaces rotos en el texto de las noticias', $salud['enlaces_rotos']), $salud['enlaces_rotos']);
    }
    if ($cola) {
        $partes[] = sprintf(_n('%d noticia esperando la próxima pasada', '%d noticias esperando la próxima pasada', $cola), $cola);
    }
    echo '<p class="aa-seo-motor" title="Pasa cada media hora si hay noticias nuevas o cambiadas, y cada noche entera">'
        . esc_html(implode(' · ', $partes)) . '.</p>';
}
