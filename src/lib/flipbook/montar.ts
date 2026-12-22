/**
 * Busca en la página las tarjetas de libro (`.almanzora-flipbook[data-pdf]`) y
 * monta el libro de cada una cuando se acerca a la pantalla. El visor y PDF.js
 * pesan: solo se descargan en una página con libro y al ir a verlo, como hacía
 * el plugin. Si algo falla antes de montar, la tarjeta del PDF sigue ahí.
 */
const MONTADOS = new WeakSet<HTMLElement>();

function cargar(tarjeta: HTMLElement): void {
  if (MONTADOS.has(tarjeta)) return;
  MONTADOS.add(tarjeta);
  import('./visor')
    .then(({ montarLibro }) => montarLibro(tarjeta))
    .catch((error) => console.error('[libro]', error));
}

export function montarLibros(): void {
  const tarjetas = [...document.querySelectorAll<HTMLElement>('.almanzora-flipbook[data-pdf]')];
  if (!tarjetas.length) return;
  if (!('IntersectionObserver' in window)) {
    tarjetas.forEach(cargar);
    return;
  }
  for (const tarjeta of tarjetas) {
    const vigia = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return;
        vigia.disconnect();
        cargar(tarjeta);
      },
      // En la portada del diario (data-pagina), solo al verlo: la abre todo el mundo y el libro son megas.
      { rootMargin: tarjeta.dataset.pagina ? '0px' : '600px 0px' },
    );
    vigia.observe(tarjeta);
  }
}
