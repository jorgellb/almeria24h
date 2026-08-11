import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  Headphones,
  Languages,
  Loader2,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  Send,
  Sparkles,
  Square,
  Type,
  WandSparkles,
  X,
} from 'lucide-react';
import { recogerArticulo, trocearTexto, useLocutor } from '../lib/voz';
import { Orbe, type EstadoOrbe } from './Orbe';

/**
 * Modo Servicio: el asistente de lectura, flotante en cada noticia.
 *
 * No es un chat al que haya que ir: acompaña al lector donde ya está. Reúne
 * todo lo que antes andaba repartido —la barra de tamaño de letra y el botón
 * de escuchar vivían sueltos encima del texto, robándole sitio al titular— y
 * lo mete detrás de un solo botón.
 *
 *   Escuchar          la noticia entera, en voz alta
 *   Explicar fácil    en lenguaje llano, para quien no quiere pelearse
 *   Traducir          inglés, alemán, francés y neerlandés
 *   Tamaño de letra   tres escalones, recordados de una noticia a otra
 *   Preguntar         por voz o escrito, sobre lo que está leyendo
 *
 * Nada se genera en el navegador: se pide al servidor, que es quien tiene la
 * noticia publicada y la clave del modelo. Aquí sólo viaja el slug.
 */

const IDIOMAS = [
  { codigo: 'en', bandera: '🇬🇧', nombre: 'English' },
  { codigo: 'de', bandera: '🇩🇪', nombre: 'Deutsch' },
  { codigo: 'fr', bandera: '🇫🇷', nombre: 'Français' },
  { codigo: 'nl', bandera: '🇳🇱', nombre: 'Nederlands' },
] as const;

const TAMANOS = ['normal', 'grande', 'enorme'] as const;
type Tamano = (typeof TAMANOS)[number];
const CLAVE_TAMANO = 'a24h:tamano-lectura';

/**
 * Justo encima de la barra de la radio, sea cual sea su altura.
 *
 * La publica el reproductor midiéndose a sí mismo. Antes esta separación
 * estaba escrita a mano, y desde que la barra puede recogerse eso ya no vale:
 * con la barra escondida, el botón se quedaba flotando en mitad de la nada. El
 * respaldo cubre el instante anterior a que el reproductor se mida.
 */
const SOBRE_LA_RADIO = 'calc(var(--alto-radio, 5.5rem) + 1rem)';

interface Props {
  slug: string;
  titulo: string;
  tipo?: 'noticia' | 'entrada';
  /** Id del contenedor del texto, para leerlo y para agrandarlo. */
  objetivo?: string;
}

interface Fuente {
  titulo: string;
  href: string;
  fecha: string | null;
  seccion: string;
}

interface Respuesta {
  texto: string;
  idioma: string;
  titulo: string;
  /** Noticias en las que se apoya la respuesta, cuando busca en el archivo. */
  fuentes?: Fuente[];
}

/**
 * Sobre qué pregunta el lector.
 *
 * «esta» usa sólo la noticia abierta; «diario» busca en todo lo publicado. Se
 * pregunta en vez de adivinarlo: acertar el 80% de las veces significa fallar
 * el 20%, y un asistente que contesta sobre otra cosa desconcierta más que uno
 * que pide que elijas.
 */
type Ambito = 'esta' | 'diario';

export const ModoServicio: React.FC<Props> = ({
  slug,
  titulo,
  tipo = 'noticia',
  objetivo = 'cuerpo-lectura',
}) => {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<'inicio' | 'idiomas'>('inicio');
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [pregunta, setPregunta] = useState('');
  const [dictando, setDictando] = useState(false);
  const [ambito, setAmbito] = useState<Ambito>('esta');
  const [tamano, setTamano] = useState<Tamano>('normal');
  /** Qué se está locutando: la noticia o lo que ha escrito el asistente. */
  const [leyendo, setLeyendo] = useState<'nada' | 'noticia' | 'respuesta'>('nada');

  const { estado, progreso, soportado: hayVoz, hablar, alternarPausa, parar } = useLocutor();

  /* ---------------- tamaño de letra ---------------- */

  const aplicarTamano = useCallback(
    (nuevo: Tamano) => {
      const caja = document.getElementById(objetivo);
      if (caja) caja.dataset.tamano = nuevo;
      setTamano(nuevo);
      try {
        localStorage.setItem(CLAVE_TAMANO, nuevo);
      } catch {
        // Navegación privada con almacenamiento bloqueado: el botón sigue
        // funcionando en esta página, sólo que no se recuerda.
      }
    },
    [objetivo]
  );

  useEffect(() => {
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE_TAMANO);
    } catch {
      /* ignorado */
    }
    if (guardado && (TAMANOS as readonly string[]).includes(guardado)) {
      aplicarTamano(guardado as Tamano);
    }
  }, [aplicarTamano]);

  /* ---------------- panel ---------------- */

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto]);

  useEffect(() => {
    if (estado === 'parado') setLeyendo('nada');
  }, [estado]);

  /* ---------------- consultas al asistente ---------------- */

  const pedir = useCallback(
    async (accion: string, extra: Record<string, unknown>, rotulo: string) => {
      setCargando(rotulo);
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
        setRespuesta({
          texto: datos.texto,
          idioma: datos.idioma ?? 'es',
          titulo: rotulo,
          fuentes: datos.fuentes,
        });
        setVista('inicio');
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setCargando(null);
      }
    },
    [slug, tipo, parar]
  );

  const lanzarPregunta = useCallback(
    (texto: string) => {
      if (!texto.trim()) return;
      if (ambito === 'diario') {
        pedir('buscar', { pregunta: texto }, 'En el diario');
      } else {
        pedir('preguntar', { pregunta: texto }, 'Sobre esta noticia');
      }
    },
    [ambito, pedir]
  );

  const preguntar = (e: React.FormEvent) => {
    e.preventDefault();
    lanzarPregunta(pregunta);
  };

  /*
    Dictar. Es reconocimiento del propio navegador: sin coste y sin mandar
    audio a ningún sitio. Donde no exista, el campo de texto sigue ahí.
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
      lanzarPregunta(dicho);
    };
    reconocedor.onend = () => setDictando(false);
    reconocedor.onerror = () => setDictando(false);
    setDictando(true);
    reconocedor.start();
  };

  const hayDictado =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition);

  const leerNoticia = () => {
    setLeyendo('noticia');
    hablar(recogerArticulo(objetivo, titulo), 'es');
  };

  const leerRespuesta = () => {
    if (!respuesta) return;
    setLeyendo('respuesta');
    hablar(trocearTexto(respuesta.texto), respuesta.idioma);
  };

  /** Lo que refleja el orbe. */
  const estadoOrbe: EstadoOrbe = dictando
    ? 'escuchando'
    : cargando
      ? 'pensando'
      : estado === 'leyendo'
        ? 'hablando'
        : 'quieto';

  const hablando = estado !== 'parado';
  const paso = TAMANOS.indexOf(tamano);

  /* ------------------------------------------------------------ */

  if (!abierto) {
    return (
      <button
        onClick={() => setAbierto(true)}
        /*
          Por encima de la barra de la radio, que es fija abajo. Cuando el
          asistente está hablando, la pastilla se convierte en el orbe: el
          lector puede cerrar el panel y seguir viendo que le están leyendo.
        */
        style={{ bottom: SOBRE_LA_RADIO }}
        className="fixed right-4 z-40 inline-flex items-center gap-2.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm py-2 pl-2 pr-4 shadow-xl shadow-brand-950/15 ring-1 ring-zinc-900/10 dark:ring-white/10 hover:ring-brand-600/40 transition-all"
        aria-label="Abrir el Modo Servicio: escuchar, agrandar la letra, traducir o preguntar"
      >
        <Orbe estado={estadoOrbe} tamano={30} />
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-700 dark:text-zinc-200">
          {hablando ? 'Leyendo…' : 'Modo Servicio'}
        </span>
      </button>
    );
  }

  return (
    <div
      style={{ bottom: SOBRE_LA_RADIO }}
      className="fixed inset-x-0 sm:inset-x-auto sm:right-4 z-40 sm:w-[23.5rem] max-h-[82vh] sm:max-h-[34rem] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl shadow-2xl shadow-brand-950/25 ring-1 ring-zinc-900/10 dark:ring-white/10 overflow-hidden"
      role="dialog"
      aria-label="Modo Servicio"
    >
      {/* ---------- cabecera con el orbe ---------- */}
      <header className="relative flex items-center gap-3 px-4 py-3.5">
        {/* Velo azulado muy leve: separa la cabecera sin una línea dura. */}
        <span
          className="absolute inset-0 bg-linear-to-b from-brand-600/8 to-transparent"
          aria-hidden="true"
        />
        <Orbe estado={estadoOrbe} tamano={38} className="relative" />
        <span className="relative min-w-0 flex-1">
          <span className="block text-sm font-black leading-tight">Modo Servicio</span>
          <span className="block text-[11px] text-zinc-500 truncate">
            {dictando
              ? 'Te escucho…'
              : cargando
                ? `${cargando}…`
                : estado === 'leyendo'
                  ? `Leyendo · ${progreso.actual}/${progreso.total}`
                  : estado === 'pausado'
                    ? 'En pausa'
                    : 'sobre esta noticia'}
          </span>
        </span>
        <button
          onClick={() => setAbierto(false)}
          className="relative p-1.5 rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
        {vista === 'idiomas' ? (
          <div>
            <button
              onClick={() => setVista('inicio')}
              className="mb-2.5 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-zinc-500 hover:text-brand-600"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Volver
            </button>
            <div className="grid grid-cols-2 gap-2">
              {IDIOMAS.map((idioma) => (
                <button
                  key={idioma.codigo}
                  onClick={() => pedir('traducir', { idioma: idioma.codigo }, idioma.nombre)}
                  disabled={cargando !== null}
                  className="flex items-center gap-2 rounded-xl bg-zinc-100/70 dark:bg-zinc-900 px-3 py-2.5 text-sm font-semibold ring-1 ring-transparent hover:ring-brand-600/40 hover:text-brand-600 disabled:opacity-50 transition-all"
                >
                  <span aria-hidden="true">{idioma.bandera}</span>
                  {idioma.nombre}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* ---------- escuchar la noticia ---------- */}
            {hayVoz && (
              <div className="flex items-center gap-2">
                {leyendo !== 'noticia' || estado === 'parado' ? (
                  <button
                    onClick={leerNoticia}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white hover:bg-brand-700 shadow-lg shadow-brand-600/20 transition-colors"
                  >
                    <Headphones className="w-4 h-4" />
                    Escuchar la noticia
                  </button>
                ) : (
                  <>
                    <button
                      onClick={alternarPausa}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white hover:bg-brand-700 transition-colors"
                    >
                      {estado === 'leyendo' ? (
                        <>
                          <Pause className="w-4 h-4" /> Pausar
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" /> Continuar
                        </>
                      )}
                    </button>
                    <button
                      onClick={parar}
                      aria-label="Detener la lectura"
                      className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-3 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Square className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}

            {/* ---------- las dos acciones del modelo ---------- */}
            <div className="grid grid-cols-2 gap-2">
              <Accion
                icono={<WandSparkles className="w-4 h-4" />}
                titulo="Explicar fácil"
                nota="sin tecnicismos"
                ocupado={cargando === 'Explicación fácil'}
                onClick={() => pedir('facil', {}, 'Explicación fácil')}
              />
              <Accion
                icono={<Languages className="w-4 h-4" />}
                titulo="Traducir"
                nota="4 idiomas"
                onClick={() => setVista('idiomas')}
              />
            </div>

            {/* ---------- tamaño de letra ---------- */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-100/70 dark:bg-zinc-900 px-3 py-2">
              <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                <Type className="w-3.5 h-3.5" />
                Tamaño de letra
              </span>
              <span className="flex items-center gap-1">
                <button
                  onClick={() => aplicarTamano(TAMANOS[Math.max(0, paso - 1)])}
                  disabled={paso === 0}
                  aria-label="Reducir el tamaño de letra"
                  className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                {/* Tres puntos: se ve en qué escalón se está sin leer números. */}
                <span className="flex gap-1 px-1" aria-hidden="true">
                  {TAMANOS.map((_, i) => (
                    <span
                      key={i}
                      className={`block w-1.5 h-1.5 rounded-full transition-colors ${
                        i <= paso ? 'bg-brand-600' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    />
                  ))}
                </span>
                <button
                  onClick={() => aplicarTamano(TAMANOS[Math.min(TAMANOS.length - 1, paso + 1)])}
                  disabled={paso === TAMANOS.length - 1}
                  aria-label="Aumentar el tamaño de letra"
                  className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          </>
        )}

        {cargando && (
          <p className="flex items-center gap-2 rounded-xl bg-zinc-100/70 dark:bg-zinc-900 px-3 py-3 text-sm text-zinc-500">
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
          <div className="rounded-2xl bg-linear-to-b from-brand-600/8 to-transparent ring-1 ring-brand-600/15 p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-600 dark:text-brand-500">
                <Sparkles className="w-3.5 h-3.5" />
                {respuesta.titulo}
              </span>
              {hayVoz &&
                (leyendo === 'respuesta' && estado !== 'parado' ? (
                  <button
                    onClick={parar}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    <Square className="w-3 h-3" /> Parar
                  </button>
                ) : (
                  <button
                    onClick={leerRespuesta}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-brand-700"
                  >
                    <Headphones className="w-3 h-3" /> Escuchar
                  </button>
                ))}
            </div>

            <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-800 dark:text-zinc-200">
              {respuesta.texto}
            </p>

            {/*
              Las noticias en que se apoya, enlazadas y numeradas igual que en
              el texto. Es lo que separa esto de un chatbot: cada afirmación se
              puede ir a comprobar a la pieza firmada por la redacción.
            */}
            {respuesta.fuentes && respuesta.fuentes.length > 0 && (
              <ul className="mt-3 pt-2.5 border-t border-brand-600/15 space-y-1.5">
                {respuesta.fuentes.map((fuente, i) => (
                  <li key={fuente.href} className="flex gap-2 text-[11px] leading-snug">
                    <span className="shrink-0 font-black tabular-nums text-brand-600 dark:text-brand-500">
                      [{i + 1}]
                    </span>
                    <a href={fuente.href} className="min-w-0 hover:underline">
                      <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                        {fuente.titulo}
                      </span>
                      <span className="block text-zinc-400">
                        {fuente.seccion}
                        {fuente.fecha ? ` · ${fuente.fecha.split('-').reverse().join('/')}` : ''}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}

            {/*
              Obligatorio decirlo, y además es lo honrado: el lector tiene que
              saber que esto no lo ha escrito un redactor.
            */}
            <p className="mt-3 pt-2 border-t border-brand-600/15 text-[10px] leading-snug text-zinc-400">
              Generado automáticamente a partir de esta noticia. Ante cualquier
              duda, manda el texto original.
            </p>
          </div>
        )}
      </div>

      {/* ---------- preguntar ---------- */}
      <div className="border-t border-zinc-200/70 dark:border-zinc-800 px-3 pt-2.5">
        {/*
          Dónde buscar. Dos pestañas y no un desplegable: son dos, y así se ve
          de un golpe en cuál está el lector antes de escribir la pregunta.
        */}
        <div className="inline-flex rounded-lg bg-zinc-100 dark:bg-zinc-900 p-0.5 text-[11px] font-bold">
          {(
            [
              ['esta', 'Esta noticia'],
              ['diario', 'Todo el diario'],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setAmbito(valor)}
              aria-pressed={ambito === valor}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                ambito === valor
                  ? 'bg-white dark:bg-zinc-800 text-brand-600 dark:text-brand-500 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={preguntar} className="flex items-center gap-1.5 px-3 pb-2.5 pt-1.5">
        <input
          value={pregunta}
          onChange={(e) => setPregunta(e.target.value)}
          placeholder={
            ambito === 'diario'
              ? 'Busca en todo lo publicado…'
              : 'Pregunta sobre esta noticia…'
          }
          className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none placeholder:text-zinc-400"
        />
        {hayDictado && (
          <button
            type="button"
            onClick={dictar}
            aria-label="Dictar la pregunta"
            className={`p-2 rounded-lg transition-colors ${
              dictando
                ? 'bg-brand-600 text-white'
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
          className="p-2 rounded-lg bg-brand-600 text-white disabled:opacity-30 hover:bg-brand-700 transition-colors"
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
    className="group flex flex-col items-start gap-1.5 rounded-xl bg-zinc-100/70 dark:bg-zinc-900 px-3 py-2.5 text-left ring-1 ring-transparent hover:ring-brand-600/40 disabled:opacity-50 transition-all"
  >
    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-brand-600/10 text-brand-600 dark:text-brand-500 group-hover:bg-brand-600 group-hover:text-white transition-colors">
      {icono}
    </span>
    <span className="min-w-0">
      <span className="block text-[13px] font-bold leading-tight">{titulo}</span>
      <span className="block text-[10px] text-zinc-500">{nota}</span>
    </span>
  </button>
);
