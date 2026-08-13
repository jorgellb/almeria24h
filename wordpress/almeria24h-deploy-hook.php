<?php
/**
 * Plugin Name: Almería 24h — aviso de publicación
 * Description: Avisa a Almería 24h cuando se publica o actualiza una noticia, para que la portada se reconstruya al momento en vez de esperar al siguiente ciclo.
 * Version: 1.0
 * Author: Almería 24h
 *
 * INSTALACIÓN (en actualidadalmanzora.es)
 *   1. Sube este fichero a  wp-content/mu-plugins/
 *      Si la carpeta no existe, créala. Los "must-use plugins" se activan
 *      solos: no hay que tocar nada en el panel.
 *   2. Añade la URL del endpoint de despliegue en wp-config.php:
 *        define( 'ALMERIA24H_DEPLOY_HOOK', 'https://coolify.ejemplo.com/api/v1/deploy?uuid=…' );
 *      Va en wp-config.php y no aquí para no dejar la URL en un fichero que
 *      pueda acabar en un repositorio.
 *   3. Si ese endpoint pide autenticación —el API de Coolify la pide—, añade
 *      también el token:
 *        define( 'ALMERIA24H_DEPLOY_TOKEN', '…' );
 *      Con un webhook sin autenticar no hace falta definirlo.
 *
 * Sin webhook configurado el plugin no hace nada, así que es inofensivo.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Se dispara en cada cambio de estado de una entrada.
 * Sólo interesa cuando pasa a "publish" o cuando se edita algo ya publicado.
 */
function almeria24h_notificar_publicacion( $new_status, $old_status, $post ) {
	if ( 'post' !== $post->post_type ) {
		return;
	}

	$se_publica  = 'publish' === $new_status && 'publish' !== $old_status;
	$se_actualiza = 'publish' === $new_status && 'publish' === $old_status;

	if ( ! $se_publica && ! $se_actualiza ) {
		return;
	}

	if ( ! defined( 'ALMERIA24H_DEPLOY_HOOK' ) || ! ALMERIA24H_DEPLOY_HOOK ) {
		return;
	}

	/*
	 * Se agrupa en un único aviso diferido: al guardar una entrada WordPress
	 * puede disparar esto varias veces seguidas, y cada aviso equivale a un
	 * despliegue. El retraso también da margen a corregir una errata recién
	 * publicada sin generar dos builds.
	 */
	if ( ! wp_next_scheduled( 'almeria24h_lanzar_despliegue' ) ) {
		wp_schedule_single_event( time() + 120, 'almeria24h_lanzar_despliegue' );
	}
}
add_action( 'transition_post_status', 'almeria24h_notificar_publicacion', 10, 3 );

/**
 * Llamada real al Deploy Hook. No bloquea la respuesta al editor.
 */
function almeria24h_lanzar_despliegue() {
	if ( ! defined( 'ALMERIA24H_DEPLOY_HOOK' ) || ! ALMERIA24H_DEPLOY_HOOK ) {
		return;
	}

	$argumentos = array(
		'timeout'  => 15,
		'blocking' => false,
	);

	// El API de Coolify pide Bearer; un webhook sin autenticar no lo necesita.
	if ( defined( 'ALMERIA24H_DEPLOY_TOKEN' ) && ALMERIA24H_DEPLOY_TOKEN ) {
		$argumentos['headers'] = array(
			'Authorization' => 'Bearer ' . ALMERIA24H_DEPLOY_TOKEN,
		);
	}

	$respuesta = wp_remote_post( ALMERIA24H_DEPLOY_HOOK, $argumentos );

	if ( is_wp_error( $respuesta ) ) {
		error_log( '[Almeria24h] No se pudo avisar del despliegue: ' . $respuesta->get_error_message() );
	}
}
add_action( 'almeria24h_lanzar_despliegue', 'almeria24h_lanzar_despliegue' );
