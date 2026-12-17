<?php
/**
 * El candado de Cloudflare Access, comprobado también aquí.
 *
 * Access pide un código por correo antes de dejar pasar a cms, menos en lo que
 * tiene que ser público: los archivos subidos, las descargas del podcast y el
 * robots. Pero decide por cómo está escrita la dirección, y WordPress la entiende
 * a su manera: el 17-dic-2026, recién puesto, `/wp-content/uploads/..;/..;/wp-login.php`
 * abría la página de acceso y `/podcast-download/1/x.mp3?rest_route=…`, la API
 * entera. Así que WordPress no se fía de la ruta: todo lo que llega de internet
 * trae el pase firmado por Cloudflare o no pasa de aquí.
 *
 * Qué es «de internet»: lo que trae la cabecera CF-Ray. El cortafuegos solo deja
 * entrar a Cloudflare, y Cloudflare la pone siempre. La web (que lee la API por
 * dentro del servidor), el cron y el túnel SSH no la llevan.
 *
 * Los datos de Access están en la opción `almanzora_acceso` (`equipo` y `aud`).
 * Sin ella no se comprueba nada, para que una copia de trabajo no se quede fuera.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const OPCION_ACCESO = 'almanzora_acceso';
const OPCION_LLAVES_ACCESO = 'almanzora_acceso_llaves';

function de_base64url(string $texto): string
{
    return (string) base64_decode(strtr($texto, '-_', '+/'));
}

/** Si el pase (JWT) lo firmó Cloudflare para este gestor y sigue en vigor. `$llave` da la clave pública de un `kid`. */
function pase_valido(string $jwt, string $equipo, string $aud, callable $llave, int $ahora): bool
{
    $trozos = explode('.', $jwt);
    if (count($trozos) !== 3) {
        return false;
    }
    $cabecera = json_decode(de_base64url($trozos[0]), true);
    $datos = json_decode(de_base64url($trozos[1]), true);
    if (!is_array($cabecera) || !is_array($datos) || ($cabecera['alg'] ?? '') !== 'RS256' || !is_string($cabecera['kid'] ?? null)) {
        return false;
    }
    $publica = $llave($cabecera['kid']);
    if (!$publica || openssl_verify("$trozos[0].$trozos[1]", de_base64url($trozos[2]), $publica, OPENSSL_ALGO_SHA256) !== 1) {
        return false;
    }
    return ($datos['iss'] ?? '') === "https://$equipo"
        && in_array($aud, (array) ($datos['aud'] ?? []), true)
        && (int) ($datos['exp'] ?? 0) > $ahora
        && (int) ($datos['nbf'] ?? 0) <= $ahora + 60;
}

/**
 * La clave pública de Cloudflare con ese `kid`. Cloudflare las cambia cada seis
 * semanas, así que una desconocida se va a buscar; como mucho una vez por minuto,
 * para que nadie nos tenga pidiéndolas con pases inventados.
 */
function llave_de_acceso(string $equipo, string $kid): ?string
{
    $guardadas = (array) get_option(OPCION_LLAVES_ACCESO, []);
    $llaves = (array) ($guardadas['llaves'] ?? []);
    if (isset($llaves[$kid]) || time() - (int) ($guardadas['pedidas'] ?? 0) < 60) {
        return $llaves[$kid] ?? null;
    }
    $respuesta = wp_remote_get("https://$equipo/cdn-cgi/access/certs", ['timeout' => 5]);
    $certificados = json_decode(wp_remote_retrieve_body($respuesta), true)['public_certs'] ?? null;
    if (is_array($certificados) && $certificados) {
        $llaves = array_column($certificados, 'cert', 'kid');
    }
    update_option(OPCION_LLAVES_ACCESO, ['pedidas' => time(), 'llaves' => $llaves]);
    return $llaves[$kid] ?? null;
}

add_action('plugins_loaded', function (): void {
    $acceso = (array) get_option(OPCION_ACCESO, []);
    if (!isset($_SERVER['HTTP_CF_RAY']) || empty($acceso['equipo']) || empty($acceso['aud'])) {
        return;
    }
    $pase = (string) ($_SERVER['HTTP_CF_ACCESS_JWT_ASSERTION'] ?? '');
    $llave = fn (string $kid): ?string => llave_de_acceso($acceso['equipo'], $kid);
    if ($pase !== '' && pase_valido($pase, $acceso['equipo'], $acceso['aud'], $llave, time())) {
        return;
    }
    $ruta = explode('?', (string) ($_SERVER['REQUEST_URI'] ?? ''), 2)[0];
    $lectura = in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD'], true);
    $portada = ($_SERVER['SCRIPT_NAME'] ?? '') === '/index.php';
    if ($lectura && $portada && ($ruta === '/robots.txt' || preg_match('#^/podcast-download/\d+/[^/]+/?$#', $ruta))) {
        // Públicas, pero solo para lo suyo: sin parámetros no hay `rest_route` que valga.
        // `ref` dice de dónde viene la escucha (feed, reproductor o descarga).
        $_GET = array_intersect_key($_GET, ['ref' => true]);
        $_POST = [];
        $_REQUEST = $_GET;
        return;
    }
    // Un archivo que no existe acaba en WordPress: se dice que no está, y ya.
    $archivo = str_starts_with($ruta, '/wp-content/uploads/');
    status_header($archivo ? 404 : 403);
    nocache_headers();
    header('Content-Type: text/plain; charset=utf-8');
    exit($archivo ? 'No encontrado' : 'Entra por https://' . ($_SERVER['HTTP_HOST'] ?? '') . '/wp-admin/ con el código que llega a tu correo.');
}, -10000);
