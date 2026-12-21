/**
 * Aviso en el editor de noticias cuando la foto destacada es pequeña (inc/foto-destacada.php).
 *
 * Google Discover solo enseña la foto en grande (la tarjeta que más se pulsa) si mide al
 * menos 1.200 px de ancho; con una más pequeña, la noticia sale con una miniatura o no
 * sale. El 21-dic, 32 de las últimas 60 noticias tenían la foto destacada por debajo.
 *
 * Es un aviso, no un bloqueo: si no hay otra foto, se publica igual. Se dice una vez por
 * foto; si la redacción lo cierra, no vuelve hasta que se elige otra.
 */
(function (raiz) {
  'use strict';

  var ANCHO_MINIMO = 1200;
  var AVISO = 'almanzora-foto-pequena';

  function miles(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /** El texto del aviso para una foto de ese ancho, o null si no hace falta. */
  function mensaje(ancho) {
    if (typeof ancho !== 'number' || !(ancho > 0) || ancho >= ANCHO_MINIMO) return null;
    return (
      'La foto destacada mide ' + miles(ancho) + ' px de ancho. Google Discover solo enseña en grande las de al menos ' +
      miles(ANCHO_MINIMO) + ' px: si tienes la misma foto más grande, súbela.'
    );
  }

  raiz.almanzoraFotoDestacada = { mensaje: mensaje, ANCHO_MINIMO: ANCHO_MINIMO };

  var wp = raiz.wp;
  if (!wp || !wp.data) return;

  /* Lo último que se avisó o se quitó: «id:ancho», o '' sin aviso. */
  var ultimo = null;

  wp.data.subscribe(function () {
    var editor = wp.data.select('core/editor');
    if (!editor || editor.getCurrentPostType() !== 'post') return;
    var id = editor.getEditedPostAttribute('featured_media');
    var medio = id ? wp.data.select('core').getMedia(id) : null;
    // La foto aún no ha llegado del gestor: se espera sin tocar nada.
    if (id && !medio) return;
    var ancho = medio && medio.media_details ? medio.media_details.width : undefined;
    var texto = mensaje(ancho);
    var clave = texto ? id + ':' + ancho : '';
    if (clave === ultimo) return;
    ultimo = clave;
    var avisos = wp.data.dispatch('core/notices');
    if (texto) {
      avisos.createWarningNotice(texto, { id: AVISO, isDismissible: true });
    } else {
      avisos.removeNotice(AVISO);
    }
  });
})(window);
