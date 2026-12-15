import React, { useEffect, useMemo, useState } from 'react';
import { Sun, Cloud, CloudRain, CloudLightning, Snowflake, CloudFog, Loader2, X, Droplets, Wind, Gauge, Sunrise, Thermometer } from 'lucide-react';
import { MUNICIPIOS_LEVANTE, VISTA, type MunicipioMapa } from '../data/levante';

/**
 * El tiempo en el Levante almeriense, sobre el mapa de sus catorce municipios.
 *
 * El mapa es un LOCALIZADOR, no un mapa de calor. La tentación era colorear
 * cada término por su temperatura, pero en una comarca de treinta kilómetros
 * las máximas de un día caben en tres o cuatro grados: una escala de color
 * ahí pinta diferencias que no existen y hace creer que Pulpí es «mucho más
 * cálido» que Vera porque le tocó un tono más oscuro. El dato va escrito, que
 * es exacto, y el color lo lleva el estado del cielo, que sí cambia de un
 * pueblo a otro y además viene con su icono: nunca sólo color.
 *
 * Los trazados son las lindes municipales reales (ver data/levante.ts), no un
 * esquema: quien vive aquí reconoce la forma de su término.
 */

interface DiaTiempo {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: string;
  lluviaMm: number | null;
}

interface Tiempo {
  municipio: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: string;
  /** Litros por metro cuadrado previstos hoy. */
  lluviaMm?: number | null;
  vientoKmh?: number | null;
  vientoDireccion?: string | null;
  humedadMax?: number | null;
  humedadMin?: number | null;
  sensacionMax?: number | null;
  sensacionMin?: number | null;
  uvMax?: number | null;
  proximos?: DiaTiempo[];
  actualizado: string;
}

interface Fila {
  codigo: string;
  nombre: string;
  tiempo: Tiempo | null;
  motivo?: string;
}

/** Cada familia de cielo con su icono y su color. El color nunca va solo. */
const CIELOS: Record<string, { Icono: typeof Sun; color: string; fondo: string; etiqueta: string }> = {
  sol: { Icono: Sun, color: 'text-amber-600 dark:text-amber-400', fondo: 'fill-amber-100 dark:fill-amber-950/40', etiqueta: 'Despejado' },
  nubes: { Icono: Cloud, color: 'text-slate-500 dark:text-slate-300', fondo: 'fill-slate-100 dark:fill-slate-800/60', etiqueta: 'Nuboso' },
  lluvia: { Icono: CloudRain, color: 'text-sky-600 dark:text-sky-400', fondo: 'fill-sky-100 dark:fill-sky-950/40', etiqueta: 'Lluvia' },
  tormenta: { Icono: CloudLightning, color: 'text-violet-600 dark:text-violet-400', fondo: 'fill-violet-100 dark:fill-violet-950/40', etiqueta: 'Tormenta' },
  nieve: { Icono: Snowflake, color: 'text-cyan-600 dark:text-cyan-300', fondo: 'fill-cyan-50 dark:fill-cyan-950/40', etiqueta: 'Nieve' },
  niebla: { Icono: CloudFog, color: 'text-zinc-500 dark:text-zinc-400', fondo: 'fill-zinc-100 dark:fill-zinc-800/60', etiqueta: 'Niebla' },
};
const cieloDe = (icono?: string) => CIELOS[icono ?? 'sol'] ?? CIELOS.sol;

const diaCorto = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' });

export const MapaTiempo: React.FC = () => {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [llenando, setLlenando] = useState(true);

  /*
    El servidor contesta al momento con lo que tenga: sólo hace esperar la
    primera vez, cuando la web acaba de arrancar y aún no ha preguntado a MET.

    Si falta algún municipio —MET falló en ese punto—, se enseña lo que hay y
    se vuelve a preguntar dos veces más, con calma, sin cartel de espera. Antes
    se preguntaba cada tres segundos durante cuatro minutos, y como el servidor
    salía a internet en cada pregunta, con el proveedor caído eso era insistirle
    ochenta veces por cada visita.
  */
  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout>;
    const ESPERAS = [15_000, 60_000];
    let vuelta = 0;

    const preguntar = () => {
      fetch('/api/tiempo/levante.json', { cache: 'no-store' })
        .then((r) => {
          if (!r.ok) throw new Error(`respuesta ${r.status}`);
          return r.json();
        })
        .then((d) => {
          if (!vivo) return;
          const municipios: Fila[] = d.municipios ?? [];
          setFilas(municipios);
          setLlenando(false);
          setError(
            municipios.some((m) => m.tiempo)
              ? null
              : 'La predicción no está disponible ahora mismo. Vuelve a intentarlo en unos minutos.'
          );
          if (!d.completo && vuelta < ESPERAS.length) reloj = setTimeout(preguntar, ESPERAS[vuelta++]);
        })
        .catch(() => {
          if (!vivo) return;
          setLlenando(false);
          setError('No se ha podido consultar la predicción.');
        });
    };

    preguntar();
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, []);

  const porCodigo = useMemo(
    () => new Map((filas ?? []).map((f) => [f.codigo, f])),
    [filas]
  );

  const abierto = elegido ? porCodigo.get(elegido) : null;
  const municipioAbierto = elegido ? MUNICIPIOS_LEVANTE.find((m) => m.codigo === elegido) : null;

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* El mapa */}
        <figure className="m-0">
          {/*
            La comarca es más alta que ancha —de Taberno a Carboneras hay más
            que de Sorbas a Pulpí—, así que a una columna el mapa se comía la
            pantalla entera y había que bajar a pulso para ver el listado. Se le
            pone techo y se centra; en dos columnas la suya ya lo limita.
          */}
          <svg
            viewBox={`0 0 ${VISTA.ancho} ${VISTA.alto}`}
            className="mx-auto h-auto w-full max-w-[540px] lg:max-w-none"
            role="img"
            aria-label="Mapa del Levante almeriense con la predicción de cada municipio"
          >
            {MUNICIPIOS_LEVANTE.map((m) => (
              <Termino
                key={m.codigo}
                municipio={m}
                fila={porCodigo.get(m.codigo)}
                cargando={filas === null || llenando}
                elegido={elegido === m.codigo}
                onElegir={() => setElegido(elegido === m.codigo ? null : m.codigo)}
              />
            ))}
          </svg>

          {/*
            La leyenda. No es un adorno: el relleno de cada término dice qué
            cielo se espera, y un color sin explicar no dice nada. Va con el
            icono al lado, el mismo que lleva el mapa, para que quien no
            distinga los tonos lo lea igual.
          */}
          <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            {Object.entries(CIELOS).map(([clave, { Icono, color, fondo, etiqueta }]) => (
              <li key={clave} className="flex items-center gap-1.5">
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                  <rect
                    x="0.75"
                    y="0.75"
                    width="10.5"
                    height="10.5"
                    rx="2"
                    className={`${fondo} stroke-zinc-400 dark:stroke-zinc-600`}
                    strokeWidth="1.5"
                  />
                </svg>
                <Icono className={`h-3.5 w-3.5 ${color}`} aria-hidden="true" />
                <span className="text-[11px] text-zinc-600 dark:text-zinc-400">{etiqueta}</span>
              </li>
            ))}
          </ul>

          <figcaption className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500">
            {llenando && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            {llenando
              ? 'Consultando la predicción…'
              : 'Pulsa un municipio para ver su predicción completa. Datos de MET Norway.'}
          </figcaption>
        </figure>

        {/* La ficha, o el listado si no hay nada elegido */}
        <div>
          {abierto && municipioAbierto ? (
            <Ficha
              nombre={municipioAbierto.nombre}
              fila={abierto}
              onCerrar={() => setElegido(null)}
            />
          ) : (
            <Listado filas={filas} llenando={llenando} onElegir={setElegido} />
          )}
        </div>
      </div>
    </div>
  );
};

/** Un término municipal: su silueta y, encima, el dato. */
const Termino: React.FC<{
  municipio: MunicipioMapa;
  fila?: Fila;
  cargando: boolean;
  elegido: boolean;
  onElegir: () => void;
}> = ({ municipio, fila, cargando, elegido, onElegir }) => {
  const t = fila?.tiempo;
  const cielo = cieloDe(t?.icono);

  return (
    <g
      className="cursor-pointer"
      onClick={onElegir}
      role="button"
      tabIndex={0}
      aria-label={`${municipio.nombre}${t?.maxima != null ? `, máxima ${t.maxima} grados` : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onElegir();
        }
      }}
    >
      <path
        d={municipio.d}
        className={`${t ? cielo.fondo : 'fill-zinc-100 dark:fill-zinc-800'} ${
          elegido
            ? 'stroke-brand-600 dark:stroke-brand-500'
            : 'stroke-zinc-400/70 hover:stroke-zinc-600 dark:stroke-zinc-600 dark:hover:stroke-zinc-400'
        } transition-colors`}
        strokeWidth={elegido ? 6 : 2.5}
      />

      {/* La guía, para el que lleva la etiqueta fuera. Del borde del término
          al texto, fina y del color del trazo: acompaña, no compite. */}
      {municipio.etiqueta && (
        <line
          x1={municipio.cx}
          y1={municipio.cy}
          x2={municipio.etiqueta.x - 6}
          y2={municipio.etiqueta.y}
          className="pointer-events-none stroke-zinc-400 dark:stroke-zinc-500"
          strokeWidth={2}
        />
      )}

      {/* El dato, centrado en el término. `pointer-events-none` para que el
          clic siempre llegue al trazado y no se pierda sobre el texto. */}
      <g
        className="pointer-events-none"
        transform={`translate(${municipio.etiqueta?.x ?? municipio.cx} ${municipio.etiqueta?.y ?? municipio.cy})`}
      >
        <text
          textAnchor={municipio.etiqueta?.ancla ?? 'middle'}
          y={-6}
          className="fill-zinc-900 text-[26px] font-bold dark:fill-zinc-100"
          style={{ paintOrder: 'stroke', stroke: 'var(--color-fondo-mapa, #fff)', strokeWidth: 5 }}
        >
          {/* El que ya tiene dato lo enseña aunque falten otros por llegar. */}
          {t?.maxima != null ? `${t.maxima}°` : cargando ? '·' : '—'}
        </text>
        <text
          textAnchor={municipio.etiqueta?.ancla ?? 'middle'}
          y={20}
          className="fill-zinc-600 text-[19px] font-semibold dark:fill-zinc-300"
          style={{ paintOrder: 'stroke', stroke: 'var(--color-fondo-mapa, #fff)', strokeWidth: 5 }}
        >
          {municipio.nombre}
        </text>
      </g>
    </g>
  );
};

/** Listado de los catorce. Es también la vista accesible del mapa. */
const Listado: React.FC<{
  filas: Fila[] | null;
  llenando: boolean;
  onElegir: (codigo: string) => void;
}> = ({ filas, llenando, onElegir }) => {
  if (filas === null) {
    return (
      <p className="flex items-center gap-2 py-8 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Consultando la predicción…
      </p>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <h2 className="border-b border-zinc-200 px-4 py-3 text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:border-zinc-800">
        Los catorce municipios
      </h2>
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {[...filas]
          .sort((a, b) =>
            llenando
              ? a.nombre.localeCompare(b.nombre, 'es')
              : (b.tiempo?.maxima ?? -99) - (a.tiempo?.maxima ?? -99)
          )
          .map((f) => {
            const cielo = cieloDe(f.tiempo?.icono);
            const { Icono } = cielo;
            return (
              <li key={f.codigo}>
                <button
                  type="button"
                  onClick={() => onElegir(f.codigo)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <Icono className={`h-4 w-4 shrink-0 ${cielo.color}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{f.nombre}</span>
                  <span className="shrink-0 font-mono text-xs text-zinc-500">
                    {f.tiempo?.minima != null ? `${f.tiempo.minima}°` : '—'}
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-sm font-bold tabular-nums">
                    {f.tiempo?.maxima != null ? `${f.tiempo.maxima}°` : '—'}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
    </div>
  );
};

/** Toda la predicción de un municipio. */
const Ficha: React.FC<{ nombre: string; fila: Fila; onCerrar: () => void }> = ({
  nombre,
  fila,
  onCerrar,
}) => {
  const t = fila.tiempo;
  const cielo = cieloDe(t?.icono);
  const { Icono } = cielo;

  return (
    <section className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <header className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div>
          <h2 className="font-serif-title text-2xl font-black leading-none">{nombre}</h2>
          {t?.cielo && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t.cielo}</p>}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar la ficha"
          className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {!t ? (
        <p className="px-4 py-8 text-center text-sm text-zinc-500">
          No hay predicción para este municipio ahora mismo.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-4 px-4 py-4">
            <Icono className={`h-12 w-12 shrink-0 ${cielo.color}`} aria-hidden="true" />
            <p className="font-mono text-4xl font-bold tabular-nums">
              {t.maxima ?? '—'}°
              <span className="ml-2 text-xl font-normal text-zinc-500">{t.minima ?? '—'}°</span>
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-px border-y border-zinc-200 bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-800">
            <Dato icono={Droplets} etiqueta="Lluvia" valor={textoLluvia(t.lluviaMm)} />
            <Dato
              icono={Wind}
              etiqueta="Viento"
              valor={t.vientoKmh != null ? `${t.vientoKmh} km/h${t.vientoDireccion ? ` ${t.vientoDireccion}` : ''}` : '—'}
            />
            <Dato
              icono={Gauge}
              etiqueta="Humedad"
              valor={t.humedadMin != null && t.humedadMax != null ? `${t.humedadMin}–${t.humedadMax}%` : '—'}
            />
            <Dato icono={Sunrise} etiqueta="Índice UV" valor={t.uvMax != null ? String(t.uvMax) : '—'} />
            {/* La sensación térmica manda más que el termómetro en agosto: con
                el noventa por ciento de humedad de la costa, treinta y tres
                grados se llevan como treinta y cinco. */}
            <Dato
              icono={Thermometer}
              etiqueta="Sensación térmica"
              ancho
              valor={
                t.sensacionMin != null && t.sensacionMax != null
                  ? `${t.sensacionMin}° – ${t.sensacionMax}°`
                  : '—'
              }
            />
          </dl>

          {t.proximos && t.proximos.length > 0 && (
            <div className="px-4 py-3">
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-widest text-zinc-500">
                Próximos días
              </h3>
              <ul className="grid grid-cols-4 gap-2">
                {t.proximos.map((d) => {
                  const c = cieloDe(d.icono);
                  const I = c.Icono;
                  return (
                    <li key={d.fecha} className="rounded-lg bg-zinc-50 px-2 py-2.5 text-center dark:bg-zinc-900">
                      <p className="text-[10px] uppercase text-zinc-500">{diaCorto(d.fecha)}</p>
                      <I className={`mx-auto my-1.5 h-5 w-5 ${c.color}`} aria-hidden="true" />
                      <p className="font-mono text-sm font-bold tabular-nums">{d.maxima ?? '—'}°</p>
                      <p className="font-mono text-[11px] text-zinc-500">{d.minima ?? '—'}°</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <p className="border-t border-zinc-200 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800">
            Datos de MET Norway · {new Date(t.actualizado).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </>
      )}
    </section>
  );
};

/*
  MET no da la probabilidad de lluvia sino los litros previstos. Se dicen como
  en un parte: «0,8 l/m²», y «Sin lluvia» cuando no cae nada.
*/
const textoLluvia = (mm: number | null | undefined) =>
  mm == null ? '—' : mm === 0 ? 'Sin lluvia' : `${mm.toLocaleString('es-ES', { maximumFractionDigits: 1 })} l/m²`;

const Dato: React.FC<{
  icono: typeof Sun;
  etiqueta: string;
  valor: string;
  /** Fila entera. Para que un número impar de datos no deje un hueco. */
  ancho?: boolean;
}> = ({ icono: Icono, etiqueta, valor, ancho }) => (
  <div className={`bg-white px-4 py-3 dark:bg-zinc-950 ${ancho ? 'col-span-2' : ''}`}>
    <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-zinc-500">
      <Icono className="h-3.5 w-3.5" aria-hidden="true" /> {etiqueta}
    </dt>
    <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums">{valor}</dd>
  </div>
);
