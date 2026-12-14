<?php
/**
 * wp almanzora portal exportar|importar: el portal (ajustes, vídeos y
 * publicidad) en JSON. Sirve para traer lo configurado en el Astro con
 * Postgres (`wordpress/cms/portal-desde-postgres.sql`) y para conservar el
 * portal si el día D se vuelve a importar la base.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

\WP_CLI::add_command('almanzora portal', new class {
    /**
     * Escribe en la salida el portal guardado, en JSON.
     */
    public function exportar(): void
    {
        \WP_CLI::line(wp_json_encode(exportar_portal(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    /**
     * Guarda un portal en JSON.
     *
     * ## OPTIONS
     *
     * <fichero>
     * : Fichero JSON, o - para leerlo de la entrada estándar.
     */
    public function importar(array $args): void
    {
        $texto = $args[0] === '-' ? stream_get_contents(STDIN) : @file_get_contents($args[0]);
        $datos = is_string($texto) ? json_decode($texto, true) : null;
        if (!is_array($datos)) {
            \WP_CLI::error('No se pudo leer un JSON con el portal.');
        }
        $r = importar_portal($datos);
        \WP_CLI::line(sprintf('ajustes %d, vídeos %d, campañas %d, errores: %s',
            $r['ajustes'], $r['videos'], $r['campanas'], $r['errores'] ? implode(' | ', $r['errores']) : 'ninguno'));
    }
});
