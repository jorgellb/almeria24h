document.addEventListener('click', (evento) => {
  const boton = evento.target.closest('.aa-medios');
  if (!boton) return;
  const campo = boton.closest('details').querySelector('textarea');
  const biblioteca = wp.media({
    title: 'Añadir imágenes o vídeos a la campaña',
    button: { text: 'Añadir estos archivos' },
    library: { type: ['image', 'video'] },
    multiple: true,
  });
  biblioteca.on('select', () => {
    const medios = biblioteca.state().get('selection').toJSON();
    // Se añaden al final: así se pueden juntar piezas de varias búsquedas.
    campo.value = [campo.value.trim(), ...medios.map((medio) => medio.url)].filter(Boolean).join('\n');
  });
  biblioteca.open();
});
