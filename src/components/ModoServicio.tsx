import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Square,
  Type,
  WandSparkles,
  X,
} from 'lucide-react';
import { recogerArticulo, trocearTexto, useLocutor } from '../lib/voz';
import { useDictado } from '../lib/vozEntrada';
import { EJEMPLOS, interpretar } from '../lib/asistente/ordenes';
import { Orbe, type EstadoOrbe } from './Orbe';

/**
 * Modo Servicio: el asistente de lectura de cada noticia.
 *
 * Se maneja hablando. Ésa es la decisión de la que cuelga todo lo demás: quien
 * más lo necesita —el lector mayor, el que ve mal, el que va en el coche— no
 * quiere escribir en un teléfono. El micrófono ocupa el sitio principal,
 * entiende órdenes además de preguntas, y el teclado queda abajo para quien
 * prefiera escribir.
 *
 * El registro es el del periódico: versalitas con filete, rótulos en versal y
 * las respuestas presentadas como un suelto, con su antetítulo y su rúbrica. No
 * es un chat: es una sección del diario que además contesta.
 *
 *   Hablar            órdenes y preguntas, con lo que oye escrito en vivo
 *   Escuchar          la noticia entera en voz alta
 *   Explicar fácil    en lenguaje llano
 *   Traducir          inglés, alemán, francés y neerlandés
 *   Tamaño de letra   tres escalones, recordados de una noticia a otra
 */

const IDIOMAS = [
  { codigo: 'en', nombre: 'English', rotulo: 'Inglés' },
  { codigo: 'de', nombre: 'Deutsch', rotulo: 'Alemán' },
  { codigo: 'fr', nombre: 'Français', rotulo: 'Francés' },
  { codigo: 'nl', nombre: 'Nederlands', rotulo: 'Neerlandés' },
] as const;

const TAMANOS = ['normal', 'grande', 'enorme'] as const;
type Tamano = (typeof TAMANOS)[number];
const CLAVE_TAMANO = 'a24h:tamano-lectura';

/**
 * Justo encima de la barra de la radio, sea cual sea su altura. La publica el
 * reproductor midiéndose a sí mismo, porque esa barra puede recogerse.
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
  antetitulo: string;
  fuentes?: Fuente[];
}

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
  const [escrito, setEscrito] = useState('');
  const [ambito, setAmbito] = useState<Ambito>('esta');
  const [tamano, setTamano] = useState<Tamano>('normal');
  const [leyendo, setLeyendo] = useState<'nada' | 'noticia' | 'respuesta'>('nada');
  const cuerpo = useRef<HTMLDivElement | null>(null);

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
        /* Navegación privada: funciona igual, sólo que no se recuerda. */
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

  const moverTamano = useCallback(
    (hacia: 'mas' | 'menos') => {
      const paso = TAMANOS.indexOf(tamano);
      const siguiente = hacia === 'mas' ? Math.min(2, paso + 1) : Math.max(0, paso - 1);
      aplicarTamano(TAMANOS[siguiente]);
    },
    [tamano, aplicarTamano]
  );

  /* ---------------- consultas ---------------- */

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto]);

  useEffect(() => {
    if (estado === 'parado') setLeyendo('nada');
  }, [estado]);

  const pedir = useCallback(
    async (accion: string, extra: Record<string, unknown>, antetitulo: string) => {
      setCargando(antetitulo);
      setError(null);
      setRespuesta(null);
      parar();
      setVista('inicio');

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
          antetitulo,
          fuentes: datos.fuentes,
        });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setCargando(null);
      }
    },
    [slug, tipo, parar]
  );

  const leerNoticia = useCallback(() => {
    setLeyendo('noticia');
    hablar(recogerArticulo(objetivo, titulo), 'es');
  }, [hablar, objetivo, titulo]);

  /* ---------------- hablarle ---------------- */

  /**
   * Lo que dice el lector: primero se mira si es una orden y, si no lo es, se
   * trata como pregunta. Reconocer «para» aquí evita una llamada al modelo.
   */
  const atender = useCallback(
    (dicho: string) => {
      const orden = interpretar(dicho);

      switch (orden.tipo) {
        case 'parar':
          parar();
          return;
        case 'leer':
          leerNoticia();
          return;
        case 'facil':
          pedir('facil', {}, 'Explicación fácil');
          return;
        case 'traducir': {
          const idioma = IDIOMAS.find((i) => i.codigo === orden.idioma);
          pedir('traducir', { idioma: orden.idioma }, idioma?.rotulo ?? 'Traducción');
          return;
        }
        case 'letra':
          moverTamano(orden.hacia);
          return;
        case 'buscar':
          setAmbito('diario');
          pedir('buscar', { pregunta: orden.consulta }, 'En el diario');
          return;
        default:
          if (ambito === 'diario') pedir('buscar', { pregunta: orden.consulta }, 'En el diario');
          else pedir('preguntar', { pregunta: orden.consulta }, 'Sobre esta noticia');
      }
    },
    [ambito, leerNoticia, moverTamano, parar, pedir]
  );

  const dictado = useDictado({ alTerminar: atender });

  const enviarEscrito = (e: React.FormEvent) => {
    e.preventDefault();
    const texto = escrito.trim();
    if (!texto) return;
    setEscrito('');
    atender(texto);
  };

  /* ---------------- estado del orbe ---------------- */

  const estadoOrbe: EstadoOrbe =
    dictado.estado === 'escuchando'
      ? 'escuchando'
      : cargando
        ? 'pensando'
        : estado === 'leyendo'
          ? 'hablando'
          : 'quieto';

  const paso = TAMANOS.indexOf(tamano);
  const ocupado = cargando !== null;

  /* ------------------------------------------------------------ */

  if (!abierto) {
    return (
      <button
        onClick={() => setAbierto(true)}
        style={{ bottom: SOBRE_LA_RADIO }}
        /*
          En móvil, sólo el icono. La pastilla con rótulo tapaba dos líneas de
          la noticia en una pantalla de 390px, que es justo lo que el lector ha
          venido a leer. De tableta arriba sí cabe el nombre.
        */
        className="fixed right-4 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#0b1220]/95 backdrop-blur-md p-1.5 sm:py-2 sm:pl-2 sm:pr-4 shadow-2xl shadow-[#01142e]/40 ring-1 ring-white/12 hover:ring-sky-300/40 transition-all"
        aria-label="Abrir el Modo Servicio: hablarle, escuchar la noticia, agrandar la letra o traducirla"
      >
        <Orbe estado={estadoOrbe} tamano={34} />
        <span className="hidden sm:inline text-[11px] font-bold uppercase tracking-[0.16em] text-sky-100">
          {estado !== 'parado' ? 'Leyendo…' : 'Modo Servicio'}
        </span>
      </button>
    );
  }

  return (
    <div
      style={{ bottom: SOBRE_LA_RADIO }}
      className="fixed inset-x-2 sm:inset-x-auto sm:right-4 z-40 sm:w-[23.5rem] max-h-[80vh] sm:max-h-[34rem] flex flex-col rounded-2xl bg-[#0b1220]/97 text-sky-50 backdrop-blur-xl shadow-2xl shadow-[#01142e]/60 ring-1 ring-white/12 overflow-hidden"
      role="dialog"
      aria-label="Modo Servicio"
    >
      {/* ---------- mancheta ---------- */}
      <header className="relative px-4 pt-3.5 pb-3">
        <span
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(120% 150% at 10% 0%, rgba(10,77,163,0.5) 0%, transparent 68%)',
          }}
          aria-hidden="true"
        />
        <div className="relative flex items-center gap-3">
          <Orbe estado={estadoOrbe} tamano={36} />
          <span className="min-w-0 flex-1">
            <span className="block font-serif-title text-[15px] font-black leading-tight text-white">
              Modo Servicio
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300/60 truncate">
              {dictado.estado === 'escuchando'
                ? 'Te escucho'
                : cargando
                  ? cargando
                  : estado === 'leyendo'
                    ? `Leyendo · ${progreso.actual}/${progreso.total}`
                    : estado === 'pausado'
                      ? 'En pausa'
                      : 'Asistente de lectura'}
            </span>
          </span>
          <button
            onClick={() => setAbierto(false)}
            className="p-1.5 rounded-full text-sky-200/50 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Filete doble de sección, como bajo el nombre de una cabecera impresa. */}
      <span className="block h-px bg-sky-300/50" aria-hidden="true" />
      <span className="block h-px mt-[2px] bg-sky-300/20" aria-hidden="true" />

      <div ref={cuerpo} className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
        {vista === 'idiomas' ? (
          <div>
            <button
              onClick={() => setVista('inicio')}
              className="mb-3 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300/60 hover:text-white"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Volver
            </button>
            <div className="space-y-1.5">
              {IDIOMAS.map((idioma) => (
                <button
                  key={idioma.codigo}
                  onClick={() => pedir('traducir', { idioma: idioma.codigo }, idioma.rotulo)}
                  disabled={ocupado}
                  className="w-full flex items-baseline justify-between gap-3 border-b border-white/10 pb-2 text-left hover:border-sky-300/50 disabled:opacity-50 transition-colors group"
                >
                  <span className="font-serif-title text-base font-bold text-sky-50 group-hover:text-white">
                    {idioma.nombre}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300/50">
                    {idioma.rotulo}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* ---------- hablar: lo primero y lo más grande ---------- */}
            {dictado.soportado && (
              <div>
                <button
                  onClick={dictado.estado === 'escuchando' ? dictado.parar : dictado.empezar}
                  className={`w-full flex items-center justify-center gap-2.5 rounded-xl px-4 py-3.5 text-sm font-bold transition-all ${
                    dictado.estado === 'escuchando'
                      ? 'bg-white text-[#01142e] ring-1 ring-white'
                      : 'text-white ring-1 ring-sky-300/25 shadow-lg shadow-brand-600/25 hover:brightness-110'
                  }`}
                  style={
                    dictado.estado === 'escuchando'
                      ? undefined
                      : {
                          background:
                            'linear-gradient(135deg, #0a63d6 0%, #005ac0 55%, #00347a 100%)',
                        }
                  }
                >
                  <Mic className="w-5 h-5" />
                  {dictado.estado === 'escuchando' ? 'Te escucho… toca para parar' : 'Háblame'}
                </button>

                {/*
                  Lo que va entendiendo, en vivo. Sin esto el lector habla
                  contra un botón encendido sin saber si le oyen, que es la
                  queja de siempre con el dictado.
                */}
                {dictado.estado === 'escuchando' && (
                  <p className="mt-2 min-h-[1.25rem] font-serif-title text-sm italic text-sky-200/90">
                    {dictado.parcial || '…'}
                  </p>
                )}

                {dictado.estado === 'parado' && !dictado.error && !respuesta && !cargando && (
                  <p className="mt-2 text-[11px] leading-relaxed text-sky-300/50">
                    Prueba: <span className="text-sky-200/80">«{EJEMPLOS[0]}»</span>,{' '}
                    <span className="text-sky-200/80">«{EJEMPLOS[1]}»</span> o{' '}
                    <span className="text-sky-200/80">«{EJEMPLOS[2]}»</span>
                  </p>
                )}

                {dictado.error && (
                  <p className="mt-2 rounded-lg bg-amber-400/12 ring-1 ring-amber-300/25 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                    {dictado.error}
                  </p>
                )}
              </div>
            )}

            {/* ---------- lo que puede hacer ---------- */}
            <Rotulo texto="Qué puedo hacer" />

            <div className="space-y-1.5">
              {estado === 'parado' || leyendo !== 'noticia' ? (
                <Accion
                  icono={<Headphones className="w-4 h-4" />}
                  texto="Escuchar la noticia"
                  onClick={leerNoticia}
                  desactivado={!hayVoz}
                />
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={alternarPausa}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-white/10 ring-1 ring-white/15 px-4 py-2.5 text-sm font-bold text-sky-50 hover:bg-white/15"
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
                    className="rounded-lg bg-white/8 ring-1 ring-white/10 px-3.5 py-2.5 text-sky-100 hover:bg-white/15"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                </div>
              )}

              <Accion
                icono={<WandSparkles className="w-4 h-4" />}
                texto="Explicármela fácil"
                onClick={() => pedir('facil', {}, 'Explicación fácil')}
                desactivado={ocupado}
              />
              <Accion
                icono={<Languages className="w-4 h-4" />}
                texto="Traducirla"
                nota="4 idiomas"
                onClick={() => setVista('idiomas')}
              />
            </div>

            {/* ---------- tamaño de letra ---------- */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300/60">
                <Type className="w-3.5 h-3.5" />
                Tamaño de letra
              </span>
              <span className="flex items-center gap-1">
                <button
                  onClick={() => moverTamano('menos')}
                  disabled={paso === 0}
                  aria-label="Reducir el tamaño de letra"
                  className="p-1.5 rounded-md text-sky-100 hover:bg-white/10 disabled:opacity-25 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="flex gap-1 px-1" aria-hidden="true">
                  {TAMANOS.map((_, i) => (
                    <span
                      key={i}
                      className={`block w-1.5 h-1.5 rounded-full transition-colors ${
                        i <= paso ? 'bg-sky-300' : 'bg-white/20'
                      }`}
                    />
                  ))}
                </span>
                <button
                  onClick={() => moverTamano('mas')}
                  disabled={paso === TAMANOS.length - 1}
                  aria-label="Aumentar el tamaño de letra"
                  className="p-1.5 rounded-md text-sky-100 hover:bg-white/10 disabled:opacity-25 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          </>
        )}

        {cargando && (
          <p className="flex items-center gap-2 border-t border-white/10 pt-3 text-sm text-sky-200/70">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            {cargando}…
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-red-500/12 ring-1 ring-red-400/30 px-3 py-2.5 text-sm text-red-200">
            {error}
          </p>
        )}

        {/* ---------- la respuesta, presentada como un suelto ---------- */}
        {respuesta && !cargando && (
          <article className="border-t border-white/10 pt-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                <span className="w-4 h-px bg-sky-300/60" aria-hidden="true" />
                {respuesta.antetitulo}
              </p>
              {hayVoz &&
                (leyendo === 'respuesta' && estado !== 'parado' ? (
                  <button
                    onClick={parar}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white/10 ring-1 ring-white/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-100"
                  >
                    <Square className="w-3 h-3" /> Parar
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setLeyendo('respuesta');
                      hablar(trocearTexto(respuesta.texto), respuesta.idioma);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-300/15 ring-1 ring-sky-300/30 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-200 hover:bg-sky-300/25"
                  >
                    <Headphones className="w-3 h-3" /> Oír
                  </button>
                ))}
            </div>

            {/* Serif para el cuerpo: es texto para leer, no una interfaz. */}
            <p className="font-news-body text-[13.5px] leading-[1.65] whitespace-pre-line text-sky-50/90">
              {respuesta.texto}
            </p>

            {respuesta.fuentes && respuesta.fuentes.length > 0 && (
              <ol className="mt-3.5 space-y-2">
                {respuesta.fuentes.map((fuente, i) => (
                  <li key={fuente.href} className="flex gap-2.5 text-[11px] leading-snug">
                    <span className="shrink-0 font-serif-title font-black tabular-nums text-sky-300/80">
                      {i + 1}
                    </span>
                    <a href={fuente.href} className="min-w-0 group">
                      <span className="block font-semibold text-sky-50/85 group-hover:text-white group-hover:underline">
                        {fuente.titulo}
                      </span>
                      <span className="block text-[10px] uppercase tracking-[0.12em] text-sky-300/40">
                        {fuente.seccion}
                        {fuente.fecha ? ` · ${fuente.fecha.split('-').reverse().join('/')}` : ''}
                      </span>
                    </a>
                  </li>
                ))}
              </ol>
            )}

            {/* Rúbrica: obligatoria y además honrada. */}
            <p className="mt-3.5 pt-2.5 border-t border-white/10 text-[10px] leading-snug text-sky-300/40">
              Redactado automáticamente a partir de lo publicado. Ante cualquier
              duda, manda el texto original.
            </p>
          </article>
        )}
      </div>

      {/* ---------- escribir, para quien prefiera ---------- */}
      <div className="border-t border-white/10 px-3 pt-2.5">
        <div className="inline-flex rounded-md bg-white/6 ring-1 ring-white/10 p-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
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
              className={`px-2.5 py-1 rounded transition-colors ${
                ambito === valor
                  ? 'bg-sky-300/20 text-white ring-1 ring-sky-300/30'
                  : 'text-sky-300/55 hover:text-sky-100'
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={enviarEscrito} className="flex items-center gap-1.5 px-3 pb-2.5 pt-1.5">
        <input
          value={escrito}
          onChange={(e) => setEscrito(e.target.value)}
          placeholder={ambito === 'diario' ? 'Busca en lo publicado…' : 'O escríbelo aquí…'}
          className="flex-1 min-w-0 bg-transparent text-sm text-sky-50 focus:outline-none placeholder:text-sky-300/35"
        />
        <button
          type="submit"
          disabled={!escrito.trim() || ocupado}
          aria-label="Enviar"
          className="p-2 rounded-md bg-brand-600 text-white disabled:opacity-25 hover:bg-brand-700 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

/* ---------------------------------------------------------------- */

/** Ladillo de sección: versalitas con filete, como en el papel. */
const Rotulo: React.FC<{ texto: string }> = ({ texto }) => (
  <p className="flex items-center gap-3 pt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300/50">
    {texto}
    <span className="flex-1 h-px bg-white/10" aria-hidden="true" />
  </p>
);

const Accion: React.FC<{
  icono: React.ReactNode;
  texto: string;
  nota?: string;
  onClick: () => void;
  desactivado?: boolean;
}> = ({ icono, texto, nota, onClick, desactivado }) => (
  <button
    onClick={onClick}
    disabled={desactivado}
    className="group w-full flex items-center gap-3 border-b border-white/8 pb-2.5 text-left hover:border-sky-300/40 disabled:opacity-40 transition-colors"
  >
    <span className="inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-md bg-sky-300/10 text-sky-300 group-hover:bg-sky-300 group-hover:text-[#01142e] transition-colors">
      {icono}
    </span>
    <span className="flex-1 font-serif-title text-[15px] font-bold text-sky-50 group-hover:text-white">
      {texto}
    </span>
    {nota && <span className="text-[10px] uppercase tracking-[0.14em] text-sky-300/40">{nota}</span>}
  </button>
);
