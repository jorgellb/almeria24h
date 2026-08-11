import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Headphones,
  Languages,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { trocearTexto, useLocutor } from '../lib/voz';

/**
 * Modo Servicio: el asistente de lectura, flotante en cada noticia.
 *
 * No es un chat al que haya que ir: es un botón que acompaña al lector donde
 * ya está. Hace tres cosas y no catorce, porque un panel con catorce botones no
 * lo usa el lector al que va dirigido.
 *
 *   Explícamela fácil   el resumen en lenguaje llano, para quien no quiere
 *                       pelearse con el texto
 *   Tradúcela           inglés, alemán, francés y neerlandés, que es media
 *                       comarca en Vera, Mojácar, Garrucha o Turre
 *   Pregúntale          por voz o escrito, sobre esta noticia
 *
 * Nada de esto se genera en el navegador: se pide al servidor, que es quien
 * tiene la noticia publicada y la clave del modelo. Aquí sólo viaja el slug.
 */

const IDIOMAS = [
  { codigo: 'en', bandera: '🇬🇧', nombre: 'English' },
  { codigo: 'de', bandera: '🇩🇪', nombre: 'Deutsch' },
  { codigo: 'fr', bandera: '🇫🇷', nombre: 'Français' },
  { codigo: 'nl', bandera: '🇳🇱', nombre: 'Nederlands' },
] as const;

interface Props {
  slug: string;
  tipo?: 'noticia' | 'entrada';
}

type Vista = 'inicio' | 'idiomas';

interface Respuesta {
  texto: string;
  idioma: string;
  titulo: string;
}

export const ModoServicio: React.FC<Props> = ({ slug, tipo = 'noticia' }) => {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<Vista>('inicio');
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [pregunta, setPregunta] = useState('');
  const [escuchandoVoz, setEscuchandoVoz] = useState(false);

  const { estado, hablar, parar, soportado: hayVoz } = useLocutor();
  const panel = useRef<HTMLDivElement>(null);

  // Cerrar con Escape, como cualquier panel que se abre encima.
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto]);

  // Al cerrar, callar: si no, la voz sigue sonando sin panel a la vista.
  useEffect(() => {
    if (!abierto) parar();
  }, [abierto, parar]);

  const pedir = useCallback(
    async (accion: string, extra: Record<string, unknown>, titulo: string) => {
      setCargando(titulo);
      setError(null);
      setRespuesta(null);
      parar();

      try {
        const r = await fetch('/api/asistente', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, tipo, accion, ...extra }),
        });
        const datos = await r.json();
        if (!r.ok) throw new Error(datos.error ?? 'No se ha podido completar.');
        setRespuesta({ texto: datos.texto, idioma: datos.idioma ?? 'es', titulo });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setCargando(null);
      }
    },
    [slug, tipo, parar]
  );

  const preguntar = (e: React.FormEvent) => {
    e.preventDefault();
    const texto = pregunta.trim();
    if (!texto) return;
    pedir('preguntar', { pregunta: texto }, 'Tu pregunta');
  };

  /*
    Dictar la pregunta. Es reconocimiento del propio navegador, sin coste y sin
    mandar audio a ningún sitio. Donde no exista, el campo de texto sigue ahí:
    el asistente no depende de ello.
  */
  const dictar = () => {
    const Reconocimiento =
      (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Reconocimiento) return;

    const reconocedor = new Reconocimiento();
    reconocedor.lang = 'es-ES';
    reconocedor.interimResults = false;
    reconocedor.onresult = (evento: any) => {
      const dicho = evento.results?.[0]?.[0]?.transcript ?? '';
      setPregunta(dicho);
      if (dicho.trim()) pedir('preguntar', { pregunta: dicho.trim() }, 'Tu pregunta');
    };
    reconocedor.onend = () => setEscuchandoVoz(false);
    reconocedor.onerror = () => setEscuchandoVoz(false);
    setEscuchandoVoz(true);
    reconocedor.start();
  };

  const hayDictado =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition);

  /* ------------------------------------------------------------ */

  if (!abierto) {
    return (
      <button
        onClick={() => setAbierto(true)}
        /*
          Por encima de la barra de la radio, que es fija abajo. Pegado al
          borde inferior quedaría medio tapado por el reproductor.
        */
        className="fixed right-4 bottom-28 z-40 inline-flex items-center gap-2 rounded-full bg-brand-600 px-4 py-3 text-white shadow-lg shadow-brand-600/25 hover:bg-brand-700 transition-colors"
        aria-label="Abrir el Modo Servicio: escuchar, traducir o preguntar sobre esta noticia"
      >
        <Sparkles className="w-5 h-5" />
        <span className="hidden sm:inline text-xs font-bold uppercase tracking-wide">
          Modo Servicio
        </span>
      </button>
    );
  }

  return (
    <div
      ref={panel}
      className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:right-4 sm:bottom-28 z-40 sm:w-[24rem] max-h-[80vh] sm:max-h-[32rem] flex flex-col rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
      role="dialog"
      aria-label="Modo Servicio"
    >
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
        <span className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-brand-600/12 text-brand-600 dark:text-brand-500">
            <Sparkles className="w-4 h-4" />
          </span>
          <span>
            <span className="block text-sm font-black leading-tight">Modo Servicio</span>
            <span className="block text-[11px] text-zinc-500">sobre esta noticia</span>
          </span>
        </span>
        <button
          onClick={() => setAbierto(false)}
          className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {vista === 'inicio' ? (
          <div className="grid grid-cols-1 gap-2">
            <Accion
              icono={<Check className="w-4 h-4" />}
              titulo="Explícamela fácil"
              nota="En tres frases y sin tecnicismos"
              ocupado={cargando === 'Explicación fácil'}
              onClick={() => pedir('facil', {}, 'Explicación fácil')}
            />
            <Accion
              icono={<Languages className="w-4 h-4" />}
              titulo="Tradúcela"
              nota="Inglés, alemán, francés o neerlandés"
              onClick={() => setVista('idiomas')}
            />
          </div>
        ) : (
          <div>
            <button
              onClick={() => setVista('inicio')}
              className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500 hover:text-brand-600"
            >
              ← Volver
            </button>
            <div className="grid grid-cols-2 gap-2">
              {IDIOMAS.map((idioma) => (
                <button
                  key={idioma.codigo}
                  onClick={() =>
                    pedir('traducir', { idioma: idioma.codigo }, `Traducción · ${idioma.nombre}`)
                  }
                  disabled={cargando !== null}
                  className="flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-2.5 text-sm font-semibold hover:border-brand-600 hover:text-brand-600 disabled:opacity-50 transition-colors"
                >
                  <span aria-hidden="true">{idioma.bandera}</span>
                  {idioma.nombre}
                </button>
              ))}
            </div>
          </div>
        )}

        {cargando && (
          <p className="flex items-center gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3 text-sm text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            {cargando}…
          </p>
        )}

        {error && (
          <p className="rounded-xl bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-sm text-red-800 dark:text-red-300">
            {error}
          </p>
        )}

        {respuesta && !cargando && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                {respuesta.titulo}
              </span>
              {hayVoz &&
                (estado === 'parado' ? (
                  <button
                    onClick={() => hablar(trocearTexto(respuesta.texto), respuesta.idioma)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-brand-700"
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    Escuchar
                  </button>
                ) : (
                  <button
                    onClick={parar}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Parar
                  </button>
                ))}
            </div>

            <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-800 dark:text-zinc-200">
              {respuesta.texto}
            </p>

            {/*
              Obligatorio decirlo, y además es lo honrado: el lector tiene que
              saber que esto no lo ha escrito un redactor.
            */}
            <p className="mt-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-[10px] leading-snug text-zinc-400">
              Generado automáticamente a partir de esta noticia. Ante cualquier
              duda, manda el texto original.
            </p>
          </div>
        )}
      </div>

      <form
        onSubmit={preguntar}
        className="flex items-center gap-2 border-t border-zinc-200 dark:border-zinc-800 px-3 py-2.5"
      >
        <input
          value={pregunta}
          onChange={(e) => setPregunta(e.target.value)}
          placeholder="Pregunta sobre esta noticia…"
          className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none placeholder:text-zinc-400"
        />
        {hayDictado && (
          <button
            type="button"
            onClick={dictar}
            aria-label="Dictar la pregunta"
            className={`p-2 rounded-lg transition-colors ${
              escuchandoVoz
                ? 'bg-brand-600 text-white animate-pulse'
                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={!pregunta.trim() || cargando !== null}
          aria-label="Enviar la pregunta"
          className="p-2 rounded-lg bg-brand-600 text-white disabled:opacity-40 hover:bg-brand-700 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

const Accion: React.FC<{
  icono: React.ReactNode;
  titulo: string;
  nota: string;
  ocupado?: boolean;
  onClick: () => void;
}> = ({ icono, titulo, nota, ocupado, onClick }) => (
  <button
    onClick={onClick}
    disabled={ocupado}
    className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-2.5 text-left hover:border-brand-600 disabled:opacity-50 transition-colors group"
  >
    <span className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-lg bg-brand-600/10 text-brand-600 dark:text-brand-500">
      {icono}
    </span>
    <span className="min-w-0">
      <span className="block text-sm font-bold group-hover:text-brand-600">{titulo}</span>
      <span className="block text-[11px] text-zinc-500">{nota}</span>
    </span>
  </button>
);
