/**
 * Botones del asistente en la ficha de un medio (inc/medios-ia.php):
 * «Sugerir texto alternativo» en las fotos y «Transcribir» en los audios.
 *
 * La ficha la pinta la biblioteca cuando se abre, así que los clics se recogen
 * desde el documento. Lo que devuelve el gestor ya está guardado; aquí solo se
 * escribe en el campo de la ficha abierta para que se vea.
 */
(function () {
  'use strict';

  var CAMPOS = {
    alt: '[data-setting="alt"] textarea, [data-setting="alt"] input, #attachment_alt, textarea[name$="[image_alt]"]',
    transcripcion: '[data-setting="description"] textarea, #attachment_content, textarea[name$="[post_content]"]',
  };

  /* El campo de la misma ficha: el más cercano subiendo desde el botón. */
  function campoDe(boton, selector) {
    for (var nodo = boton.parentElement; nodo; nodo = nodo.parentElement) {
      var campo = nodo.querySelector(selector);
      if (campo) return campo;
    }
    return null;
  }

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest && evento.target.closest('button.almanzora-ia');
    if (!boton || boton.disabled) return;
    evento.preventDefault();

    var accion = boton.dataset.accion;
    var campo = campoDe(boton, CAMPOS[accion] || '');
    var estado = boton.parentElement.querySelector('.almanzora-ia-estado');
    if (accion === 'transcripcion' && campo && campo.value.trim() &&
        !window.confirm('Sustituirá la descripción actual. ¿Seguir?')) {
      return;
    }

    boton.disabled = true;
    if (estado) estado.textContent = accion === 'alt' ? 'Mirando la foto…' : 'Transcribiendo… puede tardar unos minutos.';

    window.wp.apiFetch({ path: '/almanzora/v1/medios/' + boton.dataset.id + '/' + accion, method: 'POST' })
      .then(function (respuesta) {
        var texto = accion === 'alt' ? respuesta.alt : respuesta.texto;
        if (campo) {
          campo.value = texto;
          // La biblioteca escucha «change» para dar el campo por cambiado.
          campo.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (estado) estado.textContent = accion === 'alt' ? 'Hecho. Revísalo: es una propuesta.' : 'Hecho.';
      })
      .catch(function (error) {
        if (estado) estado.textContent = (error && error.message) || 'No ha salido. Inténtalo otra vez.';
      })
      .finally(function () {
        boton.disabled = false;
      });
  });
})();
