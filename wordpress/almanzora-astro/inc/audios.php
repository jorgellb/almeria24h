<?php
/**
 * Los audios se oyen y se miden desde la web pública, que está en otro dominio.
 *
 * El reproductor de la web (src/components/ReproductorAudio.astro) pasa el
 * sonido por un analizador para pintar las barras. Si el audio llega de otro
 * dominio sin permiso (CORS), el navegador le da silencio y no se oye nada:
 * pasó el 15-dic con todos los audios, que la web pide a cms.
 *
 * Los ficheros de audio los sirve Apache con el permiso (wordpress/cms/compose.yaml).
 * Aquí se da en la descarga de los episodios, `/podcast-download/<id>/<nombre>.mp3`
 * de Seriously Simple Podcasting: cuenta la escucha y redirige al MP3, y el
 * navegador exige el permiso también en esa redirección. Va antes que el plugin,
 * que atiende la descarga en el mismo gancho con prioridad 1.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

add_action('wp', function (): void {
    if (function_exists('ssp_is_podcast_download') && ssp_is_podcast_download()) {
        header('Access-Control-Allow-Origin: *');
    }
}, 0);
