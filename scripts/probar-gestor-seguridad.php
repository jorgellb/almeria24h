<?php
/**
 * Pruebas de lo que protege el gestor sin necesitar WordPress: por dónde entra cada
 * petición (inc/acceso.php), la ubicación de los vídeos (inc/medios-video.php) y cuándo
 * se purga Cloudflare (inc/purga.php).
 * Lo lanza scripts/probar-gestor-seguridad.mjs.
 */

declare(strict_types=1);

namespace Almanzora\Astro;

\define('ABSPATH', '/');
// Lo mínimo de WordPress que esos ficheros llaman al cargarse.
function add_action(...$argumentos): void {}
function did_action(string $gancho): int { return 0; }
function wp_parse_url(string $url, int $parte = -1) { return parse_url($url, $parte); }

require __DIR__ . '/../wordpress/almanzora-astro/inc/acceso.php';
require __DIR__ . '/../wordpress/almanzora-astro/inc/medios-video.php';
require __DIR__ . '/../wordpress/almanzora-astro/inc/purga.php';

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

// Por dónde entra cada petición.
$con = ['equipo' => 'equipo.cloudflareaccess.com', 'aud' => 'abc'];
$sin = ['equipo' => '', 'aud' => ''];
$clave = str_repeat('k', 64);
$conClave = ['HTTP_X_ALMANZORA_CLAVE' => $clave];
foreach ([
    ['la web, por la red de Docker y con su clave', ['REMOTE_ADDR' => '10.0.1.1'] + $conClave, $con, 'dentro'],
    ['otro contenedor, por la red de Docker sin clave', ['REMOTE_ADDR' => '10.0.1.1'], $con, 'sin_clave'],
    ['otro contenedor con una clave falsa', ['REMOTE_ADDR' => '10.0.1.1', 'HTTP_X_ALMANZORA_CLAVE' => str_repeat('x', 64)], $con, 'sin_clave'],
    ['el cron, desde el propio contenedor', ['REMOTE_ADDR' => '127.0.0.1', 'ALMANZORA_BUCLE' => '1'], $con, 'dentro'],
    ['el propio contenedor tras la reescritura a index.php', ['REMOTE_ADDR' => '127.0.0.1', 'REDIRECT_ALMANZORA_BUCLE' => '1'], $con, 'dentro'],
    ['por IPv6 local', ['REMOTE_ADDR' => '::1', 'ALMANZORA_BUCLE' => '1'], $con, 'dentro'],
    ['un 127.0.0.1 sacado de X-Forwarded-For', ['REMOTE_ADDR' => '127.0.0.1'], $con, 'sin_clave'],
    ['un 127.0.0.1 sacado de X-Forwarded-For, con la clave', ['REMOTE_ADDR' => '127.0.0.1'] + $conClave, $con, 'dentro'],
    ['una cabecera que se hace pasar por la variable', ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_ALMANZORA_BUCLE' => '1'], $con, 'sin_clave'],
    ['IPv6 privada con la clave', ['REMOTE_ADDR' => 'fd00::5'] + $conClave, $con, 'dentro'],
    ['IPv6 privada sin clave', ['REMOTE_ADDR' => 'fd00::5'], $con, 'sin_clave'],
    ['una copia de trabajo sin datos de Access, con la clave', ['REMOTE_ADDR' => '172.18.0.4'] + $conClave, $sin, 'dentro'],
    ['sin CF-Ray desde internet', ['REMOTE_ADDR' => '8.8.8.8'], $con, 'fuera'],
    ['sin CF-Ray desde una IPv6 pública', ['REMOTE_ADDR' => '2001:ba0:273:2500::1'], $con, 'fuera'],
    ['sin CF-Ray y sin dirección', [], $con, 'fuera'],
    ['sin CF-Ray y dirección rota', ['REMOTE_ADDR' => 'no-es-ip'], $con, 'fuera'],
    ['de internet, con datos de Access', ['HTTP_CF_RAY' => 'x', 'REMOTE_ADDR' => '203.0.113.9'], $con, 'pase'],
    ['de internet aunque diga venir de dentro', ['HTTP_CF_RAY' => 'x', 'REMOTE_ADDR' => '10.0.1.1'], $con, 'pase'],
    ['de internet sin datos de Access', ['HTTP_CF_RAY' => 'x', 'REMOTE_ADDR' => '203.0.113.9'], $sin, 'sin_configurar'],
    ['de internet con medio dato', ['HTTP_CF_RAY' => 'x'], ['equipo' => 'e', 'aud' => ''], 'sin_configurar'],
] as [$que, $servidor, $acceso, $esperado]) {
    igual(como_entra($servidor, $acceso, $clave), $esperado, $que);
}
// Sin clave configurada en el gestor (o corta), nadie de dentro pasa por la clave.
igual(como_entra(['REMOTE_ADDR' => '10.0.1.1', 'HTTP_X_ALMANZORA_CLAVE' => ''], $con, ''), 'sin_clave', 'sin clave en el gestor');
igual(como_entra(['REMOTE_ADDR' => '10.0.1.1', 'HTTP_X_ALMANZORA_CLAVE' => 'corta'], $con, 'corta'), 'sin_clave', 'clave corta');

// Cuándo se purga Cloudflare y qué se le pide.
igual(hay_que_purgar('draft', 'publish', 'post'), true, 'noticia retirada a borrador');
igual(hay_que_purgar('trash', 'publish', 'podcast'), true, 'informativo a la papelera');
igual(hay_que_purgar('private', 'publish', 'page'), true, 'página hecha privada');
igual(hay_que_purgar('publish', 'publish', 'post'), false, 'guardar una noticia publicada');
igual(hay_que_purgar('publish', 'draft', 'post'), false, 'publicar un borrador');
igual(hay_que_purgar('draft', 'publish', 'attachment'), false, 'un medio');
igual(hay_que_purgar('draft', 'publish', 'nav_menu_item'), false, 'un elemento de menú');
igual(hay_que_purgar('', 'publish', 'post'), true, 'borrada del todo sin pasar por la papelera (26-dic)');
igual(hay_que_purgar('', 'trash', 'post'), false, 'borrada desde la papelera: ya se purgó al tirarla');
igual(se_cierra_con_clave('publish', '', 'publish', 'secreta', 'post'), true, 'ponerle contraseña a una publicada (26-dic)');
igual(se_cierra_con_clave('publish', 'una', 'publish', 'otra', 'post'), false, 'cambiarle la contraseña');
igual(se_cierra_con_clave('publish', 'una', 'publish', '', 'post'), false, 'quitarle la contraseña');
igual(se_cierra_con_clave('draft', '', 'publish', 'secreta', 'post'), false, 'publicarla ya con contraseña');
igual(se_cierra_con_clave('publish', '', 'publish', 'secreta', 'attachment'), false, 'un medio con contraseña');
igual(purga_fallida_reciente(0, 1000), false, 'sin fallos no hay aviso');
igual(purga_fallida_reciente(1000, 2000), true, 'el fallo de hoy se avisa');
igual(purga_fallida_reciente(1000, 1000 + 8 * 86400), false, 'a la semana el aviso se quita solo');
igual(purga_por_host('https://www.actualidadalmanzora.es'), ['hosts' => ['www.actualidadalmanzora.es']], 'purga por host del frente');
igual(purga_por_host('https://WWW.Actualidadalmanzora.es/'), ['hosts' => ['www.actualidadalmanzora.es']], 'host en minúsculas');
igual(purga_por_host(''), null, 'sin frente no se purga');
igual(purga_por_host('no es una dirección'), null, 'frente roto');

// Una acción en bloque (20 noticias a la papelera) pide UNA purga al terminar, no 20 llamadas
// a Cloudflare seguidas que hacen esperar al editor y gastan el cupo de purgas (20-dic).
igual(apuntar_retirada(5), true, 'la primera retirada de la petición avisa para purgar al terminar');
igual(apuntar_retirada(7), false, 'la segunda ya no');
igual(apuntar_retirada(5), false, 'la misma dos veces tampoco');
igual(retiradas_apuntadas(), [5, 7], 'se purga por las dos, sin repetir');
igual(motivo_de_retiradas([5]), 'retirada de 5', 'motivo de una');
igual(motivo_de_retiradas([5, 7]), 'retiradas de 2 (5, 7)', 'motivo de varias');
igual(motivo_de_retiradas(range(1, 8)), 'retiradas de 8 (1, 2, 3, 4, 5…)', 'motivo de muchas, recortado');

// La ubicación en texto.
igual(sin_ubicacion('loc +37.2228-001.8170+005.123/ fin', $n), 'loc +00.0000-000.0000+000.000/ fin', 'ISO 6709 con altura');
igual($n, 1, 'una ubicación');
igual(sin_ubicacion('+37.2228-001.8170/'), '+00.0000-000.0000/', 'ISO 6709 sin altura');
igual(sin_ubicacion('1.920x1.080 a 30/60 fps +12 -3'), '1.920x1.080 a 30/60 fps +12 -3', 'otros números no se tocan');

/** Una caja MP4: tamaño, tipo y contenido. */
function caja(string $tipo, string $contenido): string
{
    return pack('N', 8 + strlen($contenido)) . $tipo . $contenido;
}

$dir = sys_get_temp_dir() . '/probar-video-' . getmypid();
mkdir($dir);
$ubicacion = '+37.2228-001.8170+005.123/';
// En la imagen puede haber cualquier cosa, también algo que parezca una ubicación: no se toca.
$imagen = random_bytes(5000) . $ubicacion . random_bytes(3000);
$clave = caja('keys', "\0\0\0\0\0\0\0\1" . caja('mdta', 'com.apple.quicktime.location.ISO6709'));
$valor = caja('ilst', caja("\0\0\0\1", caja('data', "\0\0\0\1\0\0\0\0" . $ubicacion)));
$moov = caja('moov', caja('mvhd', str_repeat("\0", 100)) . caja('udta', caja("\xA9xyz", "\0\x1a\x15\xc7" . $ubicacion)) . caja('meta', "\0\0\0\0" . $clave . $valor));
$ftyp = caja('ftyp', 'isom' . "\0\0\2\0" . 'isomiso2mp41');

// MOV del iPhone: moov al final, mdat con tamaño de 64 bits.
$mdat = pack('N', 1) . 'mdat' . pack('J', 16 + strlen($imagen)) . $imagen;
$ruta = "$dir/iphone.mov";
file_put_contents($ruta, $ftyp . $mdat . $moov);
$antes = filesize($ruta);
igual(quitar_ubicacion_de_video($ruta), 'limpio', 'MOV con ubicación: limpio');
$despues = file_get_contents($ruta);
igual(strlen($despues), $antes, 'mide lo mismo');
igual(substr($despues, 0, strlen($ftyp . $mdat)), $ftyp . $mdat, 'la imagen no se toca');
igual(substr_count($despues, '+00.0000-000.0000+000.000/'), 2, 'las dos ubicaciones, a cero');
igual(substr_count(substr($despues, strlen($ftyp . $mdat)), '37.2228'), 0, 'ninguna ubicación en moov');
igual(quitar_ubicacion_de_video($ruta), 'limpio', 'una segunda pasada');
igual(file_get_contents($ruta), $despues, 'no cambia nada');
igual(hay_ubicacion(substr($despues, strlen($ftyp . $mdat))), false, 'la 0,0 no cuenta como ubicación');
igual(hay_ubicacion('x' . $ubicacion), true, 'la de verdad, sí');

// MP4 de Android, moov delante, sin ubicación.
$ruta = "$dir/android.mp4";
$limpio = $ftyp . caja('moov', caja('mvhd', str_repeat("\0", 100))) . caja('mdat', $imagen);
file_put_contents($ruta, $limpio);
igual(quitar_ubicacion_de_video($ruta), 'limpio', 'MP4 sin ubicación: limpio');
igual(file_get_contents($ruta), $limpio, 'y sin cambios');

// Lo que no es MP4/MOV.
file_put_contents("$dir/otro.webm", "\x1A\x45\xDF\xA3" . random_bytes(500));
igual(quitar_ubicacion_de_video("$dir/otro.webm"), 'sin_caja', 'WebM: no hay caja que mirar');
file_put_contents("$dir/sin-moov.mp4", $ftyp . caja('mdat', $imagen));
igual(quitar_ubicacion_de_video("$dir/sin-moov.mp4"), 'sin_caja', 'MP4 a medias: sin moov');
igual(quitar_ubicacion_de_video("$dir/no-existe.mp4"), 'error', 'un fichero que no está');

array_map('unlink', glob("$dir/*"));
rmdir($dir);
echo "$pruebas pruebas, $fallos fallos\n";
exit($fallos === 0 ? 0 : 1);
