/**
 * «¿En qué sección va?»: el desplegable del editor de noticias (inc/seccion.php).
 *
 * Una noticia va en una sola de las cinco secciones con bloque en la portada (Agricultura,
 * Turismo, Sucesos, Cultura, Actividades) o en ninguna («Solo Noticias»). Elegir una cambia
 * las categorías de la noticia: quita las otras secciones y deja los pueblos y lo demás.
 * Las cinco casillas ya no salen en la lista de categorías del editor.
 *
 * Si una noticia antigua está en varias, el desplegable lo dice: la web no la pone en ningún
 * bloque de sección hasta que se elija una (sigue en «Noticias», por fecha).
 */
(function (raiz) {
  'use strict';

  var VARIAS = '__varias';

  function idsDe(secciones) {
    return secciones.map(function (s) {
      return s.id;
    });
  }

  /** 0 si la noticia no está en ninguna sección, su id si en una, la lista si en varias. */
  function seccionActual(categorias, secciones) {
    var ids = idsDe(secciones);
    var suyas = (categorias || []).filter(function (id, i, lista) {
      return ids.indexOf(id) !== -1 && lista.indexOf(id) === i;
    });
    if (suyas.length === 0) return 0;
    if (suyas.length === 1) return suyas[0];
    return suyas;
  }

  /** Las categorías con `elegida` como única sección (0: ninguna). Nunca deja la noticia sin categoría. */
  function categoriasCon(categorias, elegida, secciones, porDefecto) {
    var ids = idsDe(secciones);
    var resto = (categorias || []).filter(function (id) {
      return ids.indexOf(id) === -1;
    });
    if (elegida && ids.indexOf(elegida) !== -1) resto.push(elegida);
    if (resto.length === 0 && porDefecto) resto.push(porDefecto);
    return resto;
  }

  function nombres(ids, secciones) {
    var lista = ids.map(function (id) {
      var s = secciones.filter(function (x) {
        return x.id === id;
      })[0];
      return s ? s.nombre : String(id);
    });
    return lista.length > 1 ? lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1] : lista.join('');
  }

  raiz.almanzoraSeccion = { seccionActual: seccionActual, categoriasCon: categoriasCon };

  var wp = raiz.wp;
  var datos = raiz.almanzoraSecciones;
  if (!wp || !wp.plugins || !wp.data || !wp.element || !wp.components) return;
  if (!wp.editor || !wp.editor.PluginDocumentSettingPanel) return;
  if (!datos || !datos.secciones || datos.secciones.length === 0) return;

  var el = wp.element.createElement;
  var Panel = wp.editor.PluginDocumentSettingPanel;
  var SelectControl = wp.components.SelectControl;

  function SeccionDeLaNoticia() {
    var estado = wp.data.useSelect(function (select) {
      var editor = select('core/editor');
      return {
        tipo: editor.getCurrentPostType(),
        categorias: editor.getEditedPostAttribute('categories') || [],
      };
    }, []);
    var editPost = wp.data.useDispatch('core/editor').editPost;
    if (estado.tipo !== 'post') return null;

    var actual = seccionActual(estado.categorias, datos.secciones);
    var opciones = [{ label: 'Solo Noticias', value: '0' }].concat(
      datos.secciones.map(function (s) {
        return { label: s.nombre, value: String(s.id) };
      })
    );
    var valor = String(actual);
    var ayuda =
      'Una sola. Además de en «Noticias», sale en el bloque de esa sección en la portada. Si no es de ninguna, «Solo Noticias».';
    if (Array.isArray(actual)) {
      valor = VARIAS;
      opciones.unshift({ label: 'Varias: ' + nombres(actual, datos.secciones) + ' (elige una)', value: VARIAS, disabled: true });
      ayuda = 'Está en varias secciones y por eso no sale en ningún bloque de sección de la portada. Elige la buena.';
    }

    return el(
      Panel,
      { name: 'almanzora-seccion', title: '¿En qué sección va?', className: 'almanzora-seccion' },
      el(SelectControl, {
        label: 'Sección',
        hideLabelFromVision: true,
        value: valor,
        options: opciones,
        help: ayuda,
        __nextHasNoMarginBottom: true,
        __next40pxDefaultSize: true,
        onChange: function (nuevo) {
          if (nuevo === VARIAS) return;
          editPost({ categories: categoriasCon(estado.categorias, Number(nuevo), datos.secciones, datos.porDefecto) });
        },
      })
    );
  }

  wp.plugins.registerPlugin('almanzora-seccion', { render: SeccionDeLaNoticia });
})(window);
