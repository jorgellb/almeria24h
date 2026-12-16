<?php
/**
 * wp almanzora original desde
 *     Desde cuándo hay que traer del original (UTC), según la última vez.
 *
 * wp almanzora original aplicar [<fichero>] [--simular]
 *     Aplica un lote de wordpress/cms/traer-del-original.mjs (con «-» o sin
 *     fichero, de la entrada estándar). Todo va en una transacción: o entra el
 *     lote entero o nada. Con --simular se deshace al final y solo se cuenta.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

\WP_CLI::add_command('almanzora original', new class {
    public function desde(): void
    {
        \WP_CLI::line(original_desde());
    }

    public function aplicar(array $args, array $opciones): void
    {
        global $wpdb;
        $fuente = $args[0] ?? '-';
        $json = $fuente === '-' ? stream_get_contents(STDIN) : file_get_contents($fuente);
        $lote = json_decode((string) $json, true);
        if (!is_array($lote) || ($lote['version'] ?? 0) !== 1) {
            \WP_CLI::error('El lote no se entiende.');
        }
        $simular = !empty($opciones['simular']);
        $wpdb->query('START TRANSACTION');
        try {
            $resumen = aplicar_original($lote);
        } catch (\Throwable $error) {
            $wpdb->query('ROLLBACK');
            \WP_CLI::error('No se ha aplicado nada: ' . $error->getMessage());
        }
        $wpdb->query($simular ? 'ROLLBACK' : 'COMMIT');
        wp_cache_flush();
        \WP_CLI::line(wp_json_encode($resumen + ['simulado' => $simular], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }
});
