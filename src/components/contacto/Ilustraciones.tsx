import React from 'react';
import type { Familia } from '../../lib/comercial/servicios';
import { dibujarAlVer } from './Iconos';

/**
 * Las ilustraciones de las familias comerciales, dibujadas a mano en SVG.
 *
 * No son iconos. Un icono de pantalla junto a «publicidad en el diario» no
 * añade nada que no diga ya el rótulo; lo que un comercio local pregunta
 * siempre —por teléfono, y cuesta media conversación explicarlo— es DÓNDE sale
 * exactamente lo suyo. La primera de estas cuatro es un plano de la portada con
 * los huecos marcados, y contesta esa pregunta de un vistazo.
 *
 * Por qué SVG dibujado y no imágenes:
 *
 *   · Pesan cientos de bytes. Esta página tiene que abrir rápido en el móvil de
 *     alguien que está decidiendo si nos escribe.
 *   · Se pintan con `currentColor`, así que siguen el tema claro y el oscuro
 *     sin dos versiones que mantener.
 *   · No caducan. Una captura de la portada habría que rehacerla cada vez que
 *     se toca la maqueta, y en cuanto se quedara vieja estaríamos enseñando
 *     algo que el diario ya no hace.
 *
 * El azul de marca se usa SÓLO en lo que se vende. En el plano, eso significa
 * que lo azul son los huecos publicitarios y lo gris es el periódico: sin ese
 * contraste el dibujo sería una maqueta bonita en vez de una explicación.
 */

/**
 * La tinta de marca, como CLASE y no como color fijo.
 *
 * El azul del diario no es el mismo en los dos temas: `brand-600` sobre el
 * papel claro y `brand-500`, más luminoso, sobre el fondo oscuro. Escribiendo
 * el color a pelo en el SVG, las ilustraciones se quedarían con el azul oscuro
 * en modo noche, que sobre zinc-950 casi no se ve.
 *
 * Se resuelve envolviendo lo que va en marca dentro de un `<g>` con esta clase
 * y pintándolo con `currentColor`: el grupo cambia de tinta con el tema y todo
 * lo que lleva dentro le sigue, sin duplicar ni un dibujo.
 */
const MARCA = 'text-brand-600 dark:text-brand-500';

/**
 * Lo que comparten las cuatro para moverse (reglas en styles/contacto.css):
 * llegan por piezas al entrar en pantalla, cada una en su turno (`--d`), y
 * después se quedan quietas salvo lo que está en el aire —las ondas de la
 * radio y el piloto de grabación—.
 */
const VIVA = { 'data-dibujo': '', ref: dibujarAlVer } as const;
const turno = (segundos: number) => ({ '--d': `${segundos}s` }) as React.CSSProperties;

interface Props {
  className?: string;
}

/* ── Web: el plano de la portada ────────────────────────────────────────── */

/**
 * Dónde cae cada formato en la página, a escala aproximada.
 *
 * Las proporciones son las de verdad —el faldón es alto y estrecho, la banda
 * central cruza el ancho, la marquesina son piezas pequeñas en fila—, porque el
 * dibujo tiene que servir para que alguien reconozca su hueco cuando luego mire
 * la portada. Un esquema que miente en las proporciones enseña mal.
 */
export const PlanoWeb: React.FC<Props> = ({ className = '' }) => (
  <svg viewBox="0 0 160 120" className={`ilu ${className}`} role="img" aria-label="Plano de la portada con los huecos publicitarios marcados" {...VIVA}>
    {/* La página */}
    <rect x="2" y="2" width="156" height="116" rx="9" fill="currentColor" opacity="0.035" />
    <rect x="2" y="2" width="156" height="116" rx="9" fill="none" stroke="currentColor" strokeOpacity="0.18" />

    {/* Mancheta */}
    <rect x="12" y="11" width="60" height="7" rx="2" fill="currentColor" opacity="0.35" />
    <rect x="118" y="12" width="30" height="5" rx="2" fill="currentColor" opacity="0.14" />

    {/* Los dos faldones laterales */}
    <g className={MARCA}>
      <rect className="ilu-hueco" style={turno(0.1)} x="10" y="26" width="17" height="80" rx="3" fill="currentColor" opacity="0.9" />
      <rect className="ilu-hueco" style={turno(0.2)} x="133" y="26" width="17" height="80" rx="3" fill="currentColor" opacity="0.9" />
    </g>

    {/* La columna central: titular, foto, banda y marquesina */}
    <rect x="33" y="26" width="72" height="5" rx="2" fill="currentColor" opacity="0.4" />
    <rect x="33" y="34" width="52" height="5" rx="2" fill="currentColor" opacity="0.28" />
    <rect x="33" y="45" width="94" height="28" rx="3" fill="currentColor" opacity="0.12" />

    <g className={MARCA}>
      {/* Banda central: el formato grande */}
      <rect className="ilu-hueco" style={turno(0.45)} x="33" y="78" width="94" height="11" rx="2" fill="currentColor" />

      {/* Marquesina: piezas en fila, la última cortada porque se desliza */}
      <rect className="ilu-hueco" style={turno(0.6)} x="33" y="94" width="27" height="12" rx="2" fill="currentColor" opacity="0.75" />
      <rect className="ilu-hueco" style={turno(0.7)} x="63" y="94" width="27" height="12" rx="2" fill="currentColor" opacity="0.55" />
      <rect className="ilu-hueco" style={turno(0.8)} x="93" y="94" width="27" height="12" rx="2" fill="currentColor" opacity="0.35" />
      <rect className="ilu-hueco" style={turno(0.9)} x="123" y="94" width="4" height="12" rx="1" fill="currentColor" opacity="0.18" />
    </g>
  </svg>
);

/* ── Radio: la emisión ──────────────────────────────────────────────────── */

/**
 * Antena, ondas y forma de onda.
 *
 * Las arcadas van de más opaca a más tenue hacia fuera: es lo que se lee como
 * «esto sale de aquí y llega lejos» en lugar de como tres semicírculos sueltos.
 */
export const OndasRadio: React.FC<Props> = ({ className = '' }) => (
  <svg viewBox="0 0 160 120" className={`ilu ${className}`} role="img" aria-label="Antena emitiendo ondas de radio" {...VIVA}>
    {[
      { r: 16, o: 0.85 },
      { r: 27, o: 0.5 },
      { r: 38, o: 0.28 },
      { r: 49, o: 0.14 },
    ].map(({ r, o }, i) => (
      <g
        key={r}
        className={`${MARCA} ilu-onda`}
        style={{ '--m': `${i * 0.4}s` } as React.CSSProperties}
        stroke="currentColor" strokeOpacity={o} strokeWidth="2.5" fill="none" strokeLinecap="round">
        {/* Dos arcos simétricos, no un círculo: un círculo cerrado parece una
            diana y no una emisión saliendo de la antena. */}
        <path d={`M ${80 - r * 0.7} ${34 - r * 0.7} A ${r} ${r} 0 0 0 ${80 - r * 0.7} ${34 + r * 0.7}`} />
        <path d={`M ${80 + r * 0.7} ${34 - r * 0.7} A ${r} ${r} 0 0 1 ${80 + r * 0.7} ${34 + r * 0.7}`} />
      </g>
    ))}

    {/* El mástil */}
    <circle cx="80" cy="34" r="4.5" fill="currentColor" className={MARCA} />
    <path
      d="M80 39 L80 92 M68 104 L80 92 L92 104 M73 98 L87 98"
      stroke="currentColor"
      strokeOpacity="0.5"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />

    {/* Forma de onda: lo que suena */}
    <g stroke="currentColor" strokeOpacity="0.28" strokeWidth="2.5" strokeLinecap="round">
      {[
        [16, 8], [26, 16], [36, 5], [46, 12], [124, 12], [134, 5], [144, 16],
      ].map(([x, h]) => (
        <line key={x} x1={x} y1={110 - h} x2={x} y2={110 + h} />
      ))}
    </g>
  </svg>
);

/* ── Contenido: el reportaje ────────────────────────────────────────────── */

/**
 * Una pieza publicada, con la comilla de apertura encima.
 *
 * La comilla va en tinta de marca y montada sobre el texto porque es lo que
 * distingue esta familia de las otras: aquí no se compra un espacio, se compra
 * que el periódico cuente algo. La comilla es el signo de que hay una voz.
 */
export const Reportaje: React.FC<Props> = ({ className = '' }) => (
  <svg viewBox="0 0 160 120" className={`ilu ${className}`} role="img" aria-label="Página de reportaje con una comilla de apertura" {...VIVA}>
    <rect x="26" y="6" width="108" height="108" rx="8" fill="currentColor" opacity="0.035" />
    <rect x="26" y="6" width="108" height="108" rx="8" fill="none" stroke="currentColor" strokeOpacity="0.18" />

    {/* Antetítulo y titular */}
    <rect x="40" y="22" width="26" height="4" rx="2" fill="currentColor" className={MARCA} />
    <rect className="ilu-linea" style={turno(0.1)} x="40" y="32" width="80" height="6" rx="2" fill="currentColor" opacity="0.42" />
    <rect className="ilu-linea" style={turno(0.22)} x="40" y="42" width="58" height="6" rx="2" fill="currentColor" opacity="0.42" />

    {/* Foto */}
    <rect x="40" y="56" width="80" height="24" rx="3" fill="currentColor" opacity="0.12" />

    {/* Cuerpo */}
    {[86, 93, 100].map((y, i) => (
      <rect
        key={y}
        className="ilu-linea"
        style={turno(0.4 + i * 0.12)}
        x="40"
        y={y}
        width={i === 2 ? 46 : 80}
        height="3.5"
        rx="1.75"
        fill="currentColor"
        opacity="0.2"
      />
    ))}

    {/*
      La comilla como texto y no como trazado: el glifo existe en cualquier
      tipografía con gracia, así que sale bien dibujada en todos los sistemas
      sin que haya que mantener un path a mano.
    */}
    <text
      x="112"
      y="46"
      fontFamily="Georgia, 'Times New Roman', serif"
      fontSize="86"
      fontWeight="700"
      fill="currentColor"
      className={`${MARCA} ilu-comilla`}
      style={turno(0.75)}
      opacity="0.9"
    >
      &#8220;
    </text>
  </svg>
);

/* ── Producción: el diafragma ───────────────────────────────────────────── */

/**
 * Un diafragma de objetivo, con el punto de grabación.
 *
 * Las seis palas se generan girando la misma línea, no escritas a mano: así el
 * dibujo es exacto y cambiar el número de palas o el radio es tocar dos
 * números en vez de recalcular doce coordenadas con una calculadora al lado.
 */
export const Diafragma: React.FC<Props> = ({ className = '' }) => {
  const cx = 80;
  const cy = 58;
  const radio = 40;
  const palas = 6;

  const punto = (grados: number, r: number) => {
    const rad = ((grados - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] as const;
  };

  return (
    <svg viewBox="0 0 160 120" className={`ilu ${className}`} role="img" aria-label="Diafragma de objetivo fotográfico" {...VIVA}>
      <circle cx={cx} cy={cy} r={radio} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <circle cx={cx} cy={cy} r={radio - 5} fill="currentColor" opacity="0.04" />

      <g className="ilu-palas" style={turno(0.15)}>
        {Array.from({ length: palas }, (_, i) => {
        const a = (360 / palas) * i;
        /* Cada pala va de un vértice del hexágono interior al borde del
           círculo, desplazada un sexto: es lo que produce el escalonado del
           diafragma real en vez de una estrella simétrica. */
        const [x1, y1] = punto(a, radio - 5);
        const [x2, y2] = punto(a + 360 / palas, 15);
        return (
          <line
            key={a}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className={MARCA}
            stroke="currentColor"
            strokeOpacity={0.35 + (i % 2) * 0.35}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        );
        })}
      </g>

      <g className={MARCA}>
        <circle cx={cx} cy={cy} r="7" fill="currentColor" />

        {/* Punto de grabación: dice que esto también es directo, no sólo foto. */}
        <circle className="ilu-rec" cx="134" cy="20" r="5" fill="currentColor" />
        <circle cx="134" cy="20" r="9" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />
      </g>
    </svg>
  );
};

/* ── Trama de puntos para la cabecera ───────────────────────────────────── */

/**
 * Semitono, el punto de la impresión en hueco.
 *
 * Es el guiño de imprenta que ancla la página al oficio: un degradado de moda
 * habría quedado igual de vistoso en cualquier web de agencia, y ésta es la
 * página de un periódico. Va detrás del titular, muy tenue y sin capturar el
 * ratón, para dar profundidad sin robar atención.
 */
export const TramaPuntos: React.FC<Props> = ({ className = '' }) => (
  <svg className={className} aria-hidden="true" focusable="false">
    <defs>
      <pattern id="trama-contacto" width="14" height="14" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.6" fill="currentColor" />
      </pattern>
      {/* Se desvanece hacia la derecha para que no compita con el texto. */}
      <linearGradient id="trama-desvanecido" x1="0" y1="0" x2="1" y2="0.6">
        <stop offset="0%" stopColor="white" stopOpacity="0.9" />
        <stop offset="70%" stopColor="white" stopOpacity="0" />
      </linearGradient>
      <mask id="trama-mascara">
        <rect width="100%" height="100%" fill="url(#trama-desvanecido)" />
      </mask>
    </defs>
    <rect width="100%" height="100%" fill="url(#trama-contacto)" mask="url(#trama-mascara)" />
  </svg>
);

/* ── Reparto ────────────────────────────────────────────────────────────── */

export const ILUSTRACIONES: Record<Familia, React.FC<Props>> = {
  web: PlanoWeb,
  radio: OndasRadio,
  contenido: Reportaje,
  produccion: Diafragma,
};
