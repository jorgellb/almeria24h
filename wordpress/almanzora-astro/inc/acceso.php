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
 * dentro del servidor), el cron y el túnel SSH no la llevan, y llegan desde una
 * dirección privada (la que deja mod_remoteip). Sin CF-Ray y desde una dirección
 * pública no se entra: no debería ocurrir nunca, y si ocurre (un puerto abierto
 * por error) mejor cerrado. wp-cli no pasa por aquí.
 *
 * Los datos de Access salen de ALMANZORA_ACCESO_EQUIPO y ALMANZORA_ACCESO_AUD
 * (compose del gestor) o, si no están, de la opción `almanzora_acceso` (`equipo`
 * y `aud`). Sin ninguno de los dos, lo que llega de internet se queda fuera (503)
 * en vez de entrar sin candado: así una base importada sin la opción no lo apaga.
 * Lo de dentro sigue entrando, para que una copia de trabajo funcione.
 *
 * Va lo primero de todo: un plugin «obligatorio» (mu-plugins/000-almanzora-acceso.php,
 * lo escribe wordpress/cms/desplegar.sh) carga este fichero antes que ningún plugin.
 * Si ese cargador falta, el plugin lo carga y el candado corre al empezar los plugins.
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
 * para que nadie nos tenga pidiéndolas con pases inventados. Las conocidas se
 * vuelven a pedir una vez al día.
 */
function llave_de_acceso(string $equipo, string $kid): ?string
{
    $guardadas = (array) get_option(OPCION_LLAVES_ACCESO, []);
    $llaves = (array) ($guardadas['llaves'] ?? []);
    $edad = time() - (int) ($guardadas['pedidas'] ?? 0);
    // Una conocida vale un día: si Cloudflare retira una llave, deja de valer como mucho al día siguiente.
    if ((isset($llaves[$kid]) && $edad < DAY_IN_SECONDS) || $edad < 60) {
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

/** Equipo y aud de Access: primero el entorno, luego la opción. Vacíos si no hay. */
function datos_de_acceso(): array
{
    $opcion = (array) get_option(OPCION_ACCESO, []);
    return [
        'equipo' => (string) (getenv('ALMANZORA_ACCESO_EQUIPO') ?: ($opcion['equipo'] ?? '')),
        'aud' => (string) (getenv('ALMANZORA_ACCESO_AUD') ?: ($opcion['aud'] ?? '')),
    ];
}

/** Una dirección privada, de bucle local o reservada: la red de Docker, el propio contenedor. */
function ip_de_dentro(string $ip): bool
{
    return filter_var($ip, FILTER_VALIDATE_IP) !== false
        && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) === false;
}

/** El propio contenedor: la tarea de wp-cron, las comprobaciones de salud y de despliegue. */
function ip_de_bucle(string $ip): bool
{
    return $ip === '::1' || str_starts_with($ip, '127.');
}

/*
  Por dentro (la red de Docker) todas las peticiones llegan a Apache con la misma
  dirección, la de la pasarela de Traefik: por la red no se distingue a la web de
  cualquier otro contenedor del servidor. Por eso la web se identifica con su clave
  (ALMANZORA_CLAVE, la de la web hacia aquí) y, sin ella, una petición de dentro no
  pasa (auditoría del 18-dic, hallazgo 6): 403 y una línea en el registro. Con
  MODO_CLAVE_INTERNA en «avisar» pasaría igual y solo quedaría apuntada (así estuvo
  unos minutos el 18-dic, para ver que no faltaba en ningún sitio).
*/
const MODO_CLAVE_INTERNA = 'exigir';
const LARGO_MINIMO_CLAVE_INTERNA = 32;

function clave_interna_valida(array $servidor, string $clave): bool
{
    $dada = (string) ($servidor['HTTP_X_ALMANZORA_CLAVE'] ?? '');
    return strlen($clave) >= LARGO_MINIMO_CLAVE_INTERNA && $dada !== '' && hash_equals($clave, $dada);
}

/**
 * Qué hacer con una petición, sin mirar el pase: `dentro` (pasa sin más), `pase`
 * (tiene que traer el pase de Access), `sin_configurar` (de internet y sin datos de
 * Access: 503), `fuera` (sin CF-Ray desde una dirección pública: 403) o `sin_clave`
 * (de la red de Docker sin la clave de la web).
 */
function como_entra(array $servidor, array $acceso, string $clave_interna = ''): string
{
    if (!isset($servidor['HTTP_CF_RAY'])) {
        $ip = (string) ($servidor['REMOTE_ADDR'] ?? '');
        // Del propio contenedor de verdad: Apache lo marca mirando la conexión, no
        // X-Forwarded-For (SetEnvIfExpr en zz-almanzora-audios.conf). Tras la reescritura
        // de WordPress a index.php la variable llega con el prefijo REDIRECT_.
        $bucle = ($servidor['ALMANZORA_BUCLE'] ?? $servidor['REDIRECT_ALMANZORA_BUCLE'] ?? '') === '1';
        if ($bucle && ip_de_bucle($ip)) {
            return 'dentro';
        }
        if (!ip_de_dentro($ip)) {
            return 'fuera';
        }
        return clave_interna_valida($servidor, $clave_interna) ? 'dentro' : 'sin_clave';
    }
    return $acceso['equipo'] === '' || $acceso['aud'] === '' ? 'sin_configurar' : 'pase';
}

function candado(): void
{
    static $hecho = false;
    if ($hecho || PHP_SAPI === 'cli') {
        return;
    }
    $hecho = true;
    $acceso = datos_de_acceso();
    $como = como_entra($_SERVER, $acceso, (string) getenv('ALMANZORA_CLAVE'));
    if ($como === 'dentro') {
        return;
    }
    if ($como === 'sin_clave') {
        $ruta = explode('?', (string) ($_SERVER['REQUEST_URI'] ?? ''), 2)[0];
        error_log(sprintf('[almanzora candado] petición de dentro sin la clave de la web: %s %s', preg_replace('/[^A-Z]/', '', (string) ($_SERVER['REQUEST_METHOD'] ?? '')), substr(preg_replace('/[^\x21-\x7e]/', '', $ruta), 0, 200)));
        if (MODO_CLAVE_INTERNA !== 'exigir') {
            return;
        }
        $como = 'fuera';
    }
    if ($como === 'pase') {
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
    }
    status_header($como === 'fuera' ? 403 : 503);
    nocache_headers();
    header('Content-Type: text/plain; charset=utf-8');
    exit($como === 'fuera' ? 'Prohibido' : 'El gestor no está disponible ahora mismo.');
}

// Desde el cargador obligatorio, antes de los plugins; si no, al empezar los plugins.
add_action(did_action('muplugins_loaded') ? 'plugins_loaded' : 'muplugins_loaded', __NAMESPACE__ . '\candado', -10000);
