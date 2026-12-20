import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import {
  colorTemperatura,
  degradadoTemperatura,
  enlaceTiempo,
  horaEnCurso,
  posicionEnRango,
  type HoraEnCurso,
} from '../lib/tiempoCabecera';
import { traducirSimbolo } from '../lib/tiempoMet';

/**
 * El tiempo de la cabecera: la «oreja» izquierda del título en escritorio y
 * tableta, y una píldora en la barra del menú en el móvil (que se queda fija
 * arriba, así que el tiempo se ve aunque se baje por la página). Las dos llevan
 * a /tiempo con el mismo municipio.
 *
 * Se pide desde el navegador: en el HTML se quedaría la temperatura del momento
 * en que se pintó la página. Mientras llega no se pinta un esqueleto, pero
 * tampoco se mueve nada: la columna de la oreja tiene su alto reservado en la
 * cabecera (Header.tsx) y la píldora cabe en el alto de la barra.
 */

export interface TiempoCabecera {
  municipio: string;
  codigo?: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';
  simbolo?: string | null;
  ahora?: { temperatura: number | null; noche?: boolean; cielo?: string | null; simbolo?: string | null } | null;
  horas?: Array<{ hora: string; temperatura: number | null; simbolo?: string | null; noche?: boolean }>;
}

/*
  Lo pedido se guarda entre páginas: con el ClientRouter la cabecera se vuelve a
  montar en cada navegación. Lo guardado se enseña enseguida aunque tenga un rato
  (los grados salen de la hora en curso de la predicción, que cubre un día) y, si
  pasa de la vigencia, se pide de nuevo por detrás. Un solo pedido a la vez, lo
  compartan las cabeceras que lo compartan. El punto de la regla corre una vez por
  visita: la primera que llega a pintarse, no la primera que se pidió (si se
  cambia de página antes de que llegue, lo verá la cabecera siguiente).
*/
const VIGENCIA_MS = 10 * 60_000;
const CADUCIDAD_MS = 6 * 3_600_000;
let guardado: { tiempo: TiempoCabecera; cuando: number } | null = null;
let enCamino: Promise<TiempoCabecera | null> | null = null;
let animado = false;

function pedirTiempo(): Promise<TiempoCabecera | null> {
  enCamino ??= fetch('/api/tiempo.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { tiempo?: TiempoCabecera } | null) => {
      if (d?.tiempo) guardado = { tiempo: d.tiempo, cuando: Date.now() };
      return guardado?.tiempo ?? null;
    })
    // Sin tiempo la cabecera se queda con lo que tenía, o con la fecha, que es lo importante.
    .catch(() => guardado?.tiempo ?? null)
    .finally(() => {
      enCamino = null;
    });
  return enCamino;
}

/** El tiempo de la cabecera y si es la primera vez que se pinta en esta visita (para animarlo solo entonces). */
export function useTiempoCabecera(): { tiempo: TiempoCabecera | null; recien: boolean; reloj: number } {
  const [estado, setEstado] = useState<{ tiempo: TiempoCabecera | null; recien: boolean }>({ tiempo: null, recien: false });
  const [reloj, setReloj] = useState(() => Date.now());

  useEffect(() => {
    let vigente = true;
    const mostrar = (tiempo: TiempoCabecera | null) => {
      if (!vigente || !tiempo) return;
      const recien = !animado;
      animado = true;
      setEstado({ tiempo, recien });
      setReloj(Date.now());
    };
    const edad = guardado ? Date.now() - guardado.cuando : Infinity;
    // Al cambiar de página la cabecera se hidrata con el HTML del servidor, que no trae el tiempo: pintarlo en el primer render descuadraría la hidratación.
    if (guardado && edad < CADUCIDAD_MS) mostrar(guardado.tiempo);
    if (edad >= VIGENCIA_MS) void pedirTiempo().then(mostrar);
    return () => {
      vigente = false;
    };
  }, []);

  // La temperatura de «ahora» cambia con la hora: una página abierta mucho rato no se queda atrás.
  useEffect(() => {
    const id = setInterval(() => setReloj(Date.now()), 5 * 60_000);
    return () => clearInterval(id);
  }, []);

  return { ...estado, reloj };
}

/**
 * El icono del cielo de la hora en curso (de noche, con luna) y su color, sobre
 * papel o sobre la barra negra. Sin hora en curso, el cielo del día.
 */
function cieloDe(tiempo: TiempoCabecera, hora: HoraEnCurso | null): { Icono: LucideIcon; tono: string; tonoOscuro: string } {
  const noche = hora?.noche ?? false;
  const s = ((hora ? hora.simbolo : tiempo.simbolo) ?? '').replace(/_(day|night|polartwilight)$/, '');
  const sol = { tono: 'text-amber-500 dark:text-amber-400', tonoOscuro: 'text-amber-400' };
  const luna = { tono: 'text-indigo-400 dark:text-indigo-300', tonoOscuro: 'text-indigo-300' };
  const nubes = { tono: 'text-slate-500 dark:text-slate-300', tonoOscuro: 'text-slate-300' };
  const agua = { tono: 'text-sky-600 dark:text-sky-400', tonoOscuro: 'text-sky-400' };
  if (/thunder/.test(s) || (!s && tiempo.icono === 'tormenta'))
    return { Icono: CloudLightning, tono: 'text-violet-600 dark:text-violet-400', tonoOscuro: 'text-violet-400' };
  if (/snow|sleet/.test(s) || (!s && tiempo.icono === 'nieve'))
    return { Icono: CloudSnow, tono: 'text-cyan-500 dark:text-cyan-300', tonoOscuro: 'text-cyan-300' };
  if (/heavyrain|^rain|rainshowers/.test(s)) return { Icono: CloudRain, ...agua };
  if (/rain/.test(s) || (!s && tiempo.icono === 'lluvia')) return { Icono: CloudDrizzle, ...agua };
  if (s === 'fog' || (!s && tiempo.icono === 'niebla'))
    return { Icono: CloudFog, tono: 'text-zinc-400', tonoOscuro: 'text-zinc-300' };
  if (s === 'cloudy' || (!s && tiempo.icono === 'nubes')) return { Icono: Cloud, ...nubes };
  if (s === 'fair' || s === 'partlycloudy') return noche ? { Icono: CloudMoon, ...luna } : { Icono: CloudSun, ...sol };
  return noche ? { Icono: Moon, ...luna } : { Icono: Sun, ...sol };
}

/** Lo que se enseña: la cifra grande (ahora, o la máxima si no hay hora en curso) y lo que hace falta para leerla. */
function lectura(tiempo: TiempoCabecera, reloj: number) {
  const hora = horaEnCurso(tiempo, reloj);
  const ahora = hora?.temperatura ?? null;
  const grande = ahora ?? tiempo.maxima;
  // El cielo, de la misma hora que los grados; sin hora en curso, el del día.
  const cielo = hora ? (hora.simbolo ? traducirSimbolo(hora.simbolo).cielo : null) : tiempo.cielo;
  return {
    ahora,
    grande,
    cielo,
    enlace: enlaceTiempo(tiempo.codigo),
    ...cieloDe(tiempo, hora),
  };
}

/** El símbolo de grado pequeño y arriba: el de la letra de los titulares es un aro enorme y despegado. */
const Grado = () => <span className="ml-px align-top font-sans text-[0.5em] font-semibold leading-none">°</span>;

const foco =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:focus-visible:outline-brand-500';
/* La barra del menú es negra en los dos temas: el azul de la marca apenas se distingue sobre ella. */
const focoEnNegro = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * La oreja izquierda: «El tiempo en Vera ›», la temperatura de ahora en la letra
 * de los titulares y la regla del día, de la mínima a la máxima, con un punto en
 * la de ahora. En tableta, sin el texto del cielo.
 */
export const OrejaTiempo: React.FC<{ tiempo: TiempoCabecera; recien: boolean; reloj: number }> = ({
  tiempo,
  recien,
  reloj,
}) => {
  const { ahora, grande, cielo, enlace, Icono, tono } = lectura(tiempo, reloj);
  if (grande === null) return null;
  const { minima, maxima } = tiempo;
  const regla = minima !== null && maxima !== null;

  return (
    /*
      Sin aria-label (revisión de accesibilidad del 20-dic): lo que se ve cambia con el
      ancho y una etiqueta fija no podía empezar siempre por ello, así que quien maneja
      la web con la voz no podía decir lo que lee. El nombre es el propio texto, con lo
      que solo se entiende viéndolo (que los dos números son la mínima y la máxima) en
      texto para lectores de pantalla («mínima», «máxima»).
    */
    <a
      href={enlace}
      data-animar={recien || undefined}
      className={`oreja-tiempo group -mx-2 -my-1 block rounded-lg px-2 py-1 transition-colors hover:bg-zinc-900/[0.04] dark:hover:bg-white/[0.05] ${foco}`}
    >
      <span className="flex items-center gap-0.5 font-util text-[10px] font-medium uppercase leading-none tracking-[0.14em] text-zinc-500 transition-colors group-hover:text-brand-600 dark:text-zinc-400 dark:group-hover:text-brand-400">
        <span className="hidden lg:inline">El tiempo en&nbsp;</span>
        <span className="sr-only lg:hidden">El tiempo en </span>
        <span className="truncate">{tiempo.municipio}</span>
        <ChevronRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>

      <span className="mt-1.5 flex items-center gap-2">
        <Icono className={`h-6 w-6 shrink-0 lg:h-7 lg:w-7 ${tono}`} strokeWidth={1.75} aria-hidden="true" />
        <span className="font-serif-title text-[26px] font-bold leading-none tabular-nums lining-nums text-zinc-900 lg:text-[30px] dark:text-zinc-50">
          {grande}
          <Grado />
        </span>
        <span className="hidden min-w-0 flex-col gap-0.5 leading-none lg:flex">
          <span className="font-util text-[9px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
            {ahora !== null ? 'Ahora' : 'Máxima de hoy'}
          </span>
          {cielo && <span className="max-w-[11rem] truncate text-xs text-zinc-600 dark:text-zinc-300">{cielo}</span>}
        </span>
      </span>

      {regla && (
        <span className="mt-2 flex items-center gap-1.5 font-util text-[10px] leading-none tabular-nums text-zinc-500 dark:text-zinc-400">
          <span>
            <span className="sr-only">mínima </span>
            {minima}°
          </span>
          <span
            className="regla-tiempo relative h-[5px] w-20 rounded-full lg:w-28"
            style={{ backgroundImage: degradadoTemperatura(minima, maxima) }}
          >
            {ahora !== null && (
              <span
                className="punto-ahora absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm ring-2 ring-[#FAF8F5] dark:ring-zinc-950"
                // El centro va de 5,5 px a la anchura menos 5,5 (el radio): en la mínima o en la máxima, el punto entero dentro de la regla.
                style={{
                  left: `calc(5.5px + (100% - 11px) * ${posicionEnRango(ahora, minima, maxima) / 100})`,
                  backgroundColor: colorTemperatura(ahora),
                }}
              />
            )}
          </span>
          <span>
            <span className="sr-only">máxima </span>
            {maxima}°
          </span>
        </span>
      )}
    </a>
  );
};

/**
 * La píldora del móvil, en la barra negra del menú: el cielo, los grados de ahora
 * y el municipio. En los móviles más estrechos, solo el cielo y los grados: el
 * nombre de la sección que se está leyendo, a su izquierda, va antes.
 */
export const PildoraTiempo: React.FC<{ tiempo: TiempoCabecera; reloj: number }> = ({ tiempo, reloj }) => {
  const { grande, enlace, Icono, tonoOscuro } = lectura(tiempo, reloj);
  if (grande === null) return null;
  // Como la oreja, sin aria-label: el nombre es «El tiempo: 15° Vera, mínima 13°, máxima 17°», que empieza por lo que se ve.
  return (
    <a
      href={enlace}
      className={`flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] py-1 pl-2 pr-2 text-white transition-colors hover:bg-white/[0.12] min-[375px]:pr-1.5 md:hidden ${focoEnNegro}`}
    >
      <Icono className={`h-4 w-4 shrink-0 ${tonoOscuro}`} strokeWidth={2} aria-hidden="true" />
      <span className="sr-only">El tiempo: </span>
      <span className="font-serif-title text-[17px] font-bold leading-none tabular-nums lining-nums">
        {grande}
        <Grado />
      </span>
      <span className="hidden max-w-[5.5rem] truncate font-util text-[10px] uppercase leading-none tracking-[0.12em] text-zinc-400 min-[375px]:inline">
        {tiempo.municipio}
      </span>
      <span className="sr-only min-[375px]:hidden">{tiempo.municipio}</span>
      {tiempo.minima !== null && tiempo.maxima !== null && (
        <span className="sr-only">
          , mínima {tiempo.minima}°, máxima {tiempo.maxima}°
        </span>
      )}
      <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-zinc-500 min-[375px]:block" aria-hidden="true" />
    </a>
  );
};
