document.addEventListener('click', (evento) => {
  const boton = evento.target.closest('.aa-medios');
  if (!boton) return;
  const campo = boton.closest('details').querySelector('textarea');
  const biblioteca = wp.media({
    title: 'Seleccionar imágenes o vídeos de la campaña',
    button: { text: 'Usar estos archivos' },
    library: { type: ['image', 'video'] },
    multiple: true,
  });
  biblioteca.on('select', () => {
    const medios = biblioteca.state().get('selection').toJSON();
    campo.value = medios.map((medio) => medio.url).join('\n');
  });
  biblioteca.open();
});
