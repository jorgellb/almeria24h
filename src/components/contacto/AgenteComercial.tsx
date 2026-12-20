import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { PREGUNTAS_DE_ARRANQUE } from '../../lib/comercial/prompts';
import { nombreDeServicio } from '../../lib/comercial/servicios';
import { precargarTurnstile, useTurnstile } from '../../lib/turnstile-navegador';

/**
 * El agente comercial: una ventana flotante, sólo en /contacto.
 *
 * Está aquí porque en una página de servicios la duda que frena una compra es
 * casi siempre pequeña y concreta —«¿el banner sale también en el móvil?»,
 * «¿la cuña me la grabáis vosotros?»—. Quien la tiene no llama por teléfono ni
 * rellena un formulario para preguntar eso: se va. Resolverla en el sitio es la
 * diferencia entre un contacto y una visita perdida.
 *
 * SÓLO EN ESTA PÁGINA, y no es una limitación técnica sino la decisión de
 * producto. Un chat que persigue al lector por las noticias estorba la lectura
 * y es exactamente lo que un diario no debe hacerle a quien viene a informarse.
 * Aquí, en cambio, quien ha entrado ya viene con intención comercial.
 *
 * Lo que dice está acotado en el servidor —`lib/comercial/prompts.ts`—: no da
 * precios, no da audiencias y no promete disponibilidad. Este componente sólo
 * pinta; las barreras no viven aquí, donde cualquiera podría saltárselas
 * llamando al endpoint directamente.
 */

interface Props {
  /**
   * Llevar al formulario con el servicio ya marcado.
   *
   * Es el remate del agente y el único punto donde deja de ser conversación y
   * pasa a ser un contacto. Sin esto, el cliente termina la charla convencido
   * y tiene que volver a buscar el formulario y recordar qué le habían
   * recomendado.
   */
  onLlevarAlFormulario: (servicio: string | null) => void;
}

interface Turno {
  de: 'cliente' | 'agente';
  texto: string;
}

/**
 * Justo encima de la barra de la radio, como el Modo Servicio: su alto lo
 * publica el reproductor en --alto-radio, y cambia al recogerla o con el aviso
 * de error. Con la separación escrita a mano, la ventana tapaba la barra.
 */
const SOBRE_LA_RADIO = 'calc(var(--alto-radio, 5.5rem) + 1rem)';

export const AgenteComercial: React.FC<Props> = ({ onLlevarAlFormulario }) => {
  const [abierto, setAbierto] = useState(false);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [escrito, setEscrito] = useState('');
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [siguientes, setSiguientes] = useState<string[]>([]);
  const [servicio, setServicio] = useState<string | null>(null);
  const fondo = useRef<HTMLDivElement | null>(null);
  const entrada = useRef<HTMLInputElement | null>(null);
  const lanzador = useRef<HTMLButtonElement | null>(null);
  /** Si al cerrarse el foco vuelve al botón de abrir (con la X o con Esc). */
  const devolverFoco = useRef(false);
  const antirrobots = useTurnstile('comercial');

  /* Al llegar una respuesta se baja del todo, o el cliente se queda mirando el
     final de la anterior sin saber que ya han contestado. */
  useEffect(() => {
    fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: 'smooth' });
  }, [turnos, pensando]);

  /*
    Cerrar con la X o con Esc devuelve el foco al botón de abrir: sin eso, quien
    va con teclado se quedaba con el foco en un botón que ya no existe y volvía
    al principio de la página. Con «Te interesa» no, que lleva al formulario.
  */
  const cerrar = useCallback(() => {
    devolverFoco.current = true;
    setAbierto(false);
  }, []);

  useEffect(() => {
    if (abierto) {
      entrada.current?.focus();
      // Quien abre el chat va a escribir: el guion anti-robots se trae ya.
      void precargarTurnstile().catch(() => {});
      return;
    }
    if (devolverFoco.current) {
      devolverFoco.current = false;
      lanzador.current?.focus();
    }
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto, cerrar]);

  const preguntar = async (texto: string) => {
    const pregunta = texto.trim();
    if (!pregunta || pensando) return;

    const nuevos: Turno[] = [...turnos, { de: 'cliente', texto: pregunta }];
    setTurnos(nuevos);
    setEscrito('');
    setSiguientes([]);
    setError(null);
    setPensando(true);

    try {
      // Una ficha anti-robots por mensaje: cada una vale una sola vez.
      const fichaAntirrobots = await antirrobots.ficha();
      const r = await fetch('/api/comercial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        /* Se manda el historial SIN el turno nuevo: ése va aparte como la
           pregunta. Mandarlo en los dos sitios se lo enseñaría dos veces al
           modelo y se pagaría dos veces por él. */
        body: JSON.stringify({ pregunta, historial: turnos, 'cf-turnstile-response': fichaAntirrobots }),
      });

      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? 'No he podido responder.');

      setTurnos([...nuevos, { de: 'agente', texto: d.texto }]);
      setSiguientes(Array.isArray(d.siguientes) ? d.siguientes : []);
      if (d.servicio) setServicio(d.servicio);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPensando(false);
    }
  };

  /* ── El botón, cuando está cerrada ── */
  if (!abierto) {
    return (
      <button
        ref={lanzador}
        type="button"
        onClick={() => setAbierto(true)}
        style={{ bottom: SOBRE_LA_RADIO }}
        className="fixed right-4 z-40 inline-flex items-center gap-2.5 rounded-full bg-brand-600 py-3 pl-4 pr-5 text-white shadow-xl shadow-brand-600/25 transition-transform hover:scale-105 sm:right-6"
      >
        <MessageCircle className="h-5 w-5" />
        <span className="text-sm font-extrabold uppercase tracking-wide">Consúltanos</span>
      </button>
    );
  }

  const sugerencias = turnos.length === 0 ? PREGUNTAS_DE_ARRANQUE : siguientes;

  return (
    /*
      Encima de la barra de la radio (SOBRE_LA_RADIO): abajo del todo vive el
      reproductor del diario, y una ventana pegada al borde inferior le taparía
      el botón de reproducir. Esta página no puede romper la radio por atender
      una consulta comercial.

      El alto máximo es lo que queda a la vista entre la barra y el borde de
      arriba. Con `vh` a secas, en el móvil se salía por arriba (mide la
      pantalla con las barras del navegador escondidas); `dvh` es lo visible de
      verdad, y va en @supports (la variante `supports-`) porque, con var()
      dentro, un navegador que no lo entienda se quedaría sin ningún tope.
    */
    <div
      style={{ bottom: SOBRE_LA_RADIO }}
      className="fixed right-2 left-2 z-40 flex max-h-[min(70vh,calc(100vh_-_var(--alto-radio,5.5rem)_-_2rem))] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl supports-[height:100dvh]:max-h-[min(70dvh,calc(100dvh_-_var(--alto-radio,5.5rem)_-_2rem))] sm:left-auto sm:right-6 sm:w-[26rem] dark:border-zinc-700 dark:bg-zinc-900"
    >
      {/* ── Cabecera ── */}
      <header className="flex shrink-0 items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-serif-title text-[15px] font-black leading-tight">
            Consultas comerciales
          </p>
          <p className="text-[11px] text-zinc-500">Te resuelvo dudas sobre los servicios</p>
        </div>
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar"
          className="shrink-0 rounded-full p-1.5 text-zinc-400 transition-colors hover:text-zinc-900 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* ── Conversación ── */}
      <div ref={fondo} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {turnos.length === 0 && (
          <p className="font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            Pregúntame lo que quieras sobre publicidad en el diario, en la radio
            o contenido de marca. Para la tarifa te pasa el equipo comercial:
            depende de la duración y del volumen.
          </p>
        )}

        {turnos.map((t, i) => (
          <div key={i} className={t.de === 'cliente' ? 'flex justify-end' : ''}>
            <p
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 font-news-body text-[15px] leading-relaxed ${
                t.de === 'cliente'
                  ? 'bg-brand-600 text-white'
                  : 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100'
              }`}
            >
              {t.texto}
            </p>
          </div>
        ))}

        {pensando && (
          <p className="inline-flex items-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Un momento…
          </p>
        )}

        {error && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200">
            {error}
          </p>
        )}

        {/* Remate: cuando ya sabe qué le encaja, se lo lleva al formulario. */}
        {servicio && !pensando && (
          <button
            type="button"
            onClick={() => {
              onLlevarAlFormulario(servicio);
              setAbierto(false);
            }}
            className="w-full rounded-xl border-2 border-brand-600 bg-brand-600/5 px-4 py-3 text-left transition-colors hover:bg-brand-600/10"
          >
            <span className="block text-[11px] font-bold uppercase tracking-wide text-brand-600">
              Te interesa
            </span>
            <span className="mt-0.5 block font-serif-title text-[15px] font-black">
              {nombreDeServicio(servicio) ?? 'Pedir información'}
            </span>
            <span className="mt-1 block text-[12px] text-zinc-500">
              Pulsa y te llevo al formulario con esto ya marcado.
            </span>
          </button>
        )}
      </div>

      {/* ── Sugerencias y entrada ── */}
      <div className="shrink-0 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
        {sugerencias.length > 0 && !pensando && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {sugerencias.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => preguntar(s)}
                className="rounded-full border border-zinc-300 px-3 py-1.5 text-left text-[12px] leading-snug transition-colors hover:border-brand-600 hover:text-brand-600 dark:border-zinc-700"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Aquí aparece la casilla de Cloudflare, solo si duda de que escriba una persona. */}
        <div ref={antirrobots.hueco} className="mb-2 empty:mb-0" />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            preguntar(escrito);
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={entrada}
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            maxLength={500}
            placeholder="Escribe tu consulta…"
            aria-label="Tu consulta"
            className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <button
            type="submit"
            disabled={pensando || !escrito.trim()}
            aria-label="Enviar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {/*
          Dicho sin letra pequeña: es un asistente automático. Ocultarlo sería
          hacer creer que hay una persona al otro lado, y quien luego reciba la
          llamada del comercial notará la diferencia. Además avisa de que aquí
          no hay tarifas, que es lo que más se pregunta.
        */}
        <p className="mt-2 text-center text-[10px] leading-snug text-zinc-400">
          Asistente automático. No da precios ni cierra contrataciones.
        </p>
      </div>
    </div>
  );
};
