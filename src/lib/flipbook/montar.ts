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
  const vigia = new IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        vigia.unobserve(entrada.target);
        cargar(entrada.target as HTMLElement);
      }
    },
    { rootMargin: '600px 0px' },
  );
  tarjetas.forEach((t) => vigia.observe(t));
}
