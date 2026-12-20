import React, { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  FAMILIAS,
  serviciosDe,
  type Familia,
  type Intencion,
  type Servicio,
} from '../../lib/comercial/servicios';
import { FormularioContacto } from './FormularioContacto';
import { AgenteComercial } from './AgenteComercial';
import { ILUSTRACIONES } from './Ilustraciones';
import { Ficha, IconoAMedida, IconoServicio, IconoTarifas } from './Iconos';

/**
 * La página de contacto, entera, en una sola isla.
 *
 * Va junto —catálogo, formulario y agente— y no en tres islas separadas por una
 * razón concreta: las tres piezas tienen que hablarse. Pulsar «me interesa» en
 * una tarjeta debe marcar ese servicio en el formulario, y el agente debe poder
 * hacer lo mismo al terminar una conversación.
 *
 * Con tres islas eso sólo se resuelve con eventos del DOM o con un script en
 * línea, y las dos vías son peores aquí: los eventos convierten un flujo simple
 * en algo que hay que depurar en el navegador, y un script en línea necesita su
 * firma en la política de contenido del diario. Un `useState` compartido no
 * necesita ninguna de las dos cosas.
 *
 * Se monta con `client:load` y no con `client:only`: así el catálogo entero sale
 * en el HTML servido. Es la página que tiene que encontrar quien busca
 * «publicidad periódico Almería», de modo que su contenido no puede depender de
 * que se ejecute JavaScript.
 */

export const ContactoApp: React.FC<{ correo?: string }> = ({ correo }) => {
  const [intencion, setIntencion] = useState<Intencion>('anunciarse');
  const [servicio, setServicio] = useState('');
  const formulario = useRef<HTMLDivElement | null>(null);

  /**
   * Elegir un servicio y bajar al formulario.
   *
   * Fuerza la intención comercial además de marcar el servicio: si alguien
   * pulsa «me interesa» en una cuña teniendo abierta la pestaña de redacción,
   * el formulario le pediría un mensaje para la redacción y su elección se
   * habría perdido por el camino sin decir nada.
   */
  const interesa = (id: string | null) => {
    setIntencion('anunciarse');
    setServicio(id ?? '');
    /* Un pequeño retardo: el formulario acaba de cambiar de forma —aparecen los
       campos comerciales— y desplazarse antes de que crezca deja la vista a
       media altura. */
    setTimeout(
      () => formulario.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      50
    );
  };

  return (
    <>
      <section className="mt-14" aria-labelledby="servicios">
        <Rotulo id="servicios" titulo="Qué podemos hacer por tu negocio" />

        <div className="mt-8 space-y-6">
          {FAMILIAS.map((f, i) => (
            <BloqueFamilia key={f.id} familia={f.id} indice={i} onInteresa={interesa} />
          ))}
        </div>

        {/*
          Sin precios, y dicho en la página en vez de dejarlo notar. Quien busca
          una tarifa y no la encuentra sospecha que se la esconden; explicando
          por qué no está, la ausencia deja de ser un obstáculo.
        */}
        <div className="con-gesto mt-8 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <div className="h-1 w-full bg-brand-600 dark:bg-brand-500" />
          <div className="flex items-start gap-4 bg-zinc-50 p-5 md:items-center md:p-6 dark:bg-zinc-900/50">
            <Ficha peque>
              <IconoTarifas />
            </Ficha>
            <p className="font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              <strong className="text-zinc-900 dark:text-zinc-100">Sobre las tarifas.</strong> No
              publicamos precios porque no hay uno solo: cambia según la duración,
              el número de formatos y la temporada. Cuéntanos qué necesitas y te
              mandamos una propuesta cerrada, sin compromiso.
            </p>
          </div>
        </div>
      </section>

      <section ref={formulario} className="mt-14 scroll-mt-6" aria-labelledby="escribenos">
        <Rotulo id="escribenos" titulo="Escríbenos" />
        <div className="mt-7">
          <FormularioContacto
            correo={correo}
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

/** Rótulo de sección, con el filete grueso del diario. */
const Rotulo: React.FC<{ id: string; titulo: string }> = ({ id, titulo }) => (
  <h2
    id={id}
    className="border-b-2 border-zinc-900 pb-2 font-serif-title text-2xl font-black uppercase tracking-tight dark:border-zinc-100"
  >
    {titulo}
  </h2>
);

/* ── El bloque de una familia ───────────────────────────────────────────── */

/**
 * Cada familia es un panel con su ilustración y sus servicios dentro.
 *
 * Antes eran cuatro listas seguidas con un icono pequeño delante, y no se
 * distinguían: al bajar, las trece tarjetas se leían como una sola parrilla y
 * no quedaba claro dónde acababa la radio y empezaba el contenido de marca.
 * Metiéndolas en un panel con fondo propio, cada familia es un objeto con
 * principio y final.
 *
 * La ilustración cambia de lado en los pares. Con las cuatro al mismo lado, la
 * página baja como una lista; alternando, la vista rebota de un lado a otro y
 * los cuatro bloques se leen como cuatro cosas distintas —que es lo que son—.
 */
const BloqueFamilia: React.FC<{
  familia: Familia;
  indice: number;
  onInteresa: (id: string | null) => void;
}> = ({ familia, indice, onInteresa }) => {
  const f = FAMILIAS.find((x) => x.id === familia)!;
  const Ilustracion = ILUSTRACIONES[familia];
  const servicios = serviciosDe(familia);
  const alReves = indice % 2 === 1;

  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/40">
      {/* ── Cabecera del panel ── */}
      <div
        className={`grid items-center gap-6 border-b border-zinc-200 bg-linear-to-br from-zinc-50 to-transparent p-6 sm:grid-cols-[1fr_auto] md:p-8 dark:border-zinc-800 dark:from-zinc-900 ${
          alReves ? 'sm:grid-cols-[auto_1fr]' : ''
        }`}
      >
        <div className={alReves ? 'sm:order-2' : ''}>
          <span className="inline-block rounded-full bg-brand-600/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand-600 dark:text-brand-500">
            {servicios.length} formatos
          </span>
          <h3 className="mt-2.5 font-serif-title text-2xl font-black leading-tight md:text-[1.75rem]">
            {f.titulo}
          </h3>
          <p className="mt-2 max-w-xl font-news-body text-[16px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            {f.descripcion}
          </p>
        </div>

        {/* La ilustración no se anuncia al lector de pantalla desde aquí: cada
            SVG ya lleva su propio `role` y su etiqueta. */}
        <Ilustracion
          className={`h-auto w-full max-w-[220px] justify-self-center text-zinc-900 sm:max-w-[200px] dark:text-zinc-100 ${
            alReves ? 'sm:order-1' : ''
          }`}
        />
      </div>

      {/* ── Los servicios ── */}
      <div className="grid grid-cols-1 gap-px bg-zinc-200 sm:grid-cols-2 dark:bg-zinc-800">
        {servicios.map((s) => (
          <TarjetaServicio key={s.id} servicio={s} onInteresa={() => onInteresa(s.id)} />
        ))}
        {/* Con un número impar de formatos, la última celda quedaba vacía y se
            veía el gris del filete: parecía que faltaba algo. Ese hueco es el
            sitio natural para decir que los formatos se combinan. */}
        {servicios.length % 2 === 1 && <TarjetaAMedida onInteresa={() => onInteresa(null)} />}
      </div>
    </article>
  );
};

/**
 * Una tarjeta de servicio.
 *
 * Las tarjetas van pegadas y separadas por un filete de un píxel —`gap-px`
 * sobre un fondo del color del borde—, no sueltas con margen entre ellas. Es la
 * diferencia entre una tabla de un periódico y una cuadrícula de tienda: pegadas
 * se leen como las secciones de un mismo bloque, que es lo que son.
 *
 * El filete azul de la izquierda aparece al pasar por encima y crece desde
 * cero. No está siempre porque cuatro filetes permanentes en una rejilla de dos
 * columnas compiten entre sí; apareciendo, dice cuál vas a pulsar.
 */
const TarjetaServicio: React.FC<{ servicio: Servicio; onInteresa: () => void }> = ({
  servicio,
  onInteresa,
}) => (
  <div className="con-gesto group relative flex flex-col bg-white p-5 transition-colors hover:bg-zinc-50 md:p-6 dark:bg-zinc-900 dark:hover:bg-zinc-800/60">
    <span className="absolute inset-y-0 left-0 w-0.5 origin-top scale-y-0 bg-brand-600 transition-transform duration-300 group-hover:scale-y-100 dark:bg-brand-500" />

    {/* El icono a la derecha del nombre y no encima: así la tarjeta no crece
        y los textos de toda la rejilla arrancan a la misma altura. */}
    <div className="flex items-start justify-between gap-4">
      <div>
        <h4 className="font-serif-title text-[18px] font-black leading-snug">{servicio.nombre}</h4>
        <p className="mt-1.5 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          {servicio.resumen}
        </p>
      </div>
      <Ficha peque>
        <IconoServicio id={servicio.id} />
      </Ficha>
    </div>

    {(servicio.donde || servicio.medidas) && (
      <dl className="mt-3.5 space-y-1.5 border-t border-dashed border-zinc-200 pt-3 text-[12px] leading-snug dark:border-zinc-700">
        {servicio.donde && (
          <div className="flex gap-2">
            <dt className="shrink-0 font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Dónde</dt>
            <dd className="text-zinc-600 dark:text-zinc-400">{servicio.donde}</dd>
          </div>
        )}
        {servicio.medidas && (
          <div className="flex gap-2">
            <dt className="shrink-0 font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Medida</dt>
            <dd className="font-mono text-zinc-600 dark:text-zinc-400">{servicio.medidas}</dd>
          </div>
        )}
      </dl>
    )}

    {servicio.fuerte && (
      <p className="mt-3.5 font-news-body text-[14px] italic leading-snug text-zinc-700 dark:text-zinc-200">
        {servicio.fuerte}
      </p>
    )}

    {/* `mt-auto` empuja el botón al pie: en una rejilla de tarjetas de alto
        desigual, los botones a media altura se ven desordenados. */}
    <button
      type="button"
      onClick={onInteresa}
      className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12px] font-bold uppercase tracking-wide text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-500"
    >
      Me interesa
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  </div>
);

/**
 * La celda que cierra una rejilla impar.
 *
 * Lleva la trama de puntos de la cabecera para que se lea como otra cosa que
 * un servicio más: no es un formato, es la puerta a combinarlos.
 *
 * Sólo existe en la rejilla de dos columnas. En el móvil las tarjetas van una
 * debajo de otra, no queda ningún hueco que cerrar, y repetida al final de
 * tres familias sería la misma frase tres veces.
 */
const TarjetaAMedida: React.FC<{ onInteresa: () => void }> = ({ onInteresa }) => (
  <div className="con-gesto tarjeta-medida group relative hidden flex-col p-5 sm:flex md:p-6">
    <div className="flex items-start justify-between gap-4">
      <div>
        <h4 className="font-serif-title text-[18px] font-black leading-snug">¿Otra combinación?</h4>
        <p className="mt-1.5 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          Los formatos se mezclan: diario, radio y contenido en una misma campaña. Si lo tuyo no
          encaja en ninguno, lo preparamos a medida.
        </p>
      </div>
      <Ficha peque>
        <IconoAMedida />
      </Ficha>
    </div>
    <button
      type="button"
      onClick={onInteresa}
      className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12px] font-bold uppercase tracking-wide text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-500"
    >
      Pedir una propuesta
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  </div>
);
