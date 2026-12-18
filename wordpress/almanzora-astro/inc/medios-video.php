<?php
/**
 * La ubicación de los vídeos y audios del móvil (MP4, MOV, 3GP, M4A).
 *
 * El móvil guarda dónde se grabó dentro de la caja `moov` del fichero, como texto
 * ISO 6709 («+37.2228-001.8170+005.123/»): en la caja `©xyz` (Android, QuickTime) o
 * como valor de la clave com.apple.quicktime.location.ISO6709 (iPhone). Se cambian
 * sus cifras por ceros en el propio fichero, con la misma longitud y sin mover nada
 * más: la imagen y el sonido no se tocan. Funciones puras, sin WordPress: las
 * prueba scripts/probar-gestor-seguridad.php y las usa inc/medios.php al subir.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** Latitud de 2 cifras, longitud de 3, altura opcional y la barra final. */
const PATRON_ISO6709 = '#[+-]\d{2}(?:\.\d+)?[+-]\d{3}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?/#';
/** Una caja `moov` mayor no es de un vídeo de móvil: no se lee entera. */
const MAX_MOOV = 128 * 1024 * 1024;

/** Dónde empieza y cuánto mide la caja `moov` del fichero abierto; null si no es MP4/MOV o no la tiene. */
function caja_moov($fichero): ?array
{
    $total = (int) (fstat($fichero)['size'] ?? 0);
    for ($donde = 0; $donde + 8 <= $total;) {
        $cabecera = (string) stream_get_contents($fichero, 16, $donde);
        if (strlen($cabecera) < 8) {
            return null;
        }
        $largo = unpack('N', $cabecera)[1];
        $tipo = substr($cabecera, 4, 4);
        $propia = 8;
        if ($largo === 1) {
            if (strlen($cabecera) < 16) {
                return null;
            }
            $largo = unpack('J', $cabecera, 8)[1];
            $propia = 16;
        } elseif ($largo === 0) {
            $largo = $total - $donde; // Llega hasta el final del fichero.
        }
        if ($largo < $propia || !preg_match('/^[\x20-\x7E\xA9]{4}$/', $tipo)) {
            return null; // No es una caja: no es un fichero de este tipo.
        }
        if ($tipo === 'moov') {
            return [$donde, min($largo, $total - $donde)];
        }
        $donde += $largo;
    }
    return null;
}

/** Si queda alguna ubicación que no sea la 0,0 de una ya limpiada. */
function hay_ubicacion(string $datos): bool
{
    preg_match_all(PATRON_ISO6709, $datos, $halladas);
    return (bool) array_filter($halladas[0], fn ($una) => preg_match('/[1-9]/', $una));
}

/** Las mismas cifras, en ceros: la ubicación pasa a ser 0,0 y el fichero mide lo mismo. */
function sin_ubicacion(string $datos, ?int &$cuantas = null): string
{
    return (string) preg_replace_callback(PATRON_ISO6709, fn ($m) => preg_replace('/\d/', '0', $m[0]), $datos, -1, $cuantas);
}

/**
 * Quita la ubicación del vídeo o audio de esa ruta. Devuelve 'sin_caja' si no es
 * un MP4/MOV (no hay nada que mirar), 'limpio' si no tenía o ya no tiene, y
 * 'error' si no se ha podido comprobar o quitar.
 */
function quitar_ubicacion_de_video(string $ruta): string
{
    $fichero = @fopen($ruta, 'r+b');
    if ($fichero === false) {
        return 'error';
    }
    try {
        $moov = caja_moov($fichero);
        if ($moov === null) {
            return 'sin_caja';
        }
        [$desde, $largo] = $moov;
        if ($largo > MAX_MOOV) {
            return 'error';
        }
        $datos = (string) stream_get_contents($fichero, $largo, $desde);
        if (strlen($datos) !== $largo) {
            return 'error';
        }
        if (!hay_ubicacion($datos)) {
            return 'limpio';
        }
        $limpios = sin_ubicacion($datos);
        if (fseek($fichero, $desde) !== 0 || fwrite($fichero, $limpios) !== $largo || !fflush($fichero)) {
            return 'error';
        }
        // Se vuelve a leer del disco: lo que cuenta es lo que ha quedado escrito.
        $datos = (string) stream_get_contents($fichero, $largo, $desde);
        return hay_ubicacion($datos) ? 'error' : 'limpio';
    } finally {
        fclose($fichero);
    }
}
