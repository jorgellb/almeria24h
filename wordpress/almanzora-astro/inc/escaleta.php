<?php
/**
 * La escaleta de cada informativo y cada agenda: los temas con el minuto en que
 * empiezan y la transcripción del audio.
 *
 * La prepara la web sola (src/lib/escaleta/trabajador.ts): pide aquí la
 * siguiente emisión que no la tiene —de la más nueva a la más vieja—, la
 * transcribe, saca los temas y la devuelve para guardarla. cms solo reparte,
 * guarda y enseña; en la ficha del episodio se puede corregir, ocultar la
 * transcripción o pedir que se vuelva a hacer.
 *
 * Todo va en metadatos `_almanzora…`, que la pasada desde la web de siempre no
 * toca (original.php, meta_de_cms).
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

const ESCALETA = '_almanzora_escaleta';                 // JSON: temas, duración, modelos, cuándo.
const TRANSCRIPCION = '_almanzora_transcripcion';       // JSON: [[segundo, texto], …]
const TRANSCRIPCION_OCULTA = '_almanzora_transcripcion_oculta';
const ESCALETA_TURNO = '_almanzora_escaleta_turno';     // Hasta cuándo (unix) la tiene un trabajador.
const ESCALETA_FALLOS = '_almanzora_escaleta_fallos';
const ESCALETA_ERROR = '_almanzora_escaleta_error';
const ESCALETA_TURNO_S = 21600; // 6 horas: con media hora de audio por hora en Groq, un informativo largo tarda unas cuatro.
const ESCALETA_INTENTOS = 3;    // Tres fallos y esa emisión se deja: que la mire una persona.
const ESCALETA_MAX_TEMAS = 60;
const ESCALETA_MAX_FRASES = 6000; // Un informativo de 2 h 15 da unas 1.500.
const ESCALETA_MAX_DURACION = 21600;

/** Texto plano de una línea: sin etiquetas (ni lo que va dentro de <script>) y con los espacios normales. */
function texto_plano($valor, int $maximo): string
{
    if (!is_string($valor) && !is_numeric($valor)) {
        return '';
    }
    $limpio = trim((string) preg_replace('/\s+/u', ' ', wp_strip_all_tags((string) $valor)));
    return mb_strlen($limpio) > $maximo ? rtrim(mb_substr($limpio, 0, $maximo - 1)) . '…' : $limpio;
}

/** «1:05», «1:02:03». */
function reloj_emision(float $segundos): string
{
    $s = max(0, (int) floor($segundos));
    $h = intdiv($s, 3600);
    $m = intdiv($s % 3600, 60);
    return $h > 0 ? sprintf('%d:%02d:%02d', $h, $m, $s % 60) : sprintf('%d:%02d', $m, $s % 60);
}

/** «1:05» o «1:02:03» a segundos; null si no es un minuto. */
function segundos_de_reloj(string $texto): ?int
{
    if (!preg_match('/^(\d{1,3})(?::(\d{1,2}))(?::(\d{1,2}))?$/', trim($texto), $m)) {
        return null;
    }
    if (isset($m[3]) && $m[3] !== '') {
        return ($m[2] < 60 && $m[3] < 60) ? (int) $m[1] * 3600 + (int) $m[2] * 60 + (int) $m[3] : null;
    }
    return $m[2] < 60 ? (int) $m[1] * 60 + (int) $m[2] : null;
}

/** Los temas comprobados: dentro de la emisión, con titular, en orden y sin dos en el mismo segundo. */
function limpiar_temas(array $temas, float $duracion): array
{
    $limpios = [];
    foreach ($temas as $tema) {
        if (!is_array($tema) || !isset($tema['t']) || !is_numeric($tema['t'])) {
            continue;
        }
        $t = round((float) $tema['t'], 1);
        $titulo = texto_plano($tema['titulo'] ?? '', 160);
        if ($t < 0 || $t > $duracion + 5 || $titulo === '') {
            continue;
        }
        $limpios[] = ['t' => $t, 'titulo' => $titulo, 'resumen' => texto_plano($tema['resumen'] ?? '', 300)];
    }
    usort($limpios, fn ($a, $b) => $a['t'] <=> $b['t']);
    $vistos = [];
    $limpios = array_values(array_filter($limpios, function ($tema) use (&$vistos) {
        $clave = (string) $tema['t'];
        if (isset($vistos[$clave])) {
            return false;
        }
        return $vistos[$clave] = true;
    }));
    return array_slice($limpios, 0, ESCALETA_MAX_TEMAS);
}

/** Las frases comprobadas: [segundo, texto plano]. */
function limpiar_frases(array $frases, float $duracion): array
{
    $limpias = [];
    foreach ($frases as $frase) {
        if (!is_array($frase) || !isset($frase[0], $frase[1]) || !is_numeric($frase[0])) {
            continue;
        }
        $t = round((float) $frase[0], 1);
        $texto = texto_plano($frase[1], 1500);
        if ($t < 0 || $t > $duracion + 5 || $texto === '') {
            continue;
        }
        $limpias[] = [$t, $texto];
    }
    return $limpias;
}

function es_episodio(int $id): bool
{
    $post = $id > 0 ? get_post($id) : null;
    return $post instanceof \WP_Post && $post->post_type === 'podcast';
}

function leer_json_meta(int $id, string $clave): ?array
{
    $valor = json_decode((string) get_post_meta($id, $clave, true), true);
    return is_array($valor) ? $valor : null;
}

/* ---------- lo que pide la web ---------- */

/** Se queda la emisión para un trabajador durante el turno, si nadie la tiene. */
function reclamar_escaleta(int $id): bool
{
    global $wpdb;
    $hasta = (string) (time() + ESCALETA_TURNO_S);
    if (add_post_meta($id, ESCALETA_TURNO, $hasta, true)) {
        return true;
    }
    $cambiadas = $wpdb->query($wpdb->prepare(
        "update {$wpdb->postmeta} set meta_value = %s where post_id = %d and meta_key = %s and cast(meta_value as unsigned) <= %d",
        $hasta, $id, ESCALETA_TURNO, time()
    ));
    wp_cache_delete($id, 'post_meta');
    return $cambiadas === 1;
}

/** La siguiente emisión publicada, con audio y sin escaleta, de la más nueva a la más vieja. */
function siguiente_sin_escaleta(): ?array
{
    global $wpdb;
    $ids = $wpdb->get_col($wpdb->prepare(
        "select p.ID from {$wpdb->posts} p
          where p.post_type = 'podcast' and p.post_status = 'publish'
            and exists (select 1 from {$wpdb->postmeta} a where a.post_id = p.ID and a.meta_key = 'audio_file' and a.meta_value <> '')
            and not exists (select 1 from {$wpdb->postmeta} e where e.post_id = p.ID and e.meta_key = %s)
            and not exists (select 1 from {$wpdb->postmeta} t where t.post_id = p.ID and t.meta_key = %s and cast(t.meta_value as unsigned) > %d)
            and not exists (select 1 from {$wpdb->postmeta} f where f.post_id = p.ID and f.meta_key = %s and cast(f.meta_value as unsigned) >= %d)
          order by p.post_date desc, p.ID desc limit 5",
        ESCALETA, ESCALETA_TURNO, time(), ESCALETA_FALLOS, ESCALETA_INTENTOS
    ));
    foreach (array_map('intval', $ids) as $id) {
        if (reclamar_escaleta($id)) {
            return [
                'id' => $id,
                'titulo' => get_the_title($id),
                'audio' => (string) get_post_meta($id, 'audio_file', true),
                'duracion' => segundos_de_reloj((string) get_post_meta($id, 'duration', true)),
                'bytes' => (int) get_post_meta($id, 'filesize_raw', true) ?: null,
            ];
        }
    }
    return null;
}

/** Guarda lo que devuelve el trabajador. No pisa una escaleta que ya exista: para eso está «Volver a generar». */
function guardar_escaleta(int $id, $datos)
{
    if (!es_episodio($id)) {
        return new \WP_Error('almanzora_escaleta', 'No es una emisión.', ['status' => 404]);
    }
    $datos = is_array($datos) ? $datos : [];
    $duracion = $datos['duracion'] ?? null;
    if (!is_numeric($duracion) || $duracion <= 0 || $duracion > ESCALETA_MAX_DURACION) {
        return new \WP_Error('almanzora_escaleta', 'Duración no válida.', ['status' => 400]);
    }
    $temas = $datos['temas'] ?? null;
    $frases = $datos['frases'] ?? null;
    if (!is_array($temas) || !is_array($frases) || count($frases) > ESCALETA_MAX_FRASES) {
        return new \WP_Error('almanzora_escaleta', 'Temas o frases no válidos.', ['status' => 400]);
    }
    $temas = limpiar_temas($temas, (float) $duracion);
    if (!$temas) {
        return new \WP_Error('almanzora_escaleta', 'Sin temas válidos.', ['status' => 400]);
    }
    if (get_post_meta($id, ESCALETA, true) !== '') {
        return new \WP_Error('almanzora_escaleta', 'Esta emisión ya tiene escaleta.', ['status' => 409]);
    }
    $modelos = is_array($datos['modelos'] ?? null) ? $datos['modelos'] : [];
    $escaleta = [
        'version' => 1,
        'duracion' => round((float) $duracion, 1),
        'temas' => $temas,
        'modelos' => [
            'audio' => texto_plano($modelos['audio'] ?? '', 100),
            'texto' => texto_plano($modelos['texto'] ?? '', 100),
        ],
        'hecha' => gmdate('c'),
        'editada' => false,
    ];
    update_post_meta($id, ESCALETA, wp_slash(wp_json_encode($escaleta, JSON_UNESCAPED_UNICODE)));
    update_post_meta($id, TRANSCRIPCION, wp_slash(wp_json_encode(limpiar_frases($frases, (float) $duracion), JSON_UNESCAPED_UNICODE)));
    delete_post_meta($id, ESCALETA_TURNO);
    delete_post_meta($id, ESCALETA_FALLOS);
    delete_post_meta($id, ESCALETA_ERROR);
    return true;
}

/** Un fallo del trabajador: suelta la emisión y, si cuenta, lo apunta. */
function apuntar_fallo_escaleta(int $id, $datos)
{
    if (!es_episodio($id)) {
        return new \WP_Error('almanzora_escaleta', 'No es una emisión.', ['status' => 404]);
    }
    $datos = is_array($datos) ? $datos : [];
    delete_post_meta($id, ESCALETA_TURNO);
    if (($datos['contar'] ?? true) !== false) {
        update_post_meta($id, ESCALETA_FALLOS, (int) get_post_meta($id, ESCALETA_FALLOS, true) + 1);
        update_post_meta($id, ESCALETA_ERROR, wp_slash(texto_plano($datos['mensaje'] ?? '', 300)));
    }
    return (int) get_post_meta($id, ESCALETA_FALLOS, true);
}

/** Lo que ve la ficha pública: solo de emisiones publicadas y ya en antena. */
function escaleta_publica(int $id): ?array
{
    $post = get_post($id);
    if (!$post instanceof \WP_Post || $post->post_type !== 'podcast' || $post->post_status !== 'publish' || $post->post_password !== '') {
        return null;
    }
    $escaleta = leer_json_meta($id, ESCALETA);
    if (!$escaleta || empty($escaleta['temas'])) {
        return null;
    }
    $oculta = get_post_meta($id, TRANSCRIPCION_OCULTA, true) === '1';
    return [
        'temas' => $escaleta['temas'],
        'frases' => $oculta ? [] : (leer_json_meta($id, TRANSCRIPCION) ?? []),
        'oculta' => $oculta,
        'duracion' => $escaleta['duracion'] ?? null,
        'hecha' => $escaleta['hecha'] ?? null,
        'editada' => (bool) ($escaleta['editada'] ?? false),
    ];
}

add_action('rest_api_init', function () {
    $conClave = __NAMESPACE__ . '\\clave_de_astro';
    register_rest_route('almanzora/v1', '/escaleta/siguiente', [
        'methods' => 'POST',
        'permission_callback' => $conClave,
        'callback' => function () {
            $siguiente = siguiente_sin_escaleta();
            return sin_cache(new \WP_REST_Response($siguiente, $siguiente ? 200 : 204));
        },
    ]);
    register_rest_route('almanzora/v1', '/escaleta/(?P<id>\d+)', [
        [
            'methods' => 'GET',
            'permission_callback' => '__return_true',
            'callback' => function (\WP_REST_Request $peticion) {
                $datos = escaleta_publica((int) $peticion['id']);
                if (!$datos) {
                    return new \WP_Error('almanzora_escaleta', 'Esta emisión no tiene escaleta.', ['status' => 404]);
                }
                $respuesta = new \WP_REST_Response($datos);
                $respuesta->header('Cache-Control', 'public, max-age=300');
                return $respuesta;
            },
        ],
        [
            'methods' => 'POST',
            'permission_callback' => $conClave,
            'callback' => function (\WP_REST_Request $peticion) {
                $hecho = guardar_escaleta((int) $peticion['id'], $peticion->get_json_params());
                return is_wp_error($hecho) ? $hecho : sin_cache(new \WP_REST_Response(['guardada' => true]));
            },
        ],
    ]);
    register_rest_route('almanzora/v1', '/escaleta/(?P<id>\d+)/fallo', [
        'methods' => 'POST',
        'permission_callback' => $conClave,
        'callback' => function (\WP_REST_Request $peticion) {
            $fallos = apuntar_fallo_escaleta((int) $peticion['id'], $peticion->get_json_params());
            return is_wp_error($fallos) ? $fallos : sin_cache(new \WP_REST_Response(['fallos' => $fallos]));
        },
    ]);
});

/* ---------- la ficha del episodio en cms ---------- */

/** «minuto | titular | resumen» por línea a temas. Lo que no se entiende se ignora. */
function escaleta_de_lineas(string $texto, float $duracion): array
{
    $temas = [];
    foreach (preg_split('/\R/u', $texto) as $linea) {
        $partes = array_map('trim', explode('|', $linea, 3));
        if (count($partes) < 2) {
            continue;
        }
        $t = segundos_de_reloj($partes[0]);
        if ($t === null) {
            continue;
        }
        $temas[] = ['t' => $t, 'titulo' => $partes[1], 'resumen' => $partes[2] ?? ''];
    }
    return limpiar_temas($temas, $duracion);
}

function escaleta_a_lineas(array $temas): string
{
    return implode("\n", array_map(function ($tema) {
        $linea = reloj_emision((float) $tema['t']) . ' | ' . str_replace('|', '/', (string) $tema['titulo']);
        return ($tema['resumen'] ?? '') !== '' ? $linea . ' | ' . $tema['resumen'] : $linea;
    }, $temas));
}

add_action('add_meta_boxes_podcast', function () {
    add_meta_box('almanzora-escaleta', 'Escaleta y transcripción', __NAMESPACE__ . '\\pintar_caja_escaleta', 'podcast', 'normal', 'default');
});

function pintar_caja_escaleta(\WP_Post $post): void
{
    $escaleta = leer_json_meta($post->ID, ESCALETA);
    $fallos = (int) get_post_meta($post->ID, ESCALETA_FALLOS, true);
    wp_nonce_field('almanzora_escaleta', 'almanzora_escaleta_nonce');
    echo '<p>';
    if ($escaleta) {
        $cuando = !empty($escaleta['hecha']) ? wp_date('j M Y, H:i', strtotime($escaleta['hecha'])) : '';
        echo esc_html(sprintf('Hecha a partir del audio%s%s.', $cuando ? ' el ' . $cuando : '', !empty($escaleta['editada']) ? ', corregida a mano' : ''));
    } elseif ($fallos >= ESCALETA_INTENTOS) {
        echo esc_html(sprintf('No se ha podido hacer (%d intentos). Último error: %s', $fallos, (string) get_post_meta($post->ID, ESCALETA_ERROR, true)));
    } else {
        echo esc_html('Pendiente. La web la prepara sola, de la emisión más nueva a la más vieja.');
    }
    echo '</p>';
    if ($escaleta) {
        echo '<p><label for="almanzora-escaleta-temas"><strong>Temas</strong>: una línea por tema, «minuto | titular | resumen». El resumen es opcional.</label></p>';
        printf(
            '<textarea id="almanzora-escaleta-temas" name="almanzora_escaleta_temas" rows="%d" style="width:100%%;font-family:ui-monospace,monospace">%s</textarea>',
            min(24, max(6, count($escaleta['temas'] ?? []) + 1)),
            esc_textarea(escaleta_a_lineas($escaleta['temas'] ?? []))
        );
    }
    printf(
        '<p><label><input type="checkbox" name="almanzora_transcripcion_oculta" value="1" %s> No mostrar la transcripción en la web</label></p>',
        checked(get_post_meta($post->ID, TRANSCRIPCION_OCULTA, true), '1', false)
    );
    echo '<p><label><input type="checkbox" name="almanzora_escaleta_rehacer" value="1"> Volver a generar (borra la escaleta y la transcripción; la web las hace de nuevo)</label></p>';
}

add_action('save_post_podcast', function (int $id) {
    if (wp_is_post_revision($id) || wp_is_post_autosave($id) || !isset($_POST['almanzora_escaleta_nonce'])) {
        return;
    }
    if (!wp_verify_nonce(sanitize_key(wp_unslash($_POST['almanzora_escaleta_nonce'])), 'almanzora_escaleta') || !current_user_can('edit_post', $id)) {
        return;
    }
    if (!empty($_POST['almanzora_transcripcion_oculta'])) {
        update_post_meta($id, TRANSCRIPCION_OCULTA, '1');
    } else {
        delete_post_meta($id, TRANSCRIPCION_OCULTA);
    }
    if (!empty($_POST['almanzora_escaleta_rehacer'])) {
        foreach ([ESCALETA, TRANSCRIPCION, ESCALETA_TURNO, ESCALETA_FALLOS, ESCALETA_ERROR] as $clave) {
            delete_post_meta($id, $clave);
        }
        return;
    }
    $escaleta = leer_json_meta($id, ESCALETA);
    if ($escaleta && isset($_POST['almanzora_escaleta_temas'])) {
        $temas = escaleta_de_lineas((string) wp_unslash($_POST['almanzora_escaleta_temas']), (float) ($escaleta['duracion'] ?? ESCALETA_MAX_DURACION));
        if ($temas && $temas !== $escaleta['temas']) {
            $escaleta['temas'] = $temas;
            $escaleta['editada'] = true;
            update_post_meta($id, ESCALETA, wp_slash(wp_json_encode($escaleta, JSON_UNESCAPED_UNICODE)));
        }
    }
});
