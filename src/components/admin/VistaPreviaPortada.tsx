import React, { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Loader2, Monitor, Smartphone, X } from 'lucide-react';
import { ESTILOS_PORTADA, definicionDe, type EstiloPortada } from '../../lib/portadaEstilos';

/**
 * El visor: la portada real, en cada estilo, antes de aplicar ninguno.
 *
 * Va en un `iframe` y no incrustado en el panel, y eso no es pereza: la
 * portada se maqueta contra el ancho de la ventana, y dentro de la columna del
 * panel —que son 900px con menús alrededor— todas las maquetas colapsarían a
 * su versión estrecha y las siete se parecerían entre sí. El iframe le da su
 * propio ancho, así que lo que se ve es lo que verá el lector.
 *
 * De paso aísla los estilos: el panel y el diario comparten hoja, y sin la
 * frontera del iframe una regla de la portada podría repintar el panel de
 * debajo mientras se previsualiza.
 *
 * El conmutador de escritorio/móvil no es un adorno. Tres de los siete estilos
 * cambian de forma en pantalla estrecha —el mosaico se deshace en tarjetas, la
 * cinta se arrastra con el dedo, el contraste sube la foto encima del texto—,
 * y la mayoría de la gente lee el diario en el móvil. Elegir un estilo viendo
 * sólo el escritorio es elegir a ciegas para dos tercios de los lectores.
 */

interface Props {
  /** El estilo que está guardado; se marca para distinguirlo del que se mira. */
  puesto: EstiloPortada;
  /** Por cuál abrir. */
  inicial: EstiloPortada;
  onCerrar: () => void;
  /** Aplicar el que se está viendo. Cierra el visor al terminar. */
  onAplicar: (estilo: EstiloPortada) => Promise<void>;
  /**
   * Color del panel de «Contraste», tal y como está en el panel ahora mismo.
   *
   * Viaja en la dirección para que el marco enseñe el color que se acaba de
   * elegir. Sin esto, la vista previa leería el guardado en la base y el
   * director vería el color anterior justo mientras decide el nuevo.
   */
  color: string;
}

type Ancho = 'escritorio' | 'movil';

/** Ancho de la ventana simulada en móvil. Un teléfono corriente de hoy. */
const ANCHO_MOVIL = 390;

export const VistaPreviaPortada: React.FC<Props> = ({
  puesto,
  inicial,
  onCerrar,
  onAplicar,
  color,
}) => {
  const [mirando, setMirando] = useState<EstiloPortada>(inicial);
  const [ancho, setAncho] = useState<Ancho>('escritorio');
  const [cargando, setCargando] = useState(true);
  /* El marco no ha llegado a cargar en un tiempo razonable. */
  const [atascado, setAtascado] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const marco = useRef<HTMLIFrameElement | null>(null);

  /* Cerrar con Escape: es lo que espera cualquiera en una capa a pantalla
     completa, y aquí importa más de lo normal porque el iframe se come las
     pulsaciones y el botón de cerrar puede quedar fuera de la vista. */
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [onCerrar]);

  /* Mientras el visor está abierto, la página de debajo no se desplaza: sin
     esto, rodar la rueda sobre el borde mueve el panel y se pierde el sitio. */
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const direccion = `/admin/vista-previa?estilo=${mirando}&color=${encodeURIComponent(color)}`;
  const ficha = definicionDe(mirando);
  const esElPuesto = mirando === puesto;

  /*
    Red de seguridad para el marco que no carga.

    Un <iframe> bloqueado por la política de contenido NO dispara `onLoad`: el
    navegador pinta dentro su propio «Este contenido está bloqueado» y desde
    fuera no hay forma de enterarse —el mismo origen se puede leer, pero una
    página de error del navegador no—. Sin esto, el aviso de «Montando la
    portada» se queda girando para siempre y parece que el panel se ha colgado.
    Pasado el plazo se ofrece la pestaña aparte, que no depende de `frame-src`.

    Ocho segundos: la portada monta setenta piezas y en un servidor recién
    despertado tarda lo suyo. Menos, y el aviso saltaría en cargas legítimas.
  */
  useEffect(() => {
    if (!cargando) return;
    const reloj = setTimeout(() => setAtascado(true), 8000);
    return () => clearTimeout(reloj);
  }, [cargando, mirando, color]);

  const cambiar = (id: EstiloPortada) => {
    if (id === mirando) return;
    setCargando(true);
    setAtascado(false);
    setMirando(id);
  };

  const aplicar = async () => {
    setAplicando(true);
    try {
      await onAplicar(mirando);
      onCerrar();
    } finally {
      setAplicando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 backdrop-blur-sm">
      {/* ── Barra de estilos ── */}
      <header className="shrink-0 border-b border-zinc-700 px-3 py-2.5">
        <div className="flex items-center gap-3">
          <span className="shrink-0 font-serif-title text-sm font-black text-white">
            Vista previa
          </span>

          <div className="flex-1 overflow-x-auto">
            <div className="flex gap-1.5">
              {ESTILOS_PORTADA.map((e, i) => {
                const activo = e.id === mirando;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => cambiar(e.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide transition-colors ${
                      activo
                        ? 'bg-white text-zinc-900'
                        : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    <span className="font-mono opacity-50">{i}</span> {e.nombre}
                    {/* Un punto marca el que está puesto ahora mismo, para no
                        confundir «el que miro» con «el que está aplicado». */}
                    {e.id === puesto && (
                      <span
                        aria-label="aplicado ahora"
                        className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                          activo ? 'bg-emerald-600' : 'bg-emerald-400'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Ancho ── */}
          <div className="hidden shrink-0 items-center gap-0.5 rounded-full bg-white/10 p-0.5 sm:flex">
            {(
              [
                ['escritorio', Monitor, 'Escritorio'],
                ['movil', Smartphone, 'Móvil'],
              ] as const
            ).map(([id, Icono, rotulo]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAncho(id)}
                title={rotulo}
                aria-label={rotulo}
                aria-pressed={ancho === id}
                className={`rounded-full p-1.5 transition-colors ${
                  ancho === id ? 'bg-white text-zinc-900' : 'text-white/60 hover:text-white'
                }`}
              >
                <Icono className="h-4 w-4" />
              </button>
            ))}
          </div>

          <a
            href={direccion}
            target="_blank"
            rel="noreferrer"
            title="Abrir en una pestaña"
            className="shrink-0 rounded-full p-1.5 text-white/60 transition-colors hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={onCerrar}
            title="Cerrar (Esc)"
            className="shrink-0 rounded-full p-1.5 text-white/60 transition-colors hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* ── La portada ── */}
      <div className="relative flex-1 overflow-hidden bg-zinc-900 p-2 sm:p-3">
        {cargando && !atascado && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-zinc-950/80 px-4 py-2 text-xs font-bold text-white">
              <Loader2 className="h-4 w-4 animate-spin" /> Montando la portada…
            </span>
          </div>
        )}

        {cargando && atascado && (
          <div className="absolute inset-0 z-10 grid place-items-center p-6">
            <div className="max-w-sm rounded-xl bg-zinc-950/95 p-5 text-center">
              <p className="text-sm font-bold text-white">El marco no ha cargado</p>
              <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                Puede que la política de contenido del servidor esté bloqueando
                el marco. La vista previa sigue funcionando en una pestaña
                aparte, que no depende de eso.
              </p>
              <a
                href={direccion}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-zinc-900 hover:bg-zinc-200"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Abrir en una pestaña
              </a>
            </div>
          </div>
        )}

        <div className="mx-auto h-full" style={ancho === 'movil' ? { width: ANCHO_MOVIL } : undefined}>
          <iframe
            ref={marco}
            /* La clave fuerza a rehacer el iframe al cambiar de estilo. Sin
               ella, cambiar sólo el `src` deja al navegador reutilizando el
               documento anterior y el aviso «cargando» no llega a irse. */
            key={`${mirando}-${color}`}
            src={direccion}
            title={`Portada con el estilo ${ficha.nombre}`}
            onLoad={() => {
              setCargando(false);
              setAtascado(false);
            }}
            className="h-full w-full rounded-lg border-0 bg-white dark:bg-zinc-950"
          />
        </div>
      </div>

      {/* ── Decisión ── */}
      <footer className="shrink-0 border-t border-zinc-700 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-serif-title text-sm font-black text-white">
              {ficha.nombre}
              {ficha.apoyos < 6 && (
                <span className="ml-2 font-mono text-[10px] font-bold uppercase text-amber-400">
                  usa {ficha.apoyos} de los 6 titulares
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-white/60">{ficha.cuando}</p>
          </div>

          {esElPuesto ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400">
              <Check className="h-4 w-4" /> Es el que está puesto
            </span>
          ) : (
            <button
              type="button"
              onClick={aplicar}
              disabled={aplicando}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold uppercase tracking-wide text-zinc-900 transition-colors hover:bg-zinc-200 disabled:opacity-60"
            >
              {aplicando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Aplicando…
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" /> Aplicar este estilo
                </>
              )}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
