import React, { useRef, useState } from 'react';
import { ArrowRight, Mic, Radio, ScreenShare, Video } from 'lucide-react';
import {
  FAMILIAS,
  serviciosDe,
  type Familia,
  type Intencion,
  type Servicio,
} from '../../lib/comercial/servicios';
import { FormularioContacto } from './FormularioContacto';
import { AgenteComercial } from './AgenteComercial';

/**
 * La página de contacto, entera, en una sola isla.
 *
 * Va junto —catálogo, formulario y agente— y no en tres islas separadas por una
 * razón concreta: las tres piezas tienen que hablarse. Pulsar «me interesa» en
 * una tarjeta del catálogo debe marcar ese servicio en el formulario, y el
 * agente debe poder hacer lo mismo al terminar una conversación.
 *
 * Con tres islas eso sólo se resuelve con eventos del DOM o con un script en
 * línea, y las dos vías son peores aquí: los eventos convierten un flujo simple
 * en algo que hay que depurar en el navegador, y un script en línea necesita su
 * firma en la política de contenido del diario, que se calcula leyendo el
 * fuente. Un `useState` compartido no necesita ninguna de las dos cosas.
 *
 * Se monta con `client:load` y no con `client:only`: así el catálogo entero sale
 * en el HTML servido. Es la página que tiene que encontrar quien busca
 * «publicidad periódico Almería», de modo que su contenido no puede depender de
 * que se ejecute JavaScript.
 */

const ICONOS: Record<Familia, React.ReactNode> = {
  web: <ScreenShare className="h-5 w-5" />,
  radio: <Radio className="h-5 w-5" />,
  contenido: <Mic className="h-5 w-5" />,
  produccion: <Video className="h-5 w-5" />,
};

export const ContactoApp: React.FC = () => {
  const [intencion, setIntencion] = useState<Intencion>('anunciarse');
  const [servicio, setServicio] = useState('');
  const formulario = useRef<HTMLDivElement | null>(null);

  /**
   * Elegir un servicio y bajar al formulario.
   *
   * Fuerza la intención comercial además de marcar el servicio: si alguien
   * pulsa «me interesa» en una cuña de radio teniendo abierta la pestaña de
   * redacción, el formulario le pediría un mensaje para la redacción y su
   * elección se habría perdido por el camino sin decir nada.
   */
  const interesa = (id: string | null) => {
    setIntencion('anunciarse');
    setServicio(id ?? '');
    /* `smooth` y un pequeño retardo: el formulario acaba de cambiar de forma
       —aparecen los campos comerciales— y desplazarse antes de que crezca deja
       la vista a media altura. */
    setTimeout(
      () => formulario.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      50
    );
  };

  return (
    <>
      {/* ── El catálogo ── */}
      <section className="mt-12" aria-labelledby="servicios">
        <h2
          id="servicios"
          className="border-b-2 border-zinc-900 pb-2 font-serif-title text-2xl font-black uppercase tracking-tight dark:border-zinc-100"
        >
          Qué podemos hacer por tu negocio
        </h2>

        <div className="mt-7 space-y-10">
          {FAMILIAS.map((f) => (
            <div key={f.id}>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-600/10 text-brand-600 dark:text-brand-500">
                  {ICONOS[f.id]}
                </span>
                <div>
                  <h3 className="font-serif-title text-xl font-black">{f.titulo}</h3>
                  <p className="mt-0.5 font-news-body text-[16px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {f.descripcion}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {serviciosDe(f.id).map((s) => (
                  <TarjetaServicio key={s.id} servicio={s} onInteresa={() => interesa(s.id)} />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/*
          Sin precios, y dicho en la página en vez de dejarlo notar. Quien busca
          una tarifa y no la encuentra sospecha que se la esconden; explicando
          por qué no está, la ausencia deja de ser un obstáculo.
        */}
        <p className="mt-8 rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300">
          <strong className="text-zinc-900 dark:text-zinc-100">Sobre las tarifas.</strong> No
          publicamos precios porque no hay uno solo: cambia según la duración,
          el número de formatos y la temporada. Cuéntanos qué necesitas y te
          mandamos una propuesta cerrada, sin compromiso.
        </p>
      </section>

      {/* ── El formulario ── */}
      <section ref={formulario} className="mt-14 scroll-mt-6" aria-labelledby="escribenos">
        <h2
          id="escribenos"
          className="border-b-2 border-zinc-900 pb-2 font-serif-title text-2xl font-black uppercase tracking-tight dark:border-zinc-100"
        >
          Escríbenos
        </h2>
        <div className="mt-6">
          <FormularioContacto
            intencion={intencion}
            onIntencion={setIntencion}
            servicio={servicio}
            onServicio={setServicio}
          />
        </div>
      </section>

      {/* El agente, flotando sobre todo. Sólo existe en esta página. */}
      <AgenteComercial onLlevarAlFormulario={interesa} />
    </>
  );
};

const TarjetaServicio: React.FC<{ servicio: Servicio; onInteresa: () => void }> = ({
  servicio,
  onInteresa,
}) => (
  <div className="flex flex-col rounded-xl border border-zinc-200 p-4 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600">
    <h4 className="font-serif-title text-[17px] font-black">{servicio.nombre}</h4>
    <p className="mt-1 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
      {servicio.resumen}
    </p>

    {servicio.donde && (
      <p className="mt-2.5 text-[12px] leading-snug text-zinc-500">
        <span className="font-bold uppercase tracking-wide">Dónde: </span>
        {servicio.donde}
      </p>
    )}
    {servicio.medidas && (
      <p className="mt-1 font-mono text-[12px] text-zinc-500">{servicio.medidas}</p>
    )}
    {servicio.fuerte && (
      <p className="mt-2.5 border-l-2 border-brand-600 pl-2.5 text-[13px] leading-snug text-zinc-700 dark:text-zinc-200">
        {servicio.fuerte}
      </p>
    )}

    {/* `mt-auto` empuja el botón al pie: en una rejilla de tarjetas de alto
        desigual, los botones sueltos a media altura se ven desordenados. */}
    <button
      type="button"
      onClick={onInteresa}
      className="mt-auto pt-3.5 inline-flex items-center gap-1.5 self-start text-[12px] font-bold uppercase tracking-wide text-brand-600 hover:underline dark:text-brand-500"
    >
      Me interesa <ArrowRight className="h-3.5 w-3.5" />
    </button>
  </div>
);
