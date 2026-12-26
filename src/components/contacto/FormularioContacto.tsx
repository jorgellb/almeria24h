import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Send } from 'lucide-react';
import { AVISO_CASILLA, precargarTurnstile, useTurnstile } from '../../lib/turnstile-navegador';
import {
  INTENCIONES,
  PRESUPUESTOS,
  SERVICIOS,
  FAMILIAS,
  type Intencion,
} from '../../lib/comercial/servicios';
import { Ficha, IconoHecho, IconoIntencion } from './Iconos';

/**
 * El formulario, que cambia según a qué se venga.
 *
 * Es un solo formulario con tres caras y no tres formularios, y la diferencia
 * importa: quien llega con una noticia y quien llega a comprar no comparten ni
 * los campos ni el tono, pero sí el mecanismo —validación, envío, error,
 * gracias—. Con tres implementaciones, el día que se arregle un fallo de envío
 * se arregla en una y sigue roto en las otras dos.
 *
 * Los campos comerciales —empresa, servicio, presupuesto— sólo aparecen para
 * quien viene a anunciarse. Pedirle la empresa a un vecino que avisa de un
 * socavón es la forma más rápida de que cierre la página.
 */

interface Props {
  correo?: string;
  intencion: Intencion;
  onIntencion: (i: Intencion) => void;
  /** Servicio preseleccionado, desde el catálogo. */
  servicio: string;
  onServicio: (id: string) => void;
}

type Estado = 'escribiendo' | 'enviando' | 'enviado' | 'error';

export const FormularioContacto: React.FC<Props> = ({
  correo,
  intencion,
  onIntencion,
  servicio,
  onServicio,
}) => {
  const [estado, setEstado] = useState<Estado>('escribiendo');
  const [error, setError] = useState<string | null>(null);
  const [presupuesto, setPresupuesto] = useState('');
  const caja = useRef<HTMLFormElement | null>(null);
  /* El freno del doble envío va en una referencia y no en `estado`: el estado
     que ve esta función es el del último pintado, y dos pulsaciones seguidas
     —antes de que React vuelva a pintar— leían las dos «escribiendo». */
  const enviando = useRef(false);
  const antirrobots = useTurnstile('contacto');

  /* Al enviarse, el formulario desaparece con el foco dentro: pasa al «Recibido», que así se lee en voz alta. */
  const recibido = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (estado === 'enviado') recibido.current?.focus();
  }, [estado]);

  const comercial = intencion === 'anunciarse';
  const ficha = INTENCIONES.find((i) => i.id === intencion) ?? INTENCIONES[0];

  /* Al cambiar de intención se limpia el error: el que había se refería a un
     formulario que ya no está en pantalla. */
  useEffect(() => {
    setError(null);
    if (estado === 'error') setEstado('escribiendo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intencion]);

  const enviar = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando.current) return;

    const datos = new FormData(e.currentTarget);
    if (correo) {
      const asunto = encodeURIComponent(ficha.titulo + (comercial && servicio ? ' · ' + servicio : ''));
      const mensaje = ['nombre', 'empresa', 'email', 'telefono', 'mensaje']
        .map(campo => datos.get(campo)).filter(Boolean);
      if (comercial && presupuesto) mensaje.push(presupuesto);
      window.location.href = 'mailto:' + correo + '?subject=' + asunto + '&body=' +
        encodeURIComponent(mensaje.join('\n'));
      return;
    }
    enviando.current = true;
    setEstado('enviando');
    setError(null);

    try {
      // Una ficha anti-robots por envío: sin ella el servidor no guarda nada.
      const fichaAntirrobots = await antirrobots.ficha();
      const r = await fetch('/api/contacto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intencion,
          nombre: datos.get('nombre'),
          email: datos.get('email'),
          telefono: datos.get('telefono'),
          empresa: comercial ? datos.get('empresa') : '',
          servicio: comercial ? servicio : '',
          presupuesto: comercial ? presupuesto : '',
          mensaje: datos.get('mensaje'),
          /* De dónde venía. Dice qué contenido trae clientes, que es
             información que hoy no tiene nadie. */
          origen: typeof document !== 'undefined' ? document.referrer.slice(0, 200) : '',
          web: datos.get('web'),
          'cf-turnstile-response': fichaAntirrobots,
        }),
      });

      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? 'No se ha podido enviar.');

      setEstado('enviado');
    } catch (err) {
      setError((err as Error).message);
      setEstado('error');
    } finally {
      enviando.current = false;
    }
  };

  if (estado === 'enviado') {
    return (
      <div ref={recibido} tabIndex={-1} role="status" className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/5 p-8 text-center focus:outline-none">
        {/* La marca se dibuja al aparecer: es la confirmación de que ha llegado,
            y un dibujo que se completa delante de ti lo dice mejor que un
            icono que ya estaba. */}
        <IconoHecho className="mx-auto h-14 w-14 text-emerald-600" />
        <h3 className="mt-4 font-serif-title text-2xl font-black">Recibido</h3>
        <p className="mx-auto mt-2 max-w-md font-news-body text-[17px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          {ficha.respuesta}
        </p>
        <button
          type="button"
          onClick={() => {
            caja.current?.reset();
            setPresupuesto('');
            setEstado('escribiendo');
          }}
          className="mt-5 text-sm font-bold uppercase tracking-wide text-brand-600 hover:underline"
        >
          Enviar otro mensaje
        </button>
      </div>
    );
  }

  return (
    /* El guion anti-robots se trae al empezar a escribir, no al abrir la página. */
    <form ref={caja} onSubmit={enviar} onFocusCapture={() => void precargarTurnstile().catch(() => {})} className="space-y-5">
      {/* ── A qué vienes ── */}
      <fieldset>
        <legend className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          ¿De qué se trata?
        </legend>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {INTENCIONES.map((i) => {
            const puesta = i.id === intencion;
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => onIntencion(i.id)}
                aria-pressed={puesta}
                className={`con-gesto flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 ${
                  puesta
                    ? 'border-brand-600 bg-brand-600/5'
                    : 'border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600'
                }`}
              >
                <Ficha peque>
                  <IconoIntencion id={i.id} />
                </Ficha>
                <span>
                  <span className="block font-serif-title text-[15px] font-black">{i.titulo}</span>
                  <span className="mt-1 block text-[12px] leading-snug text-zinc-500">
                    {i.gancho}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* ── Comercial ── */}
      {comercial && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Qué te interesa
            </span>
            <select
              value={servicio}
              onChange={(e) => onServicio(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-[16px] focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Aún no lo sé — asesoradme</option>
              {FAMILIAS.map((f) => (
                <optgroup key={f.id} label={f.titulo}>
                  {SERVICIOS.filter((s) => s.familia === f.id).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Presupuesto orientativo
            </span>
            <select
              value={presupuesto}
              onChange={(e) => setPresupuesto(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-[16px] focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Sin indicar</option>
              {PRESUPUESTOS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.etiqueta}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* ── Quién eres ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo nombre="nombre" rotulo="Nombre" requerido autoComplete="name" />
        <Campo
          nombre="email"
          rotulo="Correo"
          tipo="email"
          requerido
          autoComplete="email"
          ayuda="Es por donde te contestamos."
        />
        <Campo nombre="telefono" rotulo="Teléfono (opcional)" tipo="tel" autoComplete="tel" />
        {comercial && (
          <Campo nombre="empresa" rotulo="Empresa o negocio" autoComplete="organization" />
        )}
      </div>

      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          {comercial ? 'Cuéntanos qué necesitas' : 'Tu mensaje'}
        </span>
        <textarea
          name="mensaje"
          required
          rows={5}
          maxLength={3000}
          placeholder={
            comercial
              ? 'A qué te dedicas, a quién quieres llegar y si tienes alguna fecha en mente.'
              : 'Cuéntanoslo con tus palabras. Si tienes fotos o documentos, dilo y te decimos cómo enviarlos.'
          }
          className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 font-news-body text-[16px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>

      {/*
        El señuelo. Va oculto para las personas y visible para los robots, que
        rellenan todo lo que encuentran en el HTML.

        `aria-hidden` y `tabIndex={-1}` para que un lector de pantalla ni lo
        anuncie ni lo alcance con el tabulador: sin eso, la trampa la pisaría
        exactamente quien navega sin ver, y su mensaje se descartaría en
        silencio. Se oculta con posición y no con `display:none` porque algunos
        robots saltan lo que está oculto del todo.
      */}
      <div className="absolute left-[-9999px] top-0" aria-hidden="true">
        <label>
          Si ves este campo, déjalo vacío
          <input type="text" name="web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {/* Aquí aparece la casilla de Cloudflare, solo si duda de que escriba una persona. */}
      <div ref={antirrobots.hueco} />

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={estado === 'enviando'}
          className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
        >
          {antirrobots.casilla ? (
            AVISO_CASILLA
          ) : estado === 'enviando' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Enviando…
            </>
          ) : (
            <>
              <Send className="h-4 w-4" /> {correo ? 'Abrir correo' : 'Enviar'}
            </>
          )}
        </button>
        <p className="text-xs text-zinc-500">{correo ? 'Completa el envío en tu aplicación de correo.' : ficha.respuesta}</p>
      </div>
    </form>
  );
};

const Campo: React.FC<{
  nombre: string;
  rotulo: string;
  tipo?: string;
  requerido?: boolean;
  autoComplete?: string;
  ayuda?: string;
}> = ({ nombre, rotulo, tipo = 'text', requerido, autoComplete, ayuda }) => (
  <label className="block">
    <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
      {rotulo}
    </span>
    <input
      type={tipo}
      name={nombre}
      required={requerido}
      autoComplete={autoComplete}
      className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-[16px] focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
    />
    {ayuda && <span className="mt-1 block text-[11px] text-zinc-500">{ayuda}</span>}
  </label>
);
