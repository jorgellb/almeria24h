<?php
/**
 * El correo sale por Resend: los avisos del formulario de contacto y los de
 * WordPress, como los cambios de contraseña de la redacción.
 *
 * Lo sigue enviando WP Mail SMTP, que con WPMS_ON toma estos valores y no los
 * de su pantalla (allí quedó la cuenta de Gmail de la web antigua). La clave es
 * la de Coolify, RESEND_API_KEY: sin ella no se define nada y el correo sigue
 * como estaba. El dominio está verificado en Resend (región de Irlanda) y sus
 * registros están en Cloudflare.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const CORREO_REMITENTE = 'web@actualidadalmanzora.es';
const CORREO_NOMBRE = 'Actualidad Almanzora';

/** Las constantes de WP Mail SMTP para mandar por el SMTP de Resend con esta clave. */
function ajustes_de_correo(string $clave): array
{
    return [
        'WPMS_ON' => true,
        'WPMS_MAILER' => 'smtp',
        'WPMS_SMTP_HOST' => 'smtp.resend.com',
        'WPMS_SMTP_PORT' => 465,
        'WPMS_SSL' => 'ssl',
        'WPMS_SMTP_AUTH' => true,
        'WPMS_SMTP_AUTOTLS' => true,
        'WPMS_SMTP_USER' => 'resend',
        'WPMS_SMTP_PASS' => $clave,
        'WPMS_MAIL_FROM' => CORREO_REMITENTE,
        'WPMS_MAIL_FROM_FORCE' => true,
        'WPMS_MAIL_FROM_NAME' => CORREO_NOMBRE,
        'WPMS_MAIL_FROM_NAME_FORCE' => true,
    ];
}

// Antes de que cargue WP Mail SMTP (va después por orden alfabético) y sin pisar wp-config.
(function (): void {
    $clave = trim((string) getenv('RESEND_API_KEY'));
    if ($clave === '' || defined('WPMS_ON')) {
        return;
    }
    foreach (ajustes_de_correo($clave) as $nombre => $valor) {
        if (!defined($nombre)) {
            define($nombre, $valor);
        }
    }
})();
