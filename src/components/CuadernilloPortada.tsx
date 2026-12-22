import React from 'react';
import { BookOpen } from 'lucide-react';
import { useVisitas, VisitasDeNavidad } from './VisitasDeNavidad';

/**
 * El cuadernillo del momento en la portada, justo encima de Comercial Vera
 * (Jorge, 22-dic: «para que los clientes lo vean»).
 *
 * Es una banda con la misma proporción que los banners centrales y entera es
 * un enlace a la página del cuadernillo. El libro que pasa páginas NO se monta
 * aquí: su PDF pesa casi 30 MB y la portada la abre todo el mundo.
 *
 * No lleva el rótulo «Publicidad» porque es una publicación de la casa.
 *
 * VA ESCRITO AQUÍ, como Comercial Vera. Para cambiar de cuadernillo se cambian
 * las constantes y las imágenes; para retirarlo, se quita de NewsPortal.tsx.
 */
const CUADERNILLO = {
  titulo: 'Especial Navidad 2026',
  cuando: 'Diciembre 2026',
  texto: 'Los programas de fiestas de nuestros pueblos y las felicitaciones de ayuntamientos, comercios y empresas.',
  enlace: '/especial-navidad-2026/',
};
const IMG = '/img/cuadernillo-navidad-2026';

/** Las páginas que asoman detrás de la portada, de la más escondida a la más visible. */
const ASOMAN = ['pagina-garrucha', 'pagina-turre', 'pagina-antas'];

export const CuadernilloPortada: React.FC = () => {
  const { banda, repetir, visitas } = useVisitas();

  return (
    <section aria-label={`Cuadernillo: ${CUADERNILLO.titulo}`} className="cuadernillo-portada @container mt-8">
      <a
        ref={banda}
        onPointerEnter={repetir}
        href={CUADERNILLO.enlace}
        className="cp-banda group relative flex min-h-52 items-center gap-4 overflow-hidden rounded-lg py-5 pl-12 pr-4 text-white focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-600 @2xl:aspect-[970/330] @2xl:min-h-0 @2xl:gap-0 @2xl:p-0"
      >
        <span aria-hidden="true" className="cp-libro relative block w-[28%] shrink-0 @2xl:h-full @2xl:w-1/2">
          {ASOMAN.map((nombre, i) => (
            <img
              key={nombre}
              src={`${IMG}/${nombre}.webp`}
              alt=""
              width={360}
              height={509}
              loading="lazy"
              decoding="async"
              className="cp-hoja hidden @2xl:block"
              style={{ '--n': ASOMAN.length - i } as React.CSSProperties}
            />
          ))}
          {/* Detrás de la tapa y delante de las páginas: es la tapa la que las esconde. */}
          <VisitasDeNavidad {...visitas} />
          <img
            src={`${IMG}/portada.webp`}
            alt=""
            width={480}
            height={679}
            loading="lazy"
            decoding="async"
            className="cp-tapa"
          />
        </span>

        <span className="relative flex min-w-0 flex-1 flex-col items-start @2xl:pr-8">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#e9c884]">
            Cuadernillo<span className="hidden @md:inline"> · {CUADERNILLO.cuando}</span>
          </span>
          <span className="font-serif-title mt-1.5 block text-2xl font-bold leading-tight @2xl:text-3xl @4xl:text-4xl">
            {CUADERNILLO.titulo}
          </span>
          <span className="mt-2 hidden text-[15px] leading-relaxed text-white/80 @md:block">{CUADERNILLO.texto}</span>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#e9c884] px-4 py-2 text-sm font-semibold text-[#0b1730] transition-colors group-hover:bg-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Abrir el cuadernillo
          </span>
        </span>
      </a>
    </section>
  );
};
