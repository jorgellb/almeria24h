<?php
/**
 * Plugin Name: Actualidad Almanzora para Astro
 * Description: El gestor de Actualidad Almanzora para la web en Astro: datos de cada noticia en la API, portada, vídeos y publicidad.
 * Version: 1.1.0
 * Requires PHP: 8.1
 */

namespace Almanzora\Astro;
defined('ABSPATH') || exit;

require_once __DIR__ . '/inc/noticia.php';
require_once __DIR__ . '/inc/seguridad.php';
require_once __DIR__ . '/inc/menu.php';
require_once __DIR__ . '/inc/ediciones.php';
require_once __DIR__ . '/inc/vista-previa.php';

const ESTILOS = [
    'clasico' => 'Clásico', 'cartel' => 'Cartel', 'mosaico' => 'Mosaico',
    'tipografico' => 'Tipográfico', 'revista' => 'Revista', 'cinta' => 'Cinta', 'contraste' => 'Contraste',
];
const DATOS = [
    'director' => 'Dirección del periódico', 'descripcionDiario' => 'Descripción del periódico',
    'contactoEmail' => 'Correo de redacción', 'contactoTelefono' => 'Teléfono', 'radioFrecuencia' => 'Frecuencia de radio',
];

function espacios() {
    $slots = [];
    foreach (['izq' => 'Izquierda', 'der' => 'Derecha', 'centro' => 'Centro'] as $grupo => $nombre) {
        $numero = $grupo === 'centro' ? 8 : 7;
        for ($i = 1; $i <= $numero; $i++) {
            $slots["$grupo-$i"] = "$nombre $i";
        }
    }
    return $slots;
}

add_action('admin_menu', function () {
    $pagina = add_menu_page('Portada de Actualidad Almanzora', 'Portada Astro', 'edit_others_posts',
        'almanzora-astro', __NAMESPACE__ . '\\panel', 'dashicons-welcome-widgets-menus', 26);
    add_action("load-$pagina", function () {
        if (current_user_can('manage_options')) {
            wp_enqueue_media();
            wp_enqueue_script('almanzora-astro-medios', plugins_url('medios.js', __FILE__), ['media-editor'], '1.0.0', true);
        }
    });
});

add_action('rest_api_init', function () {
    register_rest_route('almanzora/v1', '/portal', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function () {
            // Solo se exponen los datos destinados a la web pública.
            return rest_ensure_response([
                'ajustes' => (object) get_option('aa_astro_ajustes', []),
                'videos' => get_option('aa_astro_videos', []),
                'anuncios' => (object) get_option('aa_astro_anuncios', []),
            ]);
        },
    ]);
});

add_action('admin_post_aa_astro_guardar', function () {
    if (!current_user_can('edit_others_posts')) {
        wp_die('No tienes permiso para modificar la portada.', '', ['response' => 403]);
    }
    check_admin_referer('aa_astro_guardar');
    $datos = wp_unslash($_POST);
    $ajustes = get_option('aa_astro_ajustes', []);
    $estilo = $datos['estilo'] ?? '';
    $ajustes['portadaEstilo'] = isset(ESTILOS[$estilo]) ? $estilo : 'clasico';
    $ajustes['portadaContrasteColor'] = sanitize_hex_color($datos['color'] ?? '') ?: '#09090b';
    $videos = [];
    foreach (array_slice((array) ($datos['videos'] ?? []), 0, 40) as $fila) {
        $url = esc_url_raw($fila['url'] ?? '', ['https', 'http']);
        if ($url && preg_match('~^(www\.|m\.)?(youtube\.com|youtu\.be)$~i', wp_parse_url($url, PHP_URL_HOST) ?: '')) {
            $videos[] = ['url' => $url, 'titulo' => sanitize_text_field($fila['titulo'] ?? '')];
        }
    }
    update_option('aa_astro_videos', $videos, false);

    if (current_user_can('manage_options')) {
        foreach (DATOS as $campo => $etiqueta) {
            $valor = $datos['datos'][$campo] ?? '';
            $ajustes[$campo] = $campo === 'contactoEmail' ? sanitize_email($valor) : sanitize_text_field($valor);
        }
        $anuncios = [];
        foreach (espacios() as $clave => $nombre) {
            $anuncio = $datos['anuncios'][$clave] ?? [];
            $medios = [];
            foreach (explode("\n", $anuncio['medios'] ?? '') as $linea) {
                $url = esc_url_raw(trim($linea), ['https', 'http']);
                if ($url && wp_parse_url($url, PHP_URL_HOST)) {
                    $medios[] = $url;
                }
            }
            if ($medios) {
                $anuncios[$clave] = [
                    'anunciante' => sanitize_text_field($anuncio['anunciante'] ?? ''),
                    'destino' => esc_url_raw($anuncio['destino'] ?? '', ['https', 'http']),
                    'formato' => ($anuncio['formato'] ?? '') === 'ancho' ? 'ancho' : 'pequeno',
                    'medios' => array_slice($medios, 0, 20),
                ];
            }
        }
        update_option('aa_astro_anuncios', $anuncios, false);
    }
    update_option('aa_astro_ajustes', $ajustes, false);
    wp_safe_redirect(admin_url('admin.php?page=almanzora-astro&guardado=1'));
    exit;
});

function panel() {
    $ajustes = get_option('aa_astro_ajustes', []);
    $videos = get_option('aa_astro_videos', []);
    $anuncios = get_option('aa_astro_anuncios', []);
    ?>
    <div class="wrap">
        <h1>Portada de Actualidad Almanzora</h1>
        <?php if (isset($_GET['guardado'])) : ?>
            <div class="notice notice-success is-dismissible"><p>Cambios guardados.</p></div>
        <?php endif; ?>
        <p>Para elegir la noticia principal, fija una entrada publicada desde el menú Entradas. Si hay varias, se usa la más reciente. Desfíjalas todas para volver a la apertura automática.</p>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="aa_astro_guardar">
            <?php wp_nonce_field('aa_astro_guardar'); ?>
            <h2>Apertura</h2>
            <label>Diseño
                <select name="estilo">
                <?php foreach (ESTILOS as $id => $nombre) : ?>
                    <option value="<?php echo esc_attr($id); ?>" <?php selected($ajustes['portadaEstilo'] ?? 'clasico', $id); ?>><?php echo esc_html($nombre); ?></option>
                <?php endforeach; ?>
                </select>
            </label>
            <label>Color del diseño Contraste <input type="color" name="color" value="<?php echo esc_attr($ajustes['portadaContrasteColor'] ?? '#09090b'); ?>"></label>
            <h2>En vídeo</h2>
            <p>Pega enlaces de YouTube en el orden de portada. Borra el enlace para retirar un vídeo.</p>
            <?php for ($i = 0; $i < min(40, max(6, count($videos) + 2)); $i++) : ?>
                <p>
                    <label>Título <input class="regular-text" name="videos[<?php echo $i; ?>][titulo]" value="<?php echo esc_attr($videos[$i]['titulo'] ?? ''); ?>"></label>
                    <label>Enlace <input class="regular-text" type="url" name="videos[<?php echo $i; ?>][url]" value="<?php echo esc_attr($videos[$i]['url'] ?? ''); ?>"></label>
                </p>
            <?php endfor; ?>
            <?php if (current_user_can('manage_options')) : ?>
                <h2>Datos públicos</h2>
                <?php foreach (DATOS as $campo => $etiqueta) : ?>
                    <p><label><?php echo esc_html($etiqueta); ?><br>
                        <input class="large-text" type="<?php echo $campo === 'contactoEmail' ? 'email' : 'text'; ?>"
                            name="datos[<?php echo esc_attr($campo); ?>]" value="<?php echo esc_attr($ajustes[$campo] ?? ''); ?>">
                    </label></p>
                <?php endforeach; ?>
                <h2>Publicidad</h2>
                <p>Selecciona imágenes o vídeos de la biblioteca. Varias piezas en un mismo espacio se alternan. Deja el campo de archivos vacío para retirar la campaña.</p>
                <?php foreach (espacios() as $clave => $nombre) :
                    $anuncio = $anuncios[$clave] ?? [];
                    $formato = $anuncio['formato'] ?? ($clave === 'centro-1' ? 'ancho' : 'pequeno');
                    $campo = 'anuncios[' . $clave . ']';
                    ?>
                    <details class="card" style="max-width:880px">
                        <summary style="cursor:pointer"><strong><?php echo esc_html($nombre); ?></strong> · <?php echo esc_html($anuncio['anunciante'] ?? 'Libre'); ?></summary>
                        <p><label>Anunciante <input name="<?php echo esc_attr($campo); ?>[anunciante]" value="<?php echo esc_attr($anuncio['anunciante'] ?? ''); ?>"></label>
                        <label>Enlace <input type="url" class="regular-text" name="<?php echo esc_attr($campo); ?>[destino]" value="<?php echo esc_attr($anuncio['destino'] ?? ''); ?>"></label></p>
                        <?php if (strpos($clave, 'centro-') === 0) : ?>
                            <p><label>Formato <select name="<?php echo esc_attr($campo); ?>[formato]">
                                <option value="ancho" <?php selected($formato, 'ancho'); ?>>Ancho 970 × 330</option>
                                <option value="pequeno" <?php selected($formato, 'pequeno'); ?>>Pequeño 300 × 250</option>
                            </select></label></p>
                        <?php endif; ?>
                        <label>Archivos, una dirección por línea
                            <textarea rows="3" class="large-text" name="<?php echo esc_attr($campo); ?>[medios]"><?php echo esc_textarea(implode("\n", $anuncio['medios'] ?? [])); ?></textarea>
                        </label>
                        <button class="button aa-medios" type="button">Seleccionar archivos</button>
                    </details>
                <?php endforeach; ?>
            <?php endif; ?>
            <?php submit_button('Guardar cambios'); ?>
        </form>
    </div>
    <?php
}
