import React, { useId } from 'react';
import '../../styles/contacto.css';

/**
 * Los iconos animados de la página de contacto, dibujados a mano en SVG.
 *
 * Un solo sistema para todos: rejilla de 48, trazo de 2,4 en la tinta del texto
 * (`currentColor`) y, en el azul de la marca, SOLO lo que se compra o lo que se
 * hace: la columna del banner lateral, las ondas de la cuña, el punto de la
 * grabación. Es la misma regla de las ilustraciones grandes (Ilustraciones.tsx)
 * y por eso la página se lee como una sola pieza.
 *
 * Cómo se mueven (las reglas están en styles/contacto.css):
 *   · Al entrar en pantalla, la tinta se dibuja a pluma (`.tz`, con
 *     `pathLength=1` para que todas tarden lo mismo sea cual sea su largo) y
 *     después se enciende lo azul (`.enc`).
 *   · Al acabar de dibujarse, lo azul hace su gesto una vez (`.gesto` + `.gesto-…`):
 *     las ondas emiten, la marquesina se desliza, la claqueta da el golpe.
 *     Con el ratón encima de su tarjeta, el gesto se repite.
 *   · Con «reducir movimiento» en el sistema, nada se mueve y todo está dibujado.
 *
 * Lo que dispara el dibujo es `data-visto`, que cada icono se pone a sí mismo
 * al entrar en pantalla (`dibujarAlVer`). Los de la cabecera, que están a la
 * vista desde el principio y van en HTML sin JavaScript, se dibujan al cargar
 * (`alCargar`).
 *
 * Son decorativos: llevan `aria-hidden`. Lo que dicen ya lo dice el texto.
 */

type Variables = Record<`--${string}`, string>;
const vars = (v: Variables) => v as React.CSSProperties;

/* ── Al entrar en pantalla ─────────────────────────────────────────────── */

let vigia: IntersectionObserver | null = null;

/**
 * Marca un dibujo con `data-visto` cuando entra en pantalla, y deja de mirarlo.
 *
 * Va como `ref` de cada SVG y no como un vigilante de toda la página porque
 * los iconos aparecen y desaparecen: el formulario se rehace al mandar otro
 * mensaje y un SVG nuevo que nadie mirara se quedaría sin dibujar para siempre.
 * Así, cada uno se apunta al montarse y se borra al desmontarse. El vigilante es
 * uno solo para todos.
 *
 * El atributo se pone a mano en el DOM y no con estado de React: React no lo
 * conoce, así que no lo quita al volver a pintar, y no hace falta repintar
 * nada para que empiece la animación.
 */
export function dibujarAlVer(el: Element | null): void | (() => void) {
  if (!el) return;
  if (typeof IntersectionObserver === 'undefined') {
    el.setAttribute('data-visto', '');
    return;
  }
  vigia ??= new IntersectionObserver(
    (entradas, yo) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        e.target.setAttribute('data-visto', '');
        yo.unobserve(e.target);
      }
    },
    /* Un poco antes del borde de abajo: que se dibuje cuando ya se ve entero
       y no a medio asomar, que es cuando nadie lo está mirando. */
    { rootMargin: '0px 0px -8% 0px', threshold: 0.5 },
  );
  vigia.observe(el);
  return () => vigia?.unobserve(el);
}

/** Un trazo de tinta que se dibuja. `r` es su retraso, en segundos. */
const T: React.FC<{
  d: string;
  r?: number;
  suave?: boolean;
  grueso?: boolean;
  relleno?: string;
}> = ({ d, r = 0, suave, grueso, relleno }) => (
  <path
    d={d}
    pathLength={1}
    className={`tz${suave ? ' suave' : ''}`}
    strokeWidth={grueso ? 3.4 : undefined}
    fill={relleno}
    style={r ? vars({ '--d': `${r}s` }) : undefined}
  />
);

/** El gesto de un grupo, con su desfase dentro del icono. */
const M: React.FC<{
  gesto: string;
  m?: number;
  origen?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ gesto, m = 0, origen, className = '', children }) => (
  <g
    className={`gesto gesto-${gesto} ${className}`}
    style={
      m || origen
        ? {
            ...vars(m ? { '--m': `${m}s` } : {}),
            /* Un giro sobre un punto del dibujo (la bisagra de la claqueta, el
               eje del reloj) se mide en la rejilla de 48, no en la caja del
               grupo. */
            ...(origen ? { transformOrigin: origen, transformBox: 'view-box' } : {}),
          }
        : undefined
    }
  >
    {children}
  </g>
);

/** Lo que va en azul de marca. */
const Azul: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <g className="ic-marca">{children}</g>
);

const Lienzo: React.FC<{ children: React.ReactNode; alCargar?: boolean; className?: string }> = ({
  children,
  alCargar,
  className = '',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`ic${alCargar ? ' ic-al-cargar' : ''}${className ? ' ' + className : ''}`}
    data-dibujo={alCargar ? undefined : ''}
    ref={alCargar ? undefined : dibujarAlVer}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** La ficha blanca donde va cada icono. */
export const Ficha: React.FC<{
  children: React.ReactNode;
  peque?: boolean;
  className?: string;
}> = ({ children, peque, className = '' }) => (
  <span className={`ficha-ic${peque ? ' peque' : ''}${className ? ' ' + className : ''}`}>
    {children}
  </span>
);

/* ── Piezas que se repiten ─────────────────────────────────────────────── */

/** Una página web vista de frente: el marco y la barra de arriba. */
const Pagina = () => (
  <>
    <T d="M8 9h32a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" />
    <T d="M5 16h38" r={0.2} />
  </>
);

/** Una hoja con la esquina doblada. */
const Hoja = () => (
  <>
    <T d="M12 5h17l9 9v27a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" />
    <T d="M29 5v6a3 3 0 0 0 3 3h6" r={0.25} />
  </>
);

/* ── Servicios: publicidad en el diario ─────────────────────────────────── */

const Lateral = () => (
  <>
    <Pagina />
    <T d="M10 22h17" r={0.35} suave />
    <T d="M10 27h14" r={0.45} suave />
    <T d="M10 32h16" r={0.55} suave />
    <Azul>
      <M gesto="sube">
        <rect
          className="enc"
          x="32"
          y="20.5"
          width="6"
          height="14"
          rx="1.5"
          fill="currentColor"
          stroke="none"
        />
      </M>
    </Azul>
  </>
);

const Banda = () => (
  <>
    <Pagina />
    <T d="M10 21h26" r={0.35} suave />
    <Azul>
      <M gesto="entra">
        <rect
          className="enc"
          x="9"
          y="25"
          width="30"
          height="6.5"
          rx="1.5"
          fill="currentColor"
          stroke="none"
        />
      </M>
    </Azul>
    <T d="M10 35.5h18" r={0.55} suave />
  </>
);

const Marquesina = () => {
  const recorte = 'marq' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <>
      <defs>
        <clipPath id={recorte}>
          <rect x="6" y="17" width="36" height="14" rx="2.5" />
        </clipPath>
      </defs>
      <T d="M8 8.5h20" r={0.3} suave />
      <T d="M8 15h32a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V19a4 4 0 0 1 4-4z" />
      <T d="M8 39.5h28" r={0.4} suave />
      <Azul>
        <g clipPath={`url(#${recorte})`}>
          {/* Cinco piezas a 12 de distancia: corridas 12 hacia la izquierda, la
              tira queda igual que al principio y el bucle no salta. */}
          <M gesto="desliza">
            {[-4, 8, 20, 32, 44].map((x) => (
              <rect
                key={x}
                className="enc"
                x={x}
                y="20"
                width="8.5"
                height="8"
                rx="1.8"
                fill="currentColor"
                stroke="none"
              />
            ))}
          </M>
        </g>
      </Azul>
    </>
  );
};

const Seccion = () => (
  <>
    <T d="M5 13a3 3 0 0 1 3-3h9l4 4h19a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />
    <T d="M5 19h38" r={0.25} />
    <T d="M11 25h14" r={0.4} suave />
    <T d="M11 30.5h9" r={0.5} suave />
    <Azul>
      <M gesto="sello">
        <circle className="enc" cx="34" cy="31" r="7" fill="currentColor" stroke="none" />
        <path
          className="enc"
          d="M30.8 31.2l2.2 2.2 4.2-4.6"
          stroke="var(--ic-fondo)"
          strokeWidth="2.2"
        />
      </M>
    </Azul>
  </>
);

/* ── Servicios: radio ───────────────────────────────────────────────────── */

const Cuna = () => (
  <>
    <T d="M19.5 11a4.5 4.5 0 0 1 9 0v9a4.5 4.5 0 0 1-9 0z" />
    <T d="M15 20a9 9 0 0 0 18 0" r={0.25} />
    <T d="M24 29v7.5M18 36.5h12" r={0.4} />
    <Azul>
      <M gesto="onda">
        <T d="M35.3 9.5a13 13 0 0 1 0 13M12.7 9.5a13 13 0 0 0 0 13" r={0.6} />
      </M>
      <M gesto="onda" m={0.25}>
        <T d="M39.6 7a18 18 0 0 1 0 18M8.4 7a18 18 0 0 0 0 18" r={0.75} />
      </M>
    </Azul>
  </>
);

const Mencion = () => (
  <>
    <T d="M9 8h30a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H23l-8 7v-7H9a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" />
    <T d="M11.5 16h15" r={0.35} suave />
    <Azul>
      {/* Tu nombre, dicho en antena: la línea que se subraya. */}
      <M gesto="escribe">
        <T d="M11.5 22.5h21" r={0.55} grueso />
      </M>
      <M gesto="latido">
        <circle className="enc" cx="36" cy="16" r="2.4" fill="currentColor" stroke="none" />
      </M>
    </Azul>
  </>
);

const Espacio = () => (
  <>
    <T d="M24 13a14 14 0 1 1 0 28a14 14 0 1 1 0-28z" />
    <T d="M20.5 6.5h7M24 6.5V13" r={0.25} />
    <T d="M35 15.5l2.5-2.5" r={0.35} />
    <Azul>
      {/* La franja del reloj que lleva tu nombre. */}
      <T d="M24 17a10 10 0 0 1 8.66 15" r={0.5} grueso />
    </Azul>
    <M gesto="aguja" origen="24px 27px">
      <T d="M24 27v-8" r={0.65} />
    </M>
    <circle className="enc" cx="24" cy="27" r="1.7" fill="currentColor" stroke="none" />
  </>
);

/* ── Servicios: contenido de marca ──────────────────────────────────────── */

const ReportajeIcono = () => (
  <>
    <Hoja />
    <Azul>
      <rect
        className="enc"
        x="14"
        y="17"
        width="15"
        height="4.5"
        rx="1.2"
        fill="currentColor"
        stroke="none"
      />
    </Azul>
    <M gesto="escribe">
      <T d="M14.5 27h18" r={0.45} suave />
    </M>
    <M gesto="escribe" m={0.15}>
      <T d="M14.5 32h18" r={0.55} suave />
    </M>
    <M gesto="escribe" m={0.3}>
      <T d="M14.5 37h11" r={0.65} suave />
    </M>
  </>
);

const Entrevista = () => (
  <>
    <M gesto="alterna">
      <T d="M7 8h20a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H15.5l-5.5 5v-5H7a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z" />
      <T d="M10 14h14M10 18h9" r={0.3} suave />
    </M>
    <Azul>
      <M gesto="alterna" m={0.6}>
        <T
          d="M23 26h18a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-2.5v4.5L34 39H23a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z"
          r={0.45}
        />
        <T d="M25 31h13M25 35h8" r={0.65} />
      </M>
    </Azul>
  </>
);

const Podcast = () => (
  <>
    <T d="M6 31v-6a18 18 0 0 1 36 0v6" />
    <T d="M9 27h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z" r={0.3} />
    <T d="M39 27h-2a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2a3 3 0 0 0 3-3v-7a3 3 0 0 0-3-3z" r={0.3} />
    <Azul>
      {(
        [
          [18, 2.5],
          [21, 5],
          [24, 7],
          [27, 4.5],
          [30, 2.5],
        ] as const
      ).map(([x, h], i) => (
        <M key={x} gesto="barra" m={i * 0.12}>
          <T d={`M${x} ${33.5 - h}v${2 * h}`} r={0.5 + i * 0.05} />
        </M>
      ))}
    </Azul>
  </>
);

/* ── Servicios: producción y cobertura ──────────────────────────────────── */

const Camara = () => (
  <>
    <T d="M8 15h6.5l3-4h13l3 4H40a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3z" />
    <T d="M24 19.5a7.5 7.5 0 1 1 0 15a7.5 7.5 0 1 1 0-15z" r={0.3} />
    <T d="M9.5 20h3" r={0.45} suave />
    <Azul>
      <circle className="enc" cx="24" cy="27" r="3.2" fill="currentColor" stroke="none" />
      <M gesto="flash">
        <T d="M39 2.5v3.5M45.5 9h-3.5M43.6 4.4l-2.5 2.5" r={0.6} />
      </M>
    </Azul>
  </>
);

const Directo = () => (
  <>
    <T d="M7 8h34a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z" />
    <T d="M24 34v5.5M17 39.5h14" r={0.3} />
    <Azul>
      <M gesto="latido">
        <circle className="enc" cx="24" cy="21" r="3.4" fill="currentColor" stroke="none" />
      </M>
      <M gesto="onda">
        <T d="M29.7 15.3a8 8 0 0 1 0 11.4M18.3 15.3a8 8 0 0 0 0 11.4" r={0.55} />
      </M>
      <M gesto="onda" m={0.25}>
        <T d="M33.9 11.1a14 14 0 0 1 0 19.8M14.1 11.1a14 14 0 0 0 0 19.8" r={0.7} />
      </M>
    </Azul>
  </>
);

const Claqueta = () => (
  <>
    <T d="M6 21h36v16a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" />
    <T d="M11 28h12M11 33h18" r={0.4} suave />
    {/* El brazo, abierto; el gesto lo cierra de golpe sobre su bisagra. */}
    <M gesto="claqueta" origen="6px 21px">
      <g transform="rotate(-12 6 21)">
        <T d="M6 14h36v7H6z" r={0.2} />
        <Azul>
          <T d="M13 14l-3.5 7M21 14l-3.5 7M29 14l-3.5 7M37 14l-3.5 7" r={0.5} />
        </Azul>
      </g>
    </M>
  </>
);

/* ── A medida y tarifas ─────────────────────────────────────────────────── */

const AMedida = () => (
  <>
    <T d="M7 14h34M7 24h34M7 34h34" />
    <Azul>
      {(
        [
          [17, 14, '7px', 0],
          [31, 24, '-8px', 0.15],
          [21, 34, '9px', 0.3],
        ] as const
      ).map(([cx, cy, recorrido, m]) => (
        <g
          key={cy}
          className="gesto gesto-perilla"
          style={vars({ '--recorrido': recorrido, '--m': `${m}s` })}
        >
          <circle
            className="enc"
            cx={cx}
            cy={cy}
            r="3.8"
            fill="currentColor"
            stroke="var(--ic-fondo)"
            strokeWidth="2"
          />
        </g>
      ))}
    </Azul>
  </>
);

const Etiqueta = () => (
  <M gesto="columpio" origen="34px 14px">
    <T d="M26 6h13a3 3 0 0 1 3 3v13L22 42 6 26z" />
    <T d="M15.5 25.5l7 7" r={0.35} suave />
    <Azul>
      <circle className="enc" cx="34" cy="14" r="3" fill="currentColor" stroke="none" />
    </Azul>
  </M>
);

/* ── Intenciones del formulario ─────────────────────────────────────────── */

const Megafono = () => (
  <>
    <T d="M8 19.5h5l17-8.5v26l-17-8.5H8a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" />
    <T d="M13 28.5l2.6 9.5h4.2l-2-8" r={0.3} />
    <Azul>
      <M gesto="onda">
        <T d="M35 19a7 7 0 0 1 0 10" r={0.55} />
      </M>
      <M gesto="onda" m={0.25}>
        <T d="M39 15a12.5 12.5 0 0 1 0 18" r={0.7} />
      </M>
    </Azul>
  </>
);

const Noticia = () => (
  <>
    <T d="M8 8h22a2 2 0 0 1 2 2v26a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a2 2 0 0 1 2-2z" />
    <T d="M11 14h16" r={0.25} />
    <T d="M11 19h7v6h-7z" r={0.35} suave />
    <T d="M21.5 19.5h5.5M21.5 24h5.5M11 30h12M11 34h8" r={0.45} suave />
    <Azul>
      <M gesto="lapiz">
        <g transform="rotate(-45 32 30)">
          <T
            d="M26 27h16a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H26l-5-3z"
            r={0.6}
            relleno="var(--ic-fondo)"
          />
          <T d="M39 27v6" r={0.8} />
        </g>
      </M>
    </Azul>
  </>
);

const Sello = () => (
  <>
    <T d="M11 5h17l9 9v26a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" />
    <T d="M28 5v6a3 3 0 0 0 3 3h6" r={0.25} />
    <T d="M13 18h11M13 23h17M13 28h9" r={0.4} suave />
    <Azul>
      <M gesto="sello">
        <T d="M29 39.5l-1.5 5.5M35 39.5l1.5 5.5" r={0.7} />
        <circle className="enc" cx="32" cy="34" r="7" fill="currentColor" stroke="none" />
        <path
          className="enc"
          d="M28.8 34.2l2.2 2.2 4.2-4.6"
          stroke="var(--ic-fondo)"
          strokeWidth="2.2"
        />
      </M>
    </Azul>
  </>
);

/* ── Canales de la cabecera ─────────────────────────────────────────────── */

const Correo = () => (
  <>
    <Azul>
      {/* La carta va detrás del sobre, que la tapa con el color de la ficha. */}
      <M gesto="carta">
        <T d="M13 7h22v15H13z" r={0.45} relleno="var(--ic-fondo)" />
        <T d="M17 11.5h14M17 15.5h9" r={0.6} />
      </M>
    </Azul>
    <T
      d="M7 14h34a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3z"
      relleno="var(--ic-fondo)"
    />
    <T d="M5 16l19 13 19-13" r={0.3} />
  </>
);

const Telefono = () => (
  <>
    <M gesto="timbre">
      <T d="M13 7l6 1.5 1.5 7-4 3a22 22 0 0 0 13 13l3-4 7 1.5L41 35c-1 3-4 5-7 5C20 40 8 28 8 14c0-3 2-6 5-7z" />
    </M>
    <Azul>
      <M gesto="onda">
        <T d="M28 12.5a7.5 7.5 0 0 1 7.5 7.5" r={0.5} />
      </M>
      <M gesto="onda" m={0.2}>
        <T d="M28 6a14 14 0 0 1 14 14" r={0.65} />
      </M>
    </Azul>
  </>
);

const Antena = () => (
  <>
    <T d="M24 21v14M18 39.5l6-6 6 6" r={0.2} />
    <Azul>
      <circle className="enc" cx="24" cy="17" r="3" fill="currentColor" stroke="none" />
      {/* La emisora está en el aire siempre: estas ondas no esperan al ratón. */}
      <M gesto="onda" className="gesto-siempre">
        <T d="M29.4 12.5a7 7 0 0 1 0 9M18.6 12.5a7 7 0 0 0 0 9" r={0.45} />
      </M>
      <M gesto="onda" m={0.35} className="gesto-siempre">
        <T d="M33.2 9.3a12 12 0 0 1 0 15.4M14.8 9.3a12 12 0 0 0 0 15.4" r={0.6} />
      </M>
    </Azul>
  </>
);

/* ── Repartos ───────────────────────────────────────────────────────────── */

const POR_SERVICIO: Record<string, React.FC> = {
  lateral: Lateral,
  billboard: Banda,
  marquesina: Marquesina,
  seccion: Seccion,
  cuna: Cuna,
  mencion: Mencion,
  'patrocinio-espacio': Espacio,
  reportaje: ReportajeIcono,
  entrevista: Entrevista,
  podcast: Podcast,
  cobertura: Camara,
  directo: Directo,
  audiovisual: Claqueta,
};

const POR_INTENCION: Record<string, React.FC> = {
  anunciarse: Megafono,
  redaccion: Noticia,
  institucional: Sello,
};

const POR_CANAL = { correo: Correo, telefono: Telefono, radio: Antena } as const;

interface Comun {
  alCargar?: boolean;
  className?: string;
}

/** El de un servicio del catálogo. Uno que aún no tenga dibujo sale con el de «a medida». */
export const IconoServicio: React.FC<Comun & { id: string }> = ({ id, ...resto }) => {
  const Dibujo = POR_SERVICIO[id] ?? AMedida;
  return (
    <Lienzo {...resto}>
      <Dibujo />
    </Lienzo>
  );
};

export const IconoIntencion: React.FC<Comun & { id: string }> = ({ id, ...resto }) => {
  const Dibujo = POR_INTENCION[id] ?? Megafono;
  return (
    <Lienzo {...resto}>
      <Dibujo />
    </Lienzo>
  );
};

export const IconoCanal: React.FC<Comun & { tipo: keyof typeof POR_CANAL }> = ({
  tipo,
  ...resto
}) => {
  const Dibujo = POR_CANAL[tipo];
  return (
    <Lienzo {...resto}>
      <Dibujo />
    </Lienzo>
  );
};

/**
 * La ficha con el icono de un canal, para la cabecera.
 *
 * Va junta en un solo componente porque la cabecera es HTML de Astro: un
 * componente de React metido dentro de otro como hijo llega envuelto en una
 * etiqueta propia de Astro, y esa envoltura descuadra la ficha.
 */
export const FichaCanal: React.FC<{ tipo: keyof typeof POR_CANAL }> = ({ tipo }) => (
  <Ficha>
    <IconoCanal tipo={tipo} alCargar />
  </Ficha>
);

export const IconoAMedida: React.FC<Comun> = (props) => (
  <Lienzo {...props}>
    <AMedida />
  </Lienzo>
);

export const IconoTarifas: React.FC<Comun> = (props) => (
  <Lienzo {...props}>
    <Etiqueta />
  </Lienzo>
);

/** La marca de «recibido»: el círculo se enciende y la palomita se dibuja encima. */
export const IconoHecho: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    className={`ic ic-al-cargar ${className}`}
    aria-hidden="true"
    focusable="false"
  >
    <circle className="enc" cx="24" cy="24" r="22" fill="currentColor" />
    <path
      d="M14.5 24.5l6.5 6.5 12.5-13.5"
      pathLength={1}
      className="tz"
      stroke="#fff"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={vars({ '--d': '0.45s' })}
    />
  </svg>
);
