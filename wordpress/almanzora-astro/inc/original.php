<?php
/**
 * Traer al gestor lo nuevo de la web de siempre (actualidadalmanzora.es)
 * mientras la redacción siga publicando allí.
 *
 * cms es una copia del original del 14-dic. Hasta el número LIMITE_COPIA cada
 * pieza tiene el mismo ID en los dos; a partir de ahí los dos han seguido
 * contando por su cuenta (cms con revisiones, libros y estilos; el original con
 * noticias nuevas), así que lo nuevo del original entra con un ID nuevo de cms y
 * se apunta de dónde viene en `_almanzora_origen`. Con eso, volver a traer no
 * duplica: actualiza.
 *
 * Lo que entra lo prepara wordpress/cms/traer-del-original.mjs leyendo la base
 * del original (solo lectura) y copia los ficheros; aquí se aplica el lote:
 * - la fila de cada pieza (noticia, podcast, foto, página, cuadernillo…), tal cual;
 * - sus metadatos, menos los propios de cms (`_almanzora…`), con las fotos y los
 *   audios del original servidos desde cms (la regla de la copia; los guid no se
 *   tocan) y los números de otras piezas traducidos a los de cms;
 * - sus categorías, etiquetas, firmas y series, por su slug (las que falten se crean);
 * - el orden de «Entradas → Ordenar» de todas las noticias;
 * - y a la papelera lo que el original ha borrado del todo.
 *
 * No se pisa lo que cms ha cambiado por su cuenta: una página convertida a
 * bloques (`_almanzora_convertida`) o una pieza editada en cms después que en el
 * original se saltan y se cuentan en `saltadas`.
 */

namespace Almanzora\Astro;

defined('ABSPATH') || exit;

/** El último ID de la copia del 14-dic: hasta aquí, cada pieza tiene el mismo número en los dos. */
const LIMITE_COPIA = 23661;

/** Desde cuándo traer la primera vez (UTC): antes del volcado del 14-dic, con margen. */
const ORIGINAL_DESDE_INICIAL = '2026-12-14 12:00:00';

/** Los tipos que se traen. Lo demás (revisiones, menús, plantillas de Elementor…) no hace falta. */
const TIPOS_DEL_ORIGINAL = ['post', 'podcast', 'attachment', 'page', 'aa_edicion', 'aal_flipbook'];

/** Las taxonomías que se copian, si el tipo las tiene en cms. */
const TAXONOMIAS_DEL_ORIGINAL = ['category', 'post_tag', 'author', 'series', 'post_format'];

/** Metadatos que guardan el ID de otra pieza, además de los campos de ACF de imagen o relación. */
const METAS_CON_ID = ['_thumbnail_id', 'cover_image_id'];

/** Tipos de campo de ACF que guardan IDs de otras piezas. */
const ACF_CON_ID = ['image', 'file', 'gallery', 'relationship', 'post_object', 'page_link'];

/** Las columnas de una fila de wp_posts que se copian (todas menos el ID). */
const COLUMNAS_DE_PIEZA = [
    'post_author', 'post_date', 'post_date_gmt', 'post_content', 'post_title', 'post_excerpt', 'post_status',
    'comment_status', 'ping_status', 'post_password', 'post_name', 'to_ping', 'pinged', 'post_modified',
    'post_modified_gmt', 'post_content_filtered', 'post_parent', 'guid', 'menu_order', 'post_type',
    'post_mime_type', 'comment_count',
];

/** Si se borraran del todo más que estas de golpe, algo ha ido mal al leer el original: no se toca nada. */
const MAXIMO_A_LA_PAPELERA = 25;

/** Desde cuándo hay que traer (UTC): lo que dejó apuntado la última vez. */
function original_desde(): string
{
    $hasta = (string) get_option('almanzora_original_hasta', '');
    return preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/', $hasta) ? $hasta : ORIGINAL_DESDE_INICIAL;
}

/*
 * Metadatos que son de cms y no vienen del original: los del plugin (con y sin
 * guion bajo: derechos de las fotos en medios.php, apertura, origen…). El texto
 * alternativo se trata aparte: manda el del original si trae uno.
 */
function meta_de_cms(string $clave): bool
{
    return str_starts_with($clave, '_almanzora') || str_starts_with($clave, 'almanzora_');
}

/** Metadatos que guardan el ID de un término (se traducen por su slug). */
const METAS_CON_TERMINO = ['rank_math_primary_category'];

/** Una ruta de fichero relativa a uploads que no puede salirse de ahí. */
function ruta_segura(string $ruta): bool
{
    return $ruta !== '' && $ruta[0] !== '/' && !preg_match('#(^|/)\.\.(/|$)|[\\\\:\x00]#', $ruta);
}

/**
 * La ruta rara de una foto o fichero, o null si todas se quedan dentro de
 * uploads. Una pieza con una ruta rara no se trae: apuntaría a un fichero de
 * fuera (wp-config.php…). `_wp_attached_file` y `file` son rutas relativas a
 * uploads; el resto (tamaños, sus formatos, la imagen original, las copias de
 * edición) son nombres que WordPress pega a la carpeta de la foto.
 */
function ruta_rara(array $pieza): ?string
{
    foreach ((array) ($pieza['meta'] ?? []) as [$clave, $valor]) {
        $rutas = [];
        $nombres = [];
        if ($clave === '_wp_attached_file') {
            $rutas[] = (string) $valor;
        } elseif ($clave === '_wp_attachment_metadata' && is_array($datos = deserializar((string) $valor))) {
            $rutas[] = (string) ($datos['file'] ?? '');
            $nombres[] = (string) ($datos['original_image'] ?? '');
            foreach ((array) ($datos['sizes'] ?? []) as $tamano) {
                $nombres[] = (string) ($tamano['file'] ?? '');
                foreach ((array) ($tamano['sources'] ?? []) as $formato) {
                    $nombres[] = (string) ($formato['file'] ?? '');
                }
            }
        } elseif ($clave === '_wp_attachment_backup_sizes' && is_array($copias = deserializar((string) $valor))) {
            foreach ($copias as $copia) {
                $nombres[] = (string) ($copia['file'] ?? '');
            }
        }
        foreach ($rutas as $ruta) {
            if ($ruta !== '' && !ruta_segura($ruta)) {
                return $ruta;
            }
        }
        foreach ($nombres as $nombre) {
            if ($nombre !== '' && (!ruta_segura($nombre) || str_contains($nombre, '/'))) {
                return $nombre;
            }
        }
    }
    return null;
}

/** El ID de cms de una pieza del original, o 0 si aún no está. */
function id_en_cms(int $origen): int
{
    global $wpdb;
    if ($origen <= 0) {
        return 0;
    }
    if ($origen <= LIMITE_COPIA) {
        return get_post($origen) ? $origen : 0;
    }
    return (int) $wpdb->get_var($wpdb->prepare(
        "select post_id from {$wpdb->postmeta} where meta_key = '_almanzora_origen' and meta_value = %s limit 1",
        (string) $origen,
    ));
}

/** Los campos de ACF que guardan IDs, por nombre. */
function campos_acf_con_id(): array
{
    static $campos = null;
    if ($campos !== null) {
        return $campos;
    }
    $campos = [];
    if (function_exists('acf_get_field_groups')) {
        foreach (acf_get_field_groups() as $grupo) {
            foreach ((array) acf_get_fields($grupo) as $campo) {
                if (in_array($campo['type'] ?? '', ACF_CON_ID, true)) {
                    $campos[$campo['name']] = true;
                }
            }
        }
    }
    return $campos;
}

/** Las direcciones de ficheros del original pasan a cms, como en la copia. Recorre listas serializadas. */
function a_ficheros_de_cms($valor)
{
    if (is_array($valor)) {
        return array_map(__NAMESPACE__ . '\\a_ficheros_de_cms', $valor);
    }
    if (!is_string($valor) || !str_contains($valor, 'actualidadalmanzora.es')) {
        return $valor;
    }
    $cms = rtrim(content_url(), '/') . '/';
    $cmsEscapado = str_replace('/', '\\/', $cms);
    foreach (['https://www.', 'http://www.', 'https://', 'http://'] as $inicio) {
        $origen = $inicio . 'actualidadalmanzora.es/wp-content/';
        $valor = str_replace($origen, $cms, $valor);
        $valor = str_replace(str_replace('/', '\\/', $origen), $cmsEscapado, $valor);
    }
    return $valor;
}

/**
 * Deshace un valor serializado de la base del original sin crear objetos (las
 * listas de WordPress y ACF son arrays); si no lo es, lo devuelve tal cual.
 * Es el único `unserialize` de este fichero: `maybe_unserialize` crearía objetos.
 */
function deserializar(string $valor)
{
    if (!is_serialized($valor)) {
        return $valor;
    }
    $datos = @unserialize($valor, ['allowed_classes' => false]); // nosemgrep: unserialize-use
    return $datos === false && $valor !== 'b:0;' ? $valor : $datos;
}

/** Traduce un ID del original al de cms con la tabla del lote; los de la copia no cambian. */
function traducir_id(int $origen, array $tabla): int
{
    if ($origen <= LIMITE_COPIA) {
        return $origen;
    }
    return $tabla[$origen] ?? id_en_cms($origen);
}

/** Un metadato con IDs: un número o una lista (serializada) de números. Los que no están en cms se quitan. */
function traducir_meta_con_id($valor, array $tabla)
{
    $lista = is_string($valor) ? deserializar($valor) : $valor;
    if (is_array($lista)) {
        $traducida = [];
        foreach ($lista as $clave => $elemento) {
            if (is_numeric($elemento)) {
                $nuevo = traducir_id((int) $elemento, $tabla);
                if ($nuevo > 0) {
                    $traducida[$clave] = is_string($elemento) ? (string) $nuevo : $nuevo;
                }
            } else {
                $traducida[$clave] = $elemento;
            }
        }
        return array_is_list($lista) ? array_values($traducida) : $traducida;
    }
    if (is_numeric($valor)) {
        $nuevo = traducir_id((int) $valor, $tabla);
        return $nuevo > 0 ? (string) $nuevo : null;
    }
    return $valor;
}

/** Los IDs de fotos y ficheros dentro del texto (clases wp-image-N, bloques, galerías, pies). */
function traducir_ids_del_texto(string $html, array $tabla): string
{
    $uno = function (string $n) use ($tabla): string {
        $origen = (int) $n;
        if ($origen <= LIMITE_COPIA) {
            return $n;
        }
        $nuevo = traducir_id($origen, $tabla);
        return $nuevo > 0 ? (string) $nuevo : $n;
    };
    $html = preg_replace_callback('/\b(wp-image-|attachment_)(\d+)\b/', fn ($m) => $m[1] . $uno($m[2]), $html);
    // Dentro de los comentarios de bloque: "id":N, "mediaId":N, "ids":[…].
    $html = preg_replace_callback('/<!-- wp:[a-z0-9\/-]+ \{.*?\} \/?-->/s', function ($m) use ($uno) {
        $bloque = preg_replace_callback('/"(id|mediaId)":(\d+)/', fn ($x) => '"' . $x[1] . '":' . $uno($x[2]), $m[0]);
        return preg_replace_callback('/"ids":\[([\d,]*)\]/', fn ($x) => '"ids":[' . implode(',', array_map($uno, array_filter(explode(',', $x[1]), 'strlen'))) . ']', $bloque);
    }, $html);
    return preg_replace_callback('/\[gallery([^\]]*?)ids="([\d,\s]+)"/', fn ($m) => '[gallery' . $m[1] . 'ids="'
        . implode(',', array_map($uno, array_map('trim', explode(',', $m[2])))) . '"', $html);
}

/** El ID del término de cms con ese slug, creándolo con la definición del lote si falta. */
function termino_de_cms(string $taxonomia, string $slug, array $definiciones): int
{
    $termino = get_term_by('slug', $slug, $taxonomia);
    if ($termino) {
        return (int) $termino->term_id;
    }
    $definicion = $definiciones[$taxonomia][$slug] ?? [];
    $padre = (string) ($definicion['padre'] ?? '');
    $creado = wp_insert_term((string) ($definicion['name'] ?? $slug), $taxonomia, [
        'slug' => $slug,
        'description' => (string) ($definicion['desc'] ?? ''),
        'parent' => $padre !== '' ? termino_de_cms($taxonomia, $padre, $definiciones) : 0,
    ]);
    return is_wp_error($creado) ? 0 : (int) $creado['term_id'];
}

/** El ID de cms de un término del original, por su slug; null si no se sabe cuál es. */
function traducir_termino(string $origen, array $terminosPorId, array $definiciones): ?string
{
    if (!is_numeric($origen) || !isset($terminosPorId[$origen])) {
        return $origen === '' ? '' : null;
    }
    [$taxonomia, $slug] = $terminosPorId[$origen];
    $id = termino_de_cms((string) $taxonomia, (string) $slug, $definiciones);
    return $id ? (string) $id : null;
}

/**
 * Aplica un lote del original. No abre transacciones: quien lo llama decide
 * (la orden de wp-cli las usa para --simular, y las pruebas para deshacer).
 *
 * @return array{nuevas: int, actualizadas: int, saltadas: list<array{id: int, motivo: string}>, orden: int, papelera: list<int>, aviso: string}
 */
function aplicar_original(array $lote): array
{
    global $wpdb;
    $resumen = ['nuevas' => 0, 'actualizadas' => 0, 'saltadas' => [], 'orden' => 0, 'papelera' => [], 'aviso' => ''];
    $definiciones = (array) ($lote['definiciones'] ?? []);
    $terminosPorId = (array) ($lote['terminos_por_id'] ?? []); // ID de término del original → [taxonomía, slug].
    $tabla = []; // ID del original → ID de cms.
    $aplicar = []; // [origen, destino, pieza]

    // 1. Las filas: se decide qué es cada pieza y se escribe, para tener todos los números antes de traducir.
    foreach ((array) ($lote['piezas'] ?? []) as $pieza) {
        $origen = (int) ($pieza['ID'] ?? 0);
        $fila = array_intersect_key((array) ($pieza['fila'] ?? []), array_flip(COLUMNAS_DE_PIEZA));
        if ($origen <= 0 || !in_array($fila['post_type'] ?? '', TIPOS_DEL_ORIGINAL, true)) {
            continue;
        }
        $rara = ruta_rara($pieza);
        if ($rara !== null) {
            $resumen['saltadas'][] = ['id' => $origen, 'motivo' => 'ruta de fichero rara: ' . $rara];
            continue;
        }
        $destino = id_en_cms($origen);
        if ($destino) {
            $actual = get_post($destino);
            if ($actual->post_type !== $fila['post_type']) {
                $resumen['saltadas'][] = ['id' => $destino, 'motivo' => 'en cms es otra cosa (' . $actual->post_type . ')'];
                continue;
            }
            if (get_post_meta($destino, '_almanzora_convertida', true)) {
                $resumen['saltadas'][] = ['id' => $destino, 'motivo' => 'página convertida a bloques en cms: revisar a mano'];
                continue;
            }
            // Las pasadas copian la fecha de modificación del original, así que una fecha posterior en cms
            // es una edición hecha en cms. Antes se exigía además que fuera posterior a la última pasada, y la
            // segunda pasada del 16-dic deshizo así la foto que Jorge había cambiado en una noticia.
            if ($actual->post_modified_gmt > ($fila['post_modified_gmt'] ?? '')) {
                $resumen['saltadas'][] = ['id' => $destino, 'motivo' => 'editada en cms después que en el original'];
                continue;
            }
            $wpdb->update($wpdb->posts, $fila, ['ID' => $destino]);
            $resumen['actualizadas']++;
        } else {
            $wpdb->insert($wpdb->posts, $fila);
            $destino = (int) $wpdb->insert_id;
            if (!$destino) {
                $resumen['saltadas'][] = ['id' => $origen, 'motivo' => 'no se pudo crear: ' . $wpdb->last_error];
                continue;
            }
            $resumen['nuevas']++;
        }
        update_post_meta($destino, '_almanzora_origen', (string) $origen);
        $tabla[$origen] = $destino;
        $aplicar[] = [$origen, $destino, $pieza];
    }

    // 2. Con todos los números: padre, texto, metadatos y términos.
    $conId = campos_acf_con_id();
    foreach ($aplicar as [$origen, $destino, $pieza]) {
        $fila = (array) $pieza['fila'];
        $padre = (int) ($fila['post_parent'] ?? 0);
        $wpdb->update($wpdb->posts, [
            'post_parent' => $padre ? traducir_id($padre, $tabla) : 0,
            'post_content' => traducir_ids_del_texto(a_ficheros_de_cms((string) ($fila['post_content'] ?? '')), $tabla),
            'post_excerpt' => a_ficheros_de_cms((string) ($fila['post_excerpt'] ?? '')),
        ], ['ID' => $destino]);

        // El texto alternativo escrito en cms (a mano o con la IA de Medios) se queda si el original no trae ninguno.
        $altDeCms = (string) get_post_meta($destino, '_wp_attachment_image_alt', true);
        foreach (array_keys((array) get_post_meta($destino)) as $clave) {
            if (!meta_de_cms((string) $clave)) {
                delete_post_meta($destino, (string) $clave);
            }
        }
        foreach ((array) ($pieza['meta'] ?? []) as [$clave, $valor]) {
            $clave = (string) $clave;
            if (meta_de_cms($clave)) {
                continue;
            }
            // Deshecho antes de guardar: add_post_meta volvería a serializar un texto ya serializado.
            $valor = a_ficheros_de_cms(deserializar((string) $valor));
            if (in_array($clave, METAS_CON_ID, true) || isset($conId[$clave])) {
                $valor = traducir_meta_con_id($valor, $tabla);
            } elseif (in_array($clave, METAS_CON_TERMINO, true)) {
                $valor = traducir_termino((string) $valor, $terminosPorId, $definiciones);
            }
            if ($valor === null || ($clave === '_wp_attachment_image_alt' && $valor === '' && $altDeCms !== '')) {
                continue;
            }
            add_post_meta($destino, wp_slash($clave), wp_slash($valor));
        }
        if ($altDeCms !== '' && (string) get_post_meta($destino, '_wp_attachment_image_alt', true) === '') {
            update_post_meta($destino, '_wp_attachment_image_alt', wp_slash($altDeCms));
        }

        $terminos = (array) ($pieza['terminos'] ?? []);
        foreach (array_intersect(TAXONOMIAS_DEL_ORIGINAL, get_object_taxonomies((string) $fila['post_type'])) as $taxonomia) {
            $ids = array_filter(array_map(fn ($slug) => termino_de_cms($taxonomia, (string) $slug, $definiciones), (array) ($terminos[$taxonomia] ?? [])));
            wp_set_object_terms($destino, array_values($ids), $taxonomia, false);
        }
        clean_post_cache($destino);
    }

    // 3. El orden de «Entradas → Ordenar» de todo lo publicado.
    foreach ((array) ($lote['orden'] ?? []) as $origen => $orden) {
        $destino = traducir_id((int) $origen, $tabla);
        if ($destino > 0 && (int) get_post_field('menu_order', $destino) !== (int) $orden && get_post($destino)) {
            $wpdb->update($wpdb->posts, ['menu_order' => (int) $orden], ['ID' => $destino]);
            clean_post_cache($destino);
            $resumen['orden']++;
        }
    }

    // 4. Lo que el original ha borrado del todo va a la papelera de cms (se puede recuperar).
    if (isset($lote['existentes']) && is_array($lote['existentes'])) {
        $existen = array_flip(array_map('intval', $lote['existentes']));
        $enCms = array_map('intval', $wpdb->get_col($wpdb->prepare(
            "select ID from {$wpdb->posts} where ID <= %d and post_type in ('post', 'podcast') and post_status not in ('trash', 'auto-draft', 'inherit')",
            LIMITE_COPIA,
        )));
        $borradas = array_values(array_filter($enCms, fn ($id) => !isset($existen[$id])));
        if (count($borradas) > MAXIMO_A_LA_PAPELERA) {
            $resumen['aviso'] = count($borradas) . ' piezas no están en el original: demasiadas, no se ha tirado ninguna.';
        } else {
            foreach ($borradas as $id) {
                wp_trash_post($id);
                $resumen['papelera'][] = $id;
            }
        }
    }

    if (!empty($lote['hasta'])) {
        update_option('almanzora_original_hasta', (string) $lote['hasta'], false);
    }
    return $resumen;
}
