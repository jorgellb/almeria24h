<?php
/**
 * wp almanzora seo: carga las propuestas del motor de enlaces y cuenta cómo están.
 *
 *   wp almanzora seo importar < propuestas.json          (prueba: no guarda nada)
 *   wp almanzora seo importar --guardar < propuestas.json
 *   wp almanzora seo estado
 *   wp almanzora seo alt-proponer --ids=1,2          (propuestas de ALT, sin guardar)
 *   wp almanzora seo alt-guardar --lote=L < revisadas.json
 *   wp almanzora seo cola [--sacar < cola.json]      (el motor permanente, fase 10)
 *   wp almanzora seo salud < resumen.json
 *
 * Las propuestas entran como «propuesta»: no sale ningún enlace en la web hasta que la
 * redacción las aprueba en el panel (Almanzora → Enlaces SEO).
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

\WP_CLI::add_command('almanzora seo', new class {
    /**
     * Carga las propuestas del motor (un JSON por la entrada estándar).
     *
     * Cada una se busca en la noticia tal y como la sirve hoy la API: el párrafo por su
     * texto y la mención por su posición. Las que no se pueden poner tal cual, o llevan
     * a algo que no está publicado, no entran y se cuentan con su motivo.
     *
     * ## OPTIONS
     *
     * [--guardar]
     * : Guarda las que valen. Sin esto no se toca nada.
     *
     * [--origen=<origen>]
     * : Nombre de la tanda. Por defecto, motor-AAAAMMDD.
     *
     * [--sustituir]
     * : Pone al día lo que está sin decidir: las propuestas del motor en estado «propuesta»
     * y fuera de un grupo que esta tanda ya no trae se descartan, y las que trae en otra
     * mención se cargan de nuevo. Lo aprobado, rechazado, retirado o agrupado no se toca.
     *
     * [--version-motor=<version>]
     * : Versión del motor que hizo las propuestas.
     * ---
     * default: 1
     * ---
     */
    public function importar(array $args, array $opciones): void
    {
        $guardar = !empty($opciones['guardar']);
        $origen = (string) ($opciones['origen'] ?? 'motor-' . gmdate('Ymd'));
        $propuestas = json_decode((string) stream_get_contents(STDIN), true);
        if (!is_array($propuestas)) {
            \WP_CLI::error('La entrada no es una lista JSON de propuestas.');
        }
        $servidos = [];
        $cuenta = [];
        $ejemplos = [];
        $claves = []; // «noticia|destino» => «huella|ocurrencia» de lo que trae esta tanda
        if (!empty($opciones['sustituir'])) {
            foreach ($propuestas as $p) {
                $this->cargar($p, $origen, (string) $opciones['version-motor'], false, $servidos, $claves);
            }
            $this->descartar_sobrantes($claves, $origen, $guardar);
        }
        foreach ($propuestas as $p) {
            $motivo = $this->cargar($p, $origen, (string) $opciones['version-motor'], $guardar, $servidos, $claves);
            $cuenta[$motivo] = ($cuenta[$motivo] ?? 0) + 1;
            if ($motivo !== 'entra' && count($ejemplos[$motivo] ?? []) < 3) {
                $ejemplos[$motivo][] = sprintf('%d «%s» → %s', $p['origen'] ?? 0, $p['ancla'] ?? '', $p['destino_url'] ?? '');
            }
        }
        arsort($cuenta);
        foreach ($cuenta as $motivo => $n) {
            \WP_CLI::line(sprintf('%5d  %s', $n, $motivo));
            foreach ($ejemplos[$motivo] ?? [] as $ejemplo) {
                \WP_CLI::line('         p. ej. ' . $ejemplo);
            }
        }
        \WP_CLI::line(($guardar ? 'Guardadas como «propuesta»' : 'Prueba: nada guardado') . " (tanda $origen).");
    }

    /**
     * Con --sustituir: quita lo que sigue sin decidir y esta tanda ya no trae igual. Se borra
     * la fila (era solo una propuesta) y queda apuntado en el historial con su motivo.
     */
    private function descartar_sobrantes(array $claves, string $origen, bool $guardar): void
    {
        global $wpdb;
        $filas = $wpdb->get_results('SELECT * FROM ' . seo_tabla() . " WHERE estado = 'propuesta' AND grupo = '' AND origen LIKE 'motor-%'");
        $cuenta = ['ya no la trae' => 0, 'la trae en otra mención' => 0];
        foreach ($filas as $fila) {
            $nueva = $claves[$fila->noticia . '|' . $fila->destino] ?? null;
            if ($nueva === $fila->huella . '|' . $fila->ocurrencia) {
                continue;
            }
            $motivo = $nueva === null ? 'ya no la trae' : 'la trae en otra mención';
            $cuenta[$motivo]++;
            if ($guardar && $wpdb->delete(seo_tabla(), ['id' => (int) $fila->id, 'estado' => 'propuesta']) === 1) {
                seo_apuntar($fila, 'descartar', 'propuesta', '', $origen, "El motor $motivo", 0);
            }
        }
        seo_olvidar_activas();
        foreach ($cuenta as $motivo => $n) {
            \WP_CLI::line(sprintf('%5d  sin decidir que esta tanda %s: %s', $n, $motivo, $guardar ? 'descartadas' : 'se descartarían'));
        }
    }

    /** Una propuesta: «entra» o el motivo por el que no. */
    private function cargar(array $p, string $origen, string $version, bool $guardar, array &$servidos, array &$claves): string
    {
        global $wpdb;
        $noticia = (int) ($p['origen'] ?? 0);
        if (seo_ruta_de_noticia($noticia) === null) {
            return 'la noticia de origen no está publicada';
        }
        $tipo = (string) ($p['tipo_destino'] ?? '');
        if ($tipo === 'hub_municipio') {
            $destino = (string) preg_replace('~^https?://[^/]+~', '', (string) ($p['destino_url'] ?? ''));
            if (!preg_match('~^/seccion/([a-z0-9-]+)$~', $destino, $m) || !get_term_by('slug', $m[1], 'category')) {
                return 'la sección de destino no existe';
            }
            $destino_id = null;
        } else {
            $destino_id = (int) ($p['destino_id'] ?? 0);
            $destino = seo_ruta_de_noticia($destino_id);
            if ($destino === null) {
                return 'la noticia de destino no está publicada';
            }
            if ($destino_id === $noticia) {
                return 'se enlaza a sí misma';
            }
        }
        $servidos[$noticia] ??= seo_html_servido($noticia);
        $html = $servidos[$noticia];
        if ($html === null) {
            return 'no se pudo leer la noticia servida';
        }
        if (seo_ya_enlaza($html, $destino)) {
            return 'la noticia ya enlaza ese destino';
        }
        $lugar = seo_localizar($html, (string) ($p['texto_parrafo'] ?? ''), (string) ($p['ancla'] ?? ''), (int) ($p['posicion'] ?? -1));
        if (isset($lugar['error'])) {
            return $lugar['error'];
        }
        $claves[$noticia . '|' . $destino] = $lugar['huella'] . '|' . $lugar['ocurrencia'];
        $ya = $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . seo_tabla() . ' WHERE noticia = %d AND destino = %s', $noticia, $destino));
        if ($ya) {
            return 'ya estaba cargada';
        }
        if (!$guardar) {
            return 'entra';
        }
        $ahora = seo_ahora();
        $fila = [
            'noticia' => $noticia,
            'tipo' => 'enlace',
            'parrafo' => (int) $lugar['parrafo'],
            'huella' => $lugar['huella'],
            'texto_parrafo' => trim($lugar['texto']), // tal y como lo lee el lector: es lo que enseña el panel
            'ancla' => (string) $p['ancla'],
            'ocurrencia' => (int) $lugar['ocurrencia'],
            'destino' => $destino,
            'destino_id' => $destino_id,
            'destino_tipo' => $tipo,
            'destino_titulo' => $destino_id ? get_the_title($destino_id) : (string) ($p['destino_titulo'] ?? ''),
            'entidad' => (string) ($p['entidad'] ?? ''),
            'tipo_entidad' => (string) ($p['tipo_entidad'] ?? ''),
            'puntuacion' => (float) ($p['puntuacion'] ?? 0),
            'desglose' => wp_json_encode($p['desglose'] ?? new \stdClass()),
            'confianza' => (string) ($p['confianza'] ?? ''),
            'motivo' => (string) ($p['motivo'] ?? ''),
            'estado' => 'propuesta',
            'origen' => $origen,
            'version_motor' => $version,
            'creado' => $ahora,
            'actualizado' => $ahora,
        ];
        if (!$wpdb->insert(seo_tabla(), $fila)) {
            return 'error al guardar: ' . $wpdb->last_error;
        }
        seo_apuntar((object) ['id' => $wpdb->insert_id, 'noticia' => $noticia], 'importar', '', 'propuesta', $origen, '', 0);
        return 'entra';
    }

    /**
     * Junta unas anotaciones en un grupo de revisión (p. ej. el piloto), que el panel
     * enseña aparte con su progreso. No cambia su estado.
     *
     * ## OPTIONS
     *
     * <grupo>
     * : Nombre del grupo: minúsculas, cifras y guiones.
     *
     * --ids=<ids>
     * : Números de anotación separados por comas.
     */
    public function agrupar(array $args, array $opciones): void
    {
        global $wpdb;
        $grupo = (string) $args[0];
        if (!preg_match('~^[a-z0-9-]{1,40}$~', $grupo)) {
            \WP_CLI::error('El grupo solo lleva minúsculas, cifras y guiones.');
        }
        $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string) $opciones['ids'])))));
        $hechas = 0;
        foreach ($ids as $id) {
            $fila = seo_fila($id);
            if (!$fila || $fila->grupo === $grupo) {
                continue;
            }
            if ($wpdb->update(seo_tabla(), ['grupo' => $grupo], ['id' => $id]) === 1) {
                seo_apuntar($fila, 'agrupar', $fila->estado, $fila->estado, $grupo, $fila->grupo !== '' ? "antes en {$fila->grupo}" : '', 0);
                $hechas++;
            }
        }
        \WP_CLI::line(sprintf('%d de %d anotaciones en el grupo %s.', $hechas, count($ids), $grupo));
    }

    /**
     * Propone el ALT de la foto principal de cada noticia (fase 7). NO GUARDA NADA:
     * escribe una línea JSON por noticia para revisarla antes de guardarla.
     *
     * ## OPTIONS
     *
     * --ids=<ids>
     * : Números de noticia separados por comas.
     *
     * [--pausa=<segundos>]
     * : Espera entre fotos, para no agotar el cupo de los modelos gratuitos.
     * ---
     * default: 3
     * ---
     */
    public function alt_proponer(array $args, array $opciones): void
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string) $opciones['ids'])))));
        $pausa = max(0, (int) $opciones['pausa']);
        foreach ($ids as $n => $noticia) {
            $adjunto = (int) get_post_thumbnail_id($noticia);
            $fila = ['noticia' => $noticia, 'adjunto' => $adjunto];
            if (!$adjunto || get_post_status($noticia) !== 'publish') {
                \WP_CLI::line(wp_json_encode($fila + ['error' => 'sin foto principal o sin publicar'], JSON_UNESCAPED_UNICODE));
                continue;
            }
            $titular = wp_strip_all_tags((string) get_post_field('post_title', $noticia));
            $hecho = describir_foto($adjunto, $titular);
            $fila += [
                'titular' => $titular,
                'alt_adjunto' => (string) get_post_meta($adjunto, '_wp_attachment_image_alt', true),
                'pie' => wp_strip_all_tags((string) get_post_field('post_excerpt', $adjunto)),
                'alt_noticia' => (string) get_post_meta($noticia, '_almanzora_alt_destacada', true),
                'fichero' => (string) get_post_meta($adjunto, '_wp_attached_file', true),
            ];
            $fila += is_wp_error($hecho) ? ['error' => $hecho->get_error_message()] : ['alt' => $hecho['alt']];
            \WP_CLI::line(wp_json_encode($fila, JSON_UNESCAPED_UNICODE));
            if ($pausa && $n < count($ids) - 1) {
                sleep($pausa);
            }
        }
    }

    /**
     * Guarda los ALT revisados de la foto principal (fase 7): un JSON por la entrada
     * estándar, lista de {"noticia": N, "alt": "..."}. Va en la meta de la noticia
     * `_almanzora_alt_destacada`, que la web usa antes que el ALT del adjunto; el
     * adjunto no se toca. Un ALT vacío borra el de la noticia.
     *
     * ## OPTIONS
     *
     * --lote=<lote>
     * : Nombre del lote, para poder deshacerlo.
     *
     * [--guardar]
     * : Sin esto solo cuenta.
     */
    public function alt_guardar(array $args, array $opciones): void
    {
        $lote = (string) $opciones['lote'];
        if (!preg_match('~^[a-z0-9-]{1,60}$~', $lote)) {
            \WP_CLI::error('El lote solo lleva minúsculas, cifras y guiones.');
        }
        $filas = json_decode((string) file_get_contents('php://stdin'), true);
        if (!is_array($filas)) {
            \WP_CLI::error('Se esperaba una lista JSON por la entrada estándar.');
        }
        $guardar = !empty($opciones['guardar']);
        $cuenta = ['guardadas' => 0, 'borradas' => 0, 'iguales' => 0, 'no valen' => 0];
        foreach ($filas as $fila) {
            $noticia = (int) ($fila['noticia'] ?? 0);
            $alt = trim(sanitize_text_field((string) ($fila['alt'] ?? '')));
            if (!$noticia || get_post_type($noticia) !== 'post' || mb_strlen($alt) > 200) {
                $cuenta['no valen']++;
                continue;
            }
            $antes = (string) get_post_meta($noticia, '_almanzora_alt_destacada', true);
            if ($antes === $alt) {
                $cuenta['iguales']++;
                continue;
            }
            if ($guardar) {
                if ($alt === '') {
                    delete_post_meta($noticia, '_almanzora_alt_destacada');
                    delete_post_meta($noticia, '_almanzora_alt_destacada_lote');
                } else {
                    update_post_meta($noticia, '_almanzora_alt_destacada', $alt);
                    update_post_meta($noticia, '_almanzora_alt_destacada_lote', $lote);
                }
                clean_post_cache($noticia);
            }
            $cuenta[$alt === '' ? 'borradas' : 'guardadas']++;
        }
        \WP_CLI::line(($guardar ? '' : '(prueba) ') . wp_json_encode($cuenta, JSON_UNESCAPED_UNICODE));
    }

    /**
     * La cola del motor permanente: las noticias publicadas o cambiadas desde la última
     * pasada, como {"id": "apuntada (UTC)"}.
     *
     * ## OPTIONS
     *
     * [--sacar]
     * : Saca de la cola lo que llega por la entrada estándar: lo que devolvió esta misma
     * orden al empezar la pasada. Lo que se apuntó después se queda para la próxima.
     */
    public function cola(array $args, array $opciones): void
    {
        if (empty($opciones['sacar'])) {
            \WP_CLI::line((string) wp_json_encode((object) seo_cola()));
            return;
        }
        $hasta = json_decode((string) stream_get_contents(STDIN), true);
        if (!is_array($hasta)) {
            \WP_CLI::error('La entrada no es la cola en JSON.');
        }
        \WP_CLI::line(sprintf('%d sacadas de la cola.', seo_desencolar($hasta)));
    }

    /**
     * Guarda el resumen de una pasada del motor (un JSON por la entrada estándar), que el
     * panel enseña arriba. Solo se quedan los números que se reconocen.
     */
    public function salud(): void
    {
        $datos = json_decode((string) stream_get_contents(STDIN), true);
        if (!is_array($datos)) {
            \WP_CLI::error('La entrada no es un JSON.');
        }
        \WP_CLI::line((string) wp_json_encode(seo_guardar_salud($datos), JSON_UNESCAPED_UNICODE));
    }

    /**
     * Cuántas anotaciones hay en cada estado, y si la capa está encendida.
     */
    public function estado(): void
    {
        global $wpdb;
        $filas = $wpdb->get_results('SELECT estado, confianza, COUNT(*) n FROM ' . seo_tabla() . ' GROUP BY estado, confianza ORDER BY estado, confianza');
        foreach ($filas as $fila) {
            \WP_CLI::line(sprintf('%-11s %-6s %5d', $fila->estado, $fila->confianza, $fila->n));
        }
        \WP_CLI::line('Capa ' . (seo_capa_encendida() ? 'encendida' : 'APAGADA') . '; noticias con enlaces activos: ' . count(seo_noticias_activas()));
    }
});
