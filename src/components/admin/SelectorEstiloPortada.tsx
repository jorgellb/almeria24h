import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Eye, Loader2 } from 'lucide-react';
import {
  COLORES_CONTRASTE,
  ESTILOS_PORTADA,
  colorValido,
  esColorValido,
  estiloValido,
  pideTextoOscuro,
  type EstiloPortada,
} from '../../lib/portadaEstilos';

/**
 * El selector de estilo de la apertura de portada.
 *
 * Cada estilo se enseña con una MINIATURA dibujada, no con una captura. Es
 * deliberado: una captura habría que rehacerla cada vez que se retoca una
 * maqueta, y en cuanto una se quedara vieja el panel estaría enseñando algo
 * que la portada ya no hace —que es peor que no enseñar nada—. La miniatura
 * son cuatro cajas grises que dicen dónde va la foto, dónde el titular y cómo
 * se reparten los apoyos, y eso no caduca.
 *
 * Lo que la miniatura NO puede decir es si el estilo le sienta bien a la
 * portada de hoy. Por eso cada ficha lleva además una línea de «cuándo
 * conviene» y el aviso de cuántos titulares de apoyo aprovecha: son las dos
 * cosas que deciden la elección y que no se ven en un dibujo.
 */

interface Props {
  /** El estilo guardado ahora mismo. */
  valor: string;
  onElegir: (estilo: EstiloPortada) => void;
  estado: 'limpio' | 'guardando' | 'guardado' | 'error';
  mensaje?: string | null;
  /** Cuál se está guardando, para poner la rueda sólo en ésa. */
  guardando?: EstiloPortada | null;
  /** Abrir el visor con la portada real en ese estilo. */
  onVer: (estilo: EstiloPortada) => void;
  /** Color guardado del panel de «Contraste». */
  color: string;
  onColor: (hex: string) => void;
}

/* ── Miniaturas ─────────────────────────────────────────────────────────── */

/* Las piezas del dibujo. `Foto` es un bloque relleno y `Linea` un renglón de
   texto: con esas dos se arman las siete maquetas. */
const Foto: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`rounded-[2px] bg-zinc-300 dark:bg-zinc-600 ${className}`} />
);

const Linea: React.FC<{ w?: string; alta?: boolean }> = ({ w = 'w-full', alta }) => (
  <div
    className={`rounded-[1px] bg-zinc-400 dark:bg-zinc-500 ${w} ${alta ? 'h-1.5' : 'h-1'}`}
  />
);

const Marco: React.FC<{ children: React.ReactNode; oscuro?: boolean }> = ({
  children,
  oscuro,
}) => (
  <div
    className={`h-[104px] w-full rounded-md p-2 ${
      oscuro ? 'bg-zinc-800' : 'bg-zinc-100 dark:bg-zinc-900'
    }`}
  >
    {children}
  </div>
);

const MINIATURAS: Record<EstiloPortada, React.ReactNode> = {
  clasico: (
    <Marco>
      <div className="flex h-full gap-2">
        <div className="flex w-1/2 flex-col gap-1">
          <Linea w="w-2/3" alta />
          <Foto className="flex-1" />
          <Linea w="w-full" />
        </div>
        <div className="flex w-1/2 flex-col justify-between border-l border-zinc-300 pl-2 dark:border-zinc-700">
          {Array.from({ length: 6 }).map((_, i) => (
            <Linea key={i} w={i % 2 ? 'w-4/5' : 'w-full'} />
          ))}
        </div>
      </div>
    </Marco>
  ),
  cartel: (
    <Marco>
      <div className="flex h-full flex-col gap-1.5">
        <div className="relative flex-1 rounded-[2px] bg-zinc-400 dark:bg-zinc-600">
          <div className="absolute inset-x-1 bottom-1 space-y-0.5">
            <div className="h-1.5 w-3/4 rounded-[1px] bg-white/90" />
            <div className="h-1 w-1/2 rounded-[1px] bg-white/60" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Foto key={i} className="h-4" />
          ))}
        </div>
      </div>
    </Marco>
  ),
  mosaico: (
    <Marco>
      <div className="grid h-full grid-cols-4 grid-rows-2 gap-1.5">
        <div className="col-span-2 row-span-2 rounded-[2px] bg-zinc-400 dark:bg-zinc-600" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Foto key={i} />
        ))}
      </div>
    </Marco>
  ),
  tipografico: (
    <Marco>
      <div className="flex h-full flex-col gap-1.5">
        <div className="space-y-1">
          <div className="h-2 w-full rounded-[1px] bg-zinc-500 dark:bg-zinc-400" />
          <div className="h-2 w-3/5 rounded-[1px] bg-zinc-500 dark:bg-zinc-400" />
        </div>
        <div className="flex flex-1 gap-2">
          <div className="flex w-3/5 flex-col gap-1">
            <Linea />
            <Linea w="w-5/6" />
          </div>
          <Foto className="w-2/5" />
        </div>
        <div className="grid grid-cols-3 gap-1.5 border-t border-zinc-300 pt-1 dark:border-zinc-700">
          {Array.from({ length: 3 }).map((_, i) => (
            <Linea key={i} />
          ))}
        </div>
      </div>
    </Marco>
  ),
  revista: (
    <Marco>
      <div className="flex h-full flex-col gap-2">
        <div className="flex flex-1 items-center gap-2.5">
          <Foto className="h-full w-3/5" />
          <div className="w-2/5 space-y-1">
            <Linea w="w-full" alta />
            <Linea w="w-4/5" />
            <Linea w="w-3/5" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-300 pt-1.5 dark:border-zinc-700">
          <Linea />
          <Linea />
        </div>
      </div>
    </Marco>
  ),
  cinta: (
    <Marco>
      <div className="flex h-full flex-col gap-1.5">
        <Foto className="h-8" />
        <div className="flex gap-2">
          <Linea w="w-3/5" alta />
          <Linea w="w-2/5" />
        </div>
        {/* La última se sale del marco: es lo que dice que la tira se desliza. */}
        <div className="flex flex-1 gap-1.5 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Foto key={i} className="h-full w-1/4 shrink-0" />
          ))}
          <Foto className="h-full w-1/4 shrink-0 opacity-40" />
        </div>
      </div>
    </Marco>
  ),
  contraste: (
    <Marco>
      <div className="flex h-full flex-col gap-1.5">
        <div className="flex flex-1 gap-1.5 rounded-[3px] bg-zinc-800 p-1.5">
          <div className="flex w-3/5 flex-col justify-center gap-1">
            <div className="h-1.5 w-full rounded-[1px] bg-white/80" />
            <div className="h-1 w-4/5 rounded-[1px] bg-white/45" />
          </div>
          <div className="w-2/5 rounded-[2px] bg-zinc-500" />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Foto key={i} className="h-3.5" />
          ))}
        </div>
      </div>
    </Marco>
  ),
};

/* ── El selector ────────────────────────────────────────────────────────── */

export const SelectorEstiloPortada: React.FC<Props> = ({
  valor,
  onElegir,
  estado,
  mensaje,
  guardando,
  onVer,
  color,
  onColor,
}) => {
  const actual = estiloValido(valor);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">Estilo del bloque de portada</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Cómo se pinta la apertura de la home: la noticia principal y sus
            titulares de apoyo. No cambia <strong>qué</strong> noticia abre —eso
            se elige abajo—, sólo la maqueta. El resto de la portada no se toca.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onVer(actual)}
          className="shrink-0 inline-flex items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Eye className="w-4 h-4" /> Verlos en la portada real
        </button>

        {estado === 'guardado' && (
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
            <Check className="w-4 h-4" /> Guardado
          </span>
        )}
        {estado === 'error' && (
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-red-600">
            <AlertCircle className="w-4 h-4" /> {mensaje}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ESTILOS_PORTADA.map((estilo, i) => {
          const puesto = estilo.id === actual;
          const enCurso = guardando === estilo.id;

          return (
            /*
              La tarjeta es un DIV con dos botones hermanos dentro, no un botón
              con otro botón anidado: eso último es HTML inválido y el navegador
              parte la tarjeta en dos al reconstruir el árbol. El de elegir
              ocupa toda la ficha; el de ver se superpone sobre la miniatura.
            */
            <div
              key={estilo.id}
              className={`group relative rounded-xl border-2 p-3 transition-colors ${
                puesto
                  ? 'border-brand-600 bg-brand-600/5'
                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <button
                type="button"
                onClick={() => onVer(estilo.id)}
                title="Ver la portada real con este estilo"
                className="absolute right-4 top-4 z-10 inline-flex items-center gap-1 rounded-full bg-zinc-900/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white opacity-0 transition-opacity hover:bg-zinc-900 focus:opacity-100 group-hover:opacity-100"
              >
                <Eye className="h-3 w-3" /> Ver
              </button>

              <button
                type="button"
                onClick={() => onElegir(estilo.id)}
                disabled={estado === 'guardando'}
                aria-pressed={puesto}
                className="block w-full text-left disabled:opacity-60"
              >
              {MINIATURAS[estilo.id]}

              <div className="mt-2.5 flex items-center gap-2">
                <span
                  className={`shrink-0 grid h-5 w-5 place-items-center rounded-full border-2 ${
                    puesto
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-zinc-300 dark:border-zinc-600'
                  }`}
                >
                  {enCurso ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    puesto && <Check className="h-3 w-3" />
                  )}
                </span>
                <span className="font-serif-title text-[15px] font-black">{estilo.nombre}</span>
                {/* El número es el que usa la redacción para nombrarlos de
                    palabra: «ponme el 3». El clásico es el 0. */}
                <span className="ml-auto font-mono text-[10px] text-zinc-400">
                  estilo {i}
                </span>
              </div>

              <p className="mt-1.5 text-[12px] leading-snug text-zinc-600 dark:text-zinc-300">
                {estilo.descripcion}
              </p>
              <p className="mt-1.5 text-[11px] leading-snug text-zinc-500 italic">
                {estilo.cuando}
              </p>

              {/*
                El aviso de apoyos sólo aparece cuando el estilo desaprovecha
                alguno. Ponerlo siempre —«usa 6 de 6»— sería ruido en cinco de
                las siete fichas y dejaría de leerse justo en las que importan.
              */}
              {estilo.apoyos < 6 && (
                <p className="mt-2 inline-block rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-500">
                  usa {estilo.apoyos} de los 6 titulares
                </p>
              )}
              </button>
            </div>
          );
        })}
      </div>

      {/* El color sólo se ofrece cuando está puesto el estilo que lo usa: en
          los otros seis no pinta nada y sería un mando que no hace nada. */}
      {actual === 'contraste' && (
        <ColorDelPanel valor={color} onGuardar={onColor} bloqueado={estado === 'guardando'} />
      )}

      <p className="text-sm text-zinc-500">
        La portada se arma al desplegar, así que al cambiar de estilo se pide un
        despliegue automáticamente. Tarda un par de minutos en verse.
      </p>
    </div>
  );
};

/* ── El color del panel de «Contraste» ──────────────────────────────────── */

/**
 * Elegir el color del panel.
 *
 * Las muestras guardan al pulsar; el selector libre NO. Y no es una
 * inconsistencia: `<input type="color">` dispara un cambio por cada tic
 * mientras se arrastra por la rueda, y cada guardado de aquí pide un
 * despliegue. Guardando al vuelo, mover el cursor tres segundos encadenaría
 * treinta despliegues. Las muestras son un clic y un color: ésas sí.
 *
 * Debajo se pinta cómo va a quedar de verdad, con el mismo cálculo de
 * luminancia que usa la portada. Es lo que evita el error que este mando hace
 * posible: elegir un color claro y dejar el titular del día ilegible sin
 * enterarse hasta verlo publicado.
 */
const ColorDelPanel: React.FC<{
  valor: string;
  onGuardar: (hex: string) => void;
  bloqueado?: boolean;
}> = ({ valor, onGuardar, bloqueado }) => {
  const guardado = colorValido(valor);
  const [borrador, setBorrador] = useState(guardado);

  /* Si el guardado cambia por fuera —al recargar, o al guardar una muestra—
     el borrador lo sigue, o el botón de aplicar se quedaría encendido. */
  useEffect(() => setBorrador(guardado), [guardado]);

  const valido = esColorValido(borrador);
  const sinAplicar = valido && borrador.toLowerCase() !== guardado;
  const oscuro = pideTextoOscuro(valido ? borrador : guardado);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3.5">
      <div>
        <h3 className="font-serif-title text-[15px] font-black">Color del panel</h3>
        <p className="mt-0.5 text-sm text-zinc-500">
          El fondo del bloque de «Contraste». Se guarda aunque cambies de
          estilo, así que puedes dejarlo preparado.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {COLORES_CONTRASTE.map((c) => {
          const puesto = c.hex === guardado;
          return (
            <button
              key={c.hex}
              type="button"
              onClick={() => onGuardar(c.hex)}
              disabled={bloqueado}
              title={c.nombre}
              aria-label={c.nombre}
              aria-pressed={puesto}
              className={`h-9 w-9 rounded-full border-2 transition-transform hover:scale-110 disabled:opacity-50 ${
                puesto ? 'border-brand-600' : 'border-zinc-300 dark:border-zinc-700'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="color"
            value={valido ? borrador : guardado}
            onChange={(e) => setBorrador(e.target.value.toLowerCase())}
            disabled={bloqueado}
            className="h-9 w-12 cursor-pointer rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
          />
          <span className="text-zinc-500">o el que quieras</span>
        </label>

        <input
          type="text"
          value={borrador}
          onChange={(e) => setBorrador(e.target.value.trim().toLowerCase())}
          spellCheck={false}
          className={`w-28 rounded-lg border px-2.5 py-1.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 ${
            valido
              ? 'border-zinc-300 dark:border-zinc-700'
              : 'border-red-500 text-red-600'
          } bg-white dark:bg-zinc-900`}
        />

        {sinAplicar && (
          <button
            type="button"
            onClick={() => onGuardar(borrador)}
            disabled={bloqueado}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-white dark:text-zinc-900"
          >
            <Check className="h-3.5 w-3.5" /> Aplicar color
          </button>
        )}
        {!valido && (
          <span className="text-xs font-bold text-red-600">Debe ser #rrggbb</span>
        )}
      </div>

      {/* Cómo queda, con el mismo cálculo que hace la portada. */}
      <div
        className="rounded-lg p-3.5"
        style={{ backgroundColor: valido ? borrador : guardado }}
      >
        <p
          className={`font-serif-title text-lg font-black ${
            oscuro ? 'text-zinc-950' : 'text-white'
          }`}
        >
          Así se verá el titular
        </p>
        <p className={`mt-0.5 text-xs ${oscuro ? 'text-zinc-950/70' : 'text-white/75'}`}>
          {oscuro
            ? 'Color claro: el texto pasa solo a tinta oscura para que se lea.'
            : 'Color oscuro: el texto va en blanco.'}
        </p>
      </div>
    </div>
  );
};
