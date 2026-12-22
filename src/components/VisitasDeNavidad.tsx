import React, { useEffect, useRef } from 'react';

/**
 * Las visitas que asoman por detrás del cuadernillo de la portada (Jorge,
 * 22-dic): Papá Noel, el culete de un reno y, por fin, su cara.
 *
 * SALEN DE UNA EN UNA Y UNA SOLA VEZ, cuando el libro está listo y a la vista;
 * en el ordenador se repite al pasar el ratón. El reno se queda asomado. Con
 * «Reducir movimiento» se ve quieto y entero.
 *
 * DÓNDE: con el libro abierto a dos páginas hay sitio a los lados de la tapa, y
 * salen por detrás de ella; por eso se meten dentro del libro que monta el
 * visor. En el móvil la tapa llena el marco y asoman por encima de él.
 *
 * El estado va en `data-escena` y no en React: el nodo cambia de sitio, y React
 * no tiene que volver a pintarlo. Los movimientos, en flipbook.css (`.cp-visita`).
 */

/** De aquí para arriba se ven dos páginas. El mismo corte que en flipbook.css. */
const DOS_PAGINAS = '(min-width: 612px)';

const ROJO = '#c4302b';
const CREMA = '#fff6e6';
const PELO = '#9a6238';
const PELO_OSCURO = '#6f4324';
const TINTA = '#2a1a12';

const PapaNoel = () => (
  <svg viewBox="0 0 120 120">
    <path d="M54 12C32 6 12 22 11 46l13 2c3-13 11-18 24-18z" fill="#a32420" />
    <path d="M30 52C30 24 48 9 68 11c19 2 28 19 28 41z" fill={ROJO} />
    <circle cx="17" cy="51" r="9" fill={CREMA} />
    <ellipse cx="62" cy="72" rx="29" ry="22" fill="#f3c6a0" />
    <path d="M31 66c-5 30 11 51 31 51s36-21 31-51c-4 12-13 17-21 15-4-3-16-3-20 0-8 2-17-3-21-15z" fill={CREMA} />
    <path d="M55 90q7 7 14 0z" fill="#8f2320" />
    <path d="M62 82c-6-5-17-3-21 6 8 4 17 3 21-3 4 6 13 7 21 3-4-9-15-11-21-6z" fill="#fff" />
    <rect x="24" y="45" width="77" height="16" rx="8" fill={CREMA} />
    <circle cx="44" cy="77" r="5" fill="#e88f78" opacity=".7" />
    <circle cx="80" cy="77" r="5" fill="#e88f78" opacity=".7" />
    <g className="cp-ojos" fill={TINTA}>
      <circle cx="51" cy="70" r="3.4" />
      <circle cx="73" cy="70" r="3.4" />
    </g>
    <circle cx="62" cy="77" r="6" fill="#e39a7c" />
  </svg>
);

const CuleteDeReno = () => (
  <svg viewBox="0 0 120 120">
    <rect x="50" y="70" width="13" height="38" rx="6" fill={PELO_OSCURO} />
    <path d="M49 103h15v7a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" fill={TINTA} />
    <path d="M120 28C92 26 58 24 40 34 20 45 18 74 36 86c22 10 56 6 84 4z" fill={PELO} />
    <path d="M27 68c0 14 3 24 3 38h14c0-12 6-18 8-28z" fill={PELO} />
    <path d="M29 103h16v7a3 3 0 0 1-3 3H32a3 3 0 0 1-3-3z" fill={TINTA} />
    <path d="M27 50c-7 11-5 25 5 33 9-6 10-25-5-33z" fill="#e8c9a4" />
    <path d="M78 26c-3 21-3 43 0 65l42-1V28z" fill={ROJO} />
    <path d="M78 26c-3 21-3 43 0 65l6-.3c-3-22-3-43 0-64.400z" fill="#e9c884" />
    <g className="cp-cola">
      <path d="M36 42C24 40 14 30 15 17c12 0 22 8 26 20z" fill={PELO_OSCURO} />
      <path d="M31 37c-7-3-12-9-13-16 7 2 13 7 16 14z" fill={CREMA} />
    </g>
  </svg>
);

const CaraDeReno = () => (
  <svg viewBox="0 0 120 120">
    <g fill="none" stroke="#d9b27a" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M48 42C40 32 34 22 34 7M38 26C30 25 23 20 20 12M42 34c-8 2-15 0-20-5" />
      <path d="M74 42c8-10 14-20 14-35M84 26c8-1 15-6 18-14M80 34c8 2 15 0 20-5" />
    </g>
    <path d="M40 50C28 40 15 42 10 50c7 10 20 13 31 9z" fill={PELO_OSCURO} />
    <path d="M82 50c12-10 25-8 30 0-7 10-20 13-31 9z" fill={PELO_OSCURO} />
    {/* El cuello sigue hacia la derecha, más allá del dibujo, para perderse detrás de la tapa. */}
    <g className="cp-cuello">
      <path d="M44 86C46 112 74 126 150 132V92C116 94 92 92 80 80z" fill={PELO_OSCURO} />
      <path d="M89 89l14 3c-3 12-4 24-3 37l-16-4c-1-12 1-25 5-36z" fill={ROJO} />
    </g>
    <path d="M61 34c-18 0-26 12-24 28 1 11 5 18 7 27 2 10 8 15 17 15s15-5 17-15c2-9 6-16 7-27 2-16-6-28-24-28z" fill={PELO} />
    <ellipse cx="61" cy="87" rx="19" ry="16" fill="#e8c9a4" />
    <path d="M52 95q9 7 18 0" fill="none" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />
    <g className="cp-ojos" fill={TINTA}>
      <ellipse cx="49" cy="61" rx="4" ry="5" />
      <ellipse cx="73" cy="61" rx="4" ry="5" />
    </g>
    <circle cx="50.5" cy="59" r="1.4" fill="#fff" />
    <circle cx="74.5" cy="59" r="1.4" fill="#fff" />
    <circle className="cp-nariz" cx="61" cy="80" r="9.5" fill="#e0322b" />
    <ellipse cx="58" cy="76.5" rx="3" ry="2" fill="#fff" opacity=".75" />
  </svg>
);

export const VisitasDeNavidad: React.FC = () => {
  const nodo = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const visitas = nodo.current;
    const bloque = visitas?.parentElement;
    if (!visitas || !bloque) return;
    const corte = new AbortController();
    const { signal } = corte;
    const ancha = matchMedia(DOS_PAGINAS);
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let vigia: IntersectionObserver | undefined;

    const colocar = () => {
      const libro = bloque.querySelector('.aalfb-book');
      (ancha.matches && libro ? libro : bloque).append(visitas);
    };
    ancha.addEventListener('change', colocar, { signal });

    if (!quieto) visitas.dataset.escena = 'pendiente';
    bloque.addEventListener('aalfb:listo', (e) => {
      colocar();
      if (quieto) return;
      vigia = new IntersectionObserver((entradas) => {
        if (!entradas.some((x) => x.isIntersecting)) return;
        visitas.dataset.escena = 'jugando';
        vigia?.disconnect();
      }, { threshold: 0.6 });
      vigia.observe(e.target as Element);
    }, { signal });
    visitas.addEventListener('animationend', (e) => {
      // Los ojos y la nariz también avisan al acabar: solo cuenta la entrada del reno.
      if ((e.target as Element).classList.contains('cp-reno')) visitas.dataset.escena = 'quieta';
    }, { signal });
    bloque.addEventListener('pointerenter', (e) => {
      if (quieto || e.pointerType !== 'mouse' || visitas.dataset.escena !== 'quieta') return;
      visitas.dataset.repite = '';
      visitas.dataset.escena = 'jugando';
    }, { signal });

    return () => {
      corte.abort();
      vigia?.disconnect();
    };
  }, []);

  return (
    <span ref={nodo} className="cp-visitas" data-escena="quieta" aria-hidden="true">
      <span className="cp-visita cp-noel"><PapaNoel /></span>
      <span className="cp-visita cp-culete"><CuleteDeReno /></span>
      <span className="cp-visita cp-reno"><CaraDeReno /></span>
    </span>
  );
};
