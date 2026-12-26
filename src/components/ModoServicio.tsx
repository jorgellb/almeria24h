import React, { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { ArrowLeft, ArrowUp, BookOpen, Check, Copy, Headphones, Languages, Pause, Play, RotateCcw, Square, X } from 'lucide-react';
import { recogerArticulo, trocearTexto, useLocutor } from '../lib/voz';
import { interpretar } from '../lib/asistente/ordenes';
import { enParrafos, frasear } from '../lib/asistente/presentar';
import { CLAVE_TAMANO, ROTULO_TAMANO, TAMANOS, moverTamano, tamanoGuardado, type Tamano } from '../lib/tamanoLectura';
import { useSobreElTeclado } from '../lib/tecladoMovil';
import { AVISO_CASILLA, precargarTurnstile, useTurnstile } from '../lib/turnstile-navegador';

/**
 * El redactor de guardia (rehecho el 16-dic).
 *
 * Lo que tenía que mejorar, dicho por Jorge: «más intuitivo, mejor diseñado».
 * Lo que fallaba al usarlo: casi todo eran rótulos pequeños en gris, el control
 * de letra eran dos palabras y tres puntos, traducir obligaba a abrir otra
 * pantalla y nada decía que la caja de abajo era para preguntar.
 *
 * Ahora el panel se lee en tres partes, de arriba abajo, en el orden en que
 * se usa: lo que se puede hacer con ESTA noticia (tres botones grandes con
 * icono), el tamaño de letra (cinco «A» de menor a mayor, con la del medio
 * marcada, que es la de siempre) y, al pie y siempre a mano, preguntar.
 *
 * Lo que se conserva porque es lo que lo hace de un periódico y no un chat
 * cualquiera: cada frase de una respuesta va atada a la noticia publicada de
 * la que sale, y pasar por una enciende la otra.
 */

const IDIOMAS = [
  { codigo: 'en', nombre: 'English', rotulo: 'inglés' },
  { codigo: 'de', nombre: 'Deutsch', rotulo: 'alemán' },
  { codigo: 'fr', nombre: 'Français', rotulo: 'francés' },
  { codigo: 'nl', nombre: 'Nederlands', rotulo: 'neerlandés' },
] as const;

/**
 * Preguntas que casi cualquier noticia contesta. Son el ejemplo de para qué
 * sirve la caja: quien no sabe qué preguntar, pulsa una.
 */
const SUGERENCIAS = ['¿A quién afecta?', '¿Cuándo y dónde?', '¿Qué pasará ahora?'];

/** Tamaño de la «A» de cada paso del control, en px: se ve lo que se elige. */
const LETRA_DEL_PASO: Record<Tamano, number> = { menuda: 13, pequena: 15, normal: 17.5, grande: 20.5, enorme: 24 };

interface Props {
  slug: string;
  titulo: string;
  tipo?: 'noticia' | 'entrada';
  objetivo?: string;
}

interface Fuente {
  titulo: string;
  href: string;
  fecha: string | null;
  seccion: string;
  cabecera?: string;
}

type Accion = 'facil' | 'traducir' | 'preguntar' | 'buscar';

interface Peticion {
  accion: Accion;
  extra: Record<string, unknown>;
  antetitulo: string;
}

interface Respuesta {
  accion: Accion;
  texto: string;
  idioma: string;
  antetitulo: string;
  fuentes?: Fuente[];
  siguientes?: string[];
}

type Ambito = 'esta' | 'diario';

/** «2026-08-10» → «10 AGO 2026», que es como se fecha una pieza. */
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d} ${MESES[Number(m) - 1] ?? ''} ${a}`;
}

/*
  Un iPhone o un iPad, que dice ser un Mac. Solo para el consejo del modo silencio:
  callado, lee sin que se oiga y no hay forma de saberlo desde la página.
*/
const esMovilDeApple = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Flechas en un grupo de opciones: lo que espera quien navega con teclado. */
function conFlechas<T>(e: KeyboardEvent, opciones: readonly T[], actual: T, elegir: (o: T) => void) {
  const paso = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!paso) return;
  e.preventDefault();
  const i = Math.min(opciones.length - 1, Math.max(0, opciones.indexOf(actual) + paso));
  elegir(opciones[i]);
  const grupo = e.currentTarget as HTMLElement;
  requestAnimationFrame(() => grupo.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
}

export const ModoServicio: React.FC<Props> = ({ slug, titulo, tipo = 'noticia', objetivo = 'cuerpo-lectura' }) => {
  const [abierto, setAbierto] = useState(false);
  const [idiomas, setIdiomas] = useState(false);
  const [paso, setPaso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [escrito, setEscrito] = useState('');
  const [ambito, setAmbito] = useState<Ambito>('esta');
  // Lo que dejó puesto el guion del tema antes de pintar. La isla sólo se pinta
  // cerrada en el servidor, y ahí el tamaño no se ve, así que no hay desajuste.
  const [tamano, setTamano] = useState<Tamano>(() =>
    tamanoGuardado(typeof document === 'undefined' ? null : document.documentElement.dataset.tamanoLectura)
  );
  const [leyendo, setLeyendo] = useState<'nada' | 'noticia' | 'respuesta'>('nada');
  const [enlazada, setEnlazada] = useState<number | null>(null);
  const [copiado, setCopiado] = useState(false);
  /* La última petición: da el antetítulo mientras se compone y permite reintentar. */
  const [ultima, setUltima] = useState<Peticion | null>(null);

  const panel = useRef<HTMLElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const grupoIdiomas = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);
  const antirrobots = useTurnstile('asistente');
  const { ficha: fichaAntirrobots, cancelar: cancelarFicha, casilla } = antirrobots;
  /* La consulta en marcha. Al cerrar, volver o pedir otra cosa se corta, y lo que llegue tarde no se pinta. */
  const enMarcha = useRef<AbortController | null>(null);
  const idTitulo = useId();
  const idLetra = useId();

  const { estado, progreso, soportado: hayVoz, fallo: sinSonar, hablar, alternarPausa, parar } = useLocutor();
  useSobreElTeclado(panel, abierto);

  /* ---------------- tamaño de letra ---------------- */

  const aplicarTamano = useCallback((nuevo: Tamano) => {
    // En <html>, como lo pone el guion del tema antes de pintar.
    document.documentElement.dataset.tamanoLectura = nuevo;
    setTamano(nuevo);
    try {
      localStorage.setItem(CLAVE_TAMANO, nuevo);
    } catch {
      /* Navegación privada: se aplica, no se recuerda. */
    }
  }, []);

  /* ---------------- abrir, cerrar y foco ---------------- */

  /*
    Cortar la consulta en marcha. Sin esto, «Volver» no la paraba —la respuesta
    aparecía encima de lo que se estuviera haciendo— y, cerrado con la casilla
    de Cloudflare pendiente, el redactor seguía «ocupado» dos minutos al reabrirlo.
  */
  const cortar = useCallback(() => {
    enMarcha.current?.abort();
    enMarcha.current = null;
    cancelarFicha();
    setPaso(null);
  }, [cancelarFicha]);

  const cerrar = useCallback(() => {
    devolverFoco.current = true;
    cortar();
    setAbierto(false);
  }, [cortar]);

  // Si se deja la página a mitad, la consulta tampoco sigue.
  useEffect(() => () => enMarcha.current?.abort(), []);

  useEffect(() => {
    if (abierto) {
      // El foco entra en el panel: con teclado o lector de pantalla, abrirlo
      // y no saber dónde se está es lo mismo que no haberlo abierto.
      panel.current?.querySelector<HTMLElement>('[data-primero]')?.focus();
      // El guion anti-robots se trae al abrir el panel, no con cada noticia:
      // la mayoría de los lectores no lo abre nunca.
      void precargarTurnstile().catch(() => {});
      const alPulsar = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && cerrar();
      window.addEventListener('keydown', alPulsar);
      return () => window.removeEventListener('keydown', alPulsar);
    }
    if (devolverFoco.current) {
      devolverFoco.current = false;
      boton.current?.focus();
    }
    return undefined;
  }, [abierto, cerrar]);

  /*
    Los idiomas se abren debajo de los tres botones, y en una pantalla baja eso
    queda fuera de la vista: parecía que «Traducir» no hacía nada (23-dic). Se
    baja lo justo para que se vean enteros.
  */
  useEffect(() => {
    const zona = cuerpo.current;
    const grupo = grupoIdiomas.current;
    if (!idiomas || !zona || !grupo) return;
    const falta = grupo.getBoundingClientRect().bottom + 12 - zona.getBoundingClientRect().bottom;
    if (falta > 0) zona.scrollTop += falta;
  }, [idiomas]);

  /*
    El teclado del móvil tapa media pantalla, y con ella la casilla y el aviso: al
    pedirla, se recoge. Sin teclado a la vista, el foco se queda donde estaba.
  */
  useEffect(() => {
    if (casilla && panel.current?.dataset.teclado) (document.activeElement as HTMLElement | null)?.blur();
  }, [casilla]);

  /* ---------------- consultas ---------------- */

  const pedir = useCallback(
    async (peticion: Peticion) => {
      const { accion, extra, antetitulo } = peticion;
      cortar();
      const consulta = new AbortController();
      enMarcha.current = consulta;
      setUltima(peticion);
      setError(null);
      setRespuesta(null);
      setIdiomas(false);
      setCopiado(false);
      parar();

      /*
        Los pasos se anuncian mientras se trabaja: «contrastando cabeceras»
        dice qué se está haciendo y de paso explica por qué tarda unos segundos.
      */
      const pasos =
        accion === 'buscar'
          ? ['Consultando el archivo', 'Contrastando cabeceras y fechas', 'Redactando la respuesta']
          : accion === 'traducir'
            ? ['Leyendo la noticia', 'Traduciendo', 'Repasando nombres y lugares']
            : ['Leyendo la noticia', 'Redactando'];
      setPaso(pasos[0]);
      let i = 0;
      const reloj = setInterval(() => {
        i += 1;
        if (i < pasos.length) setPaso(pasos[i]);
      }, 1800);

      try {
        // Una ficha anti-robots por petición: cada una vale una sola vez.
        const ficha = await fichaAntirrobots();
        if (consulta.signal.aborted) return;
        const r = await fetch('/api/asistente', {
          method: 'POST',
          signal: consulta.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, tipo, accion, ...extra, 'cf-turnstile-response': ficha }),
        });
        const datos = await r.json().catch(() => ({}));
        if (consulta.signal.aborted) return;
        if (!r.ok) throw new Error(datos.error ?? 'No se ha podido completar. Inténtalo otra vez.');
        setRespuesta({
          accion,
          texto: datos.texto,
          idioma: datos.idioma ?? 'es',
          antetitulo,
          fuentes: datos.fuentes,
          siguientes: datos.siguientes,
        });
      } catch (e) {
        if (consulta.signal.aborted) return;
        setError(
          e instanceof TypeError
            ? 'No hay conexión con el diario. Comprueba la red e inténtalo otra vez.'
            : (e as Error).message
        );
      } finally {
        clearInterval(reloj);
        if (enMarcha.current === consulta) {
          enMarcha.current = null;
          setPaso(null);
          cuerpo.current?.scrollTo({ top: 0 });
        }
      }
    },
    [slug, tipo, parar, fichaAntirrobots, cortar]
  );

  const leerNoticia = useCallback(() => {
    setLeyendo('noticia');
    hablar(recogerArticulo(objetivo, titulo), 'es');
  }, [hablar, objetivo, titulo]);

  const facil = useCallback(() => pedir({ accion: 'facil', extra: {}, antetitulo: 'Explicada en fácil' }), [pedir]);

  const traducirA = useCallback(
    (codigo: string) => {
      const idioma = IDIOMAS.find((i) => i.codigo === codigo);
      pedir({ accion: 'traducir', extra: { idioma: codigo }, antetitulo: `En ${idioma?.rotulo ?? 'otro idioma'}` });
    },
    [pedir]
  );

  const preguntar = useCallback(
    (texto: string, donde: Ambito) =>
      donde === 'diario'
        ? pedir({ accion: 'buscar', extra: { pregunta: texto }, antetitulo: 'En el archivo' })
        : pedir({ accion: 'preguntar', extra: { pregunta: texto }, antetitulo: 'Sobre esta noticia' }),
    [pedir]
  );

  /* Lo escrito puede ser una orden («léemela», «ponla en inglés») o una pregunta. */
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
          facil();
          return;
        case 'traducir':
          traducirA(orden.idioma);
          return;
        case 'letra':
          aplicarTamano(moverTamano(tamano, orden.hacia));
          return;
        case 'buscar':
          setAmbito('diario');
          preguntar(orden.consulta, 'diario');
          return;
        default:
          preguntar(orden.consulta, ambito);
      }
    },
    [ambito, aplicarTamano, facil, leerNoticia, parar, preguntar, tamano, traducirA]
  );

  const enviar = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texto = escrito.trim();
    if (!texto || paso !== null) return;
    setEscrito('');
    atender(texto);
  };

  const volver = () => {
    if (leyendo === 'respuesta') parar();
    cortar();
    setRespuesta(null);
    setError(null);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[data-primero]')?.focus());
  };

  const copiar = async () => {
    if (!respuesta) return;
    try {
      await navigator.clipboard.writeText(respuesta.texto.replace(/\s*\[\d+\]/g, ''));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    } catch {
      /* Sin permiso para el portapapeles: el texto sigue ahí para seleccionarlo. */
    }
  };

  const ocupado = paso !== null;
  const enRespuesta = ocupado || respuesta !== null || error !== null;
  const leyendoNoticia = estado !== 'parado' && leyendo === 'noticia';
  const leyendoRespuesta = estado !== 'parado' && leyendo === 'respuesta';

  /* ------------------------------------------------------------ */

  if (!abierto) {
    return (
      <button
        ref={boton}
        onClick={() => setAbierto(true)}
        className="dial-ia llamada-ia fixed right-4 z-40"
        // Empieza por lo que se ve («Redactor de guardia. Pregunta, escucha o traduce»), para quien maneja la web con la voz (20-dic).
        // Leyendo, el texto que se ve ya dice lo que hace el botón: sin etiqueta.
        aria-label={leyendoNoticia ? undefined : 'Redactor de guardia. Pregunta, escucha o traduce: abre el asistente para escuchar la noticia, explicarla en fácil, traducirla o preguntar'}
      >
        <span className="relative block shrink-0">
          <img src="/img/logo-actualidad-peque.png" alt="" width="34" height="34" className="block rounded-lg" />
          <span className="piloto-ia" aria-hidden="true" />
        </span>
        {/* En móvil, sólo el logotipo: con rótulo tapaba dos líneas de la noticia. */}
        <span className="hidden sm:block text-left leading-tight">
          <span className="block text-[13.5px] font-semibold">
            {leyendoNoticia ? 'Leyendo la noticia…' : 'Redactor de guardia'}
          </span>{' '}
          <span className="block text-[12px] text-[color:var(--levante)]">
            {leyendoNoticia ? 'Pulsa para pausar o detener' : 'Pregunta, escucha o traduce'}
          </span>
        </span>
      </button>
    );
  }

  return (
    <section
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby={idTitulo}
      className="dial-ia panel-ia entra fixed inset-x-2 sm:inset-x-auto sm:right-4 z-40 sm:w-[25.5rem] flex flex-col"
    >
      {/* ── cabecera: quién atiende y que está de guardia ── */}
      <header className="cabecera-ia flex items-center gap-3 px-4 pt-3.5 pb-3 border-b border-[color:var(--filete)]">
        <span className="relative block shrink-0">
          <img src="/img/logo-actualidad-peque.png" alt="" width="40" height="40" className="block rounded-[10px]" />
          <span className="piloto-ia" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={idTitulo} className="font-serif-title text-[18px] font-black leading-tight tracking-tight">
            Redactor de guardia
          </h2>
          <p className="mt-0.5 text-[12.5px] leading-snug text-[color:var(--levante)]">
            Contesta solo con lo publicado
            <span className="resto-ia">
              {' '}
              en <span className="whitespace-nowrap">Actualidad Almanzora</span>
            </span>
          </p>
        </div>
        <button onClick={cerrar} className="boton-icono-ia" aria-label="Cerrar el redactor de guardia">
          <X size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </header>

      <div ref={cuerpo} className="cuerpo-ia flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4">
        {!enRespuesta ? (
          <>
            {/* ── esta noticia: tres cosas, tres botones ── */}
            <p className="rotulo-ia">Esta noticia</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                data-primero
                className="mosaico-ia"
                aria-pressed={leyendoNoticia}
                disabled={!hayVoz}
                onClick={leyendoNoticia ? alternarPausa : leerNoticia}
              >
                <span className="icono-ia" aria-hidden="true">
                  {leyendoNoticia ? (
                    estado === 'leyendo' ? <Pause size={18} /> : <Play size={18} />
                  ) : (
                    <Headphones size={18} />
                  )}
                </span>
                <span className="titulo-ia">
                  {leyendoNoticia ? (estado === 'leyendo' ? 'Pausar' : 'Seguir') : 'Escuchar'}
                </span>
                <span className="nota-mosaico-ia">
                  {!hayVoz ? 'No disponible aquí' : leyendoNoticia ? `Párrafo ${progreso.actual} de ${progreso.total}` : 'Te la leemos'}
                </span>
              </button>
              <button className="mosaico-ia" onClick={facil}>
                <span className="icono-ia" aria-hidden="true">
                  <BookOpen size={18} />
                </span>
                <span className="titulo-ia">En fácil</span>
                <span className="nota-mosaico-ia">Contada en llano</span>
              </button>
              <button className="mosaico-ia" aria-expanded={idiomas} onClick={() => setIdiomas((v) => !v)}>
                <span className="icono-ia" aria-hidden="true">
                  <Languages size={18} />
                </span>
                <span className="titulo-ia">Traducir</span>
                <span className="nota-mosaico-ia">A 4 idiomas</span>
              </button>
            </div>

            {leyendoNoticia && (
              <div className="mt-2 flex items-center gap-3 rounded-xl bg-[color:var(--papel)] border border-[color:var(--filete)] px-3 py-2 entra">
                <span className="relative h-1 flex-1 overflow-hidden rounded-full bg-[color:var(--filete)]" aria-hidden="true">
                  <i
                    className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--azul)] transition-[width] duration-500"
                    style={{ width: `${progreso.total ? (progreso.actual / progreso.total) * 100 : 0}%` }}
                  />
                </span>
                <button onClick={parar} className="accion-ia">
                  <Square size={14} aria-hidden="true" /> Detener
                </button>
              </div>
            )}

            {sinSonar ? (
              <p role="alert" className="mt-2 text-[13px] leading-snug">
                Este aparato no ha podido leerla en voz alta. Sube el volumen, quita el modo silencio y prueba otra vez.
              </p>
            ) : (
              leyendoNoticia &&
              esMovilDeApple() && (
                <p className="mt-2 text-[12.5px] leading-snug text-[color:var(--levante)]">¿No se oye? Quita el modo silencio.</p>
              )
            )}

            {idiomas && (
              <div ref={grupoIdiomas} className="mt-2 grid grid-cols-2 gap-2 entra" role="group" aria-label="Traducir la noticia a">
                {IDIOMAS.map((idioma) => (
                  <button key={idioma.codigo} onClick={() => traducirA(idioma.codigo)} className="idioma-ia" lang={idioma.codigo}>
                    <span>{idioma.nombre}</span>
                    <span className="util-ia">{idioma.codigo}</span>
                  </button>
                ))}
              </div>
            )}

            {/* ── tamaño de letra: cinco «A», la del medio es la de siempre ── */}
            <div className="fila-letra-ia mt-5 flex items-baseline justify-between gap-3">
              <p className="rotulo-ia" id={idLetra}>
                Tamaño de letra
              </p>
              <span className="text-[12.5px] font-medium text-[color:var(--levante)]">{ROTULO_TAMANO[tamano]}</span>
            </div>
            <div
              role="radiogroup"
              tabIndex={-1}
              aria-labelledby={idLetra}
              className="letra-ia mt-2"
              onKeyDown={(e) => conFlechas(e, TAMANOS, tamano, aplicarTamano)}
            >
              {TAMANOS.map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={t === tamano}
                  aria-label={`Letra ${ROTULO_TAMANO[t].toLowerCase()}`}
                  tabIndex={t === tamano ? 0 : -1}
                  data-tamano-opcion={t}
                  onClick={() => aplicarTamano(t)}
                >
                  <span className="a-ia" style={{ fontSize: LETRA_DEL_PASO[t] }} aria-hidden="true">
                    A
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <button onClick={volver} className="accion-ia accion-ia--suave" data-primero>
                <ArrowLeft size={15} aria-hidden="true" /> Volver
              </button>
              <span className="rotulo-ia ml-auto text-[color:var(--ocre)]">
                {respuesta?.antetitulo ?? ultima?.antetitulo}
              </span>
            </div>

            {/* ── componiendo ── */}
            {ocupado && (
              <div className="mt-5" data-ia-ocupado>
                {/* Con la casilla puesta no se está redactando nada: le toca al lector. */}
                {!casilla && (
                  <div className="h-[3px] overflow-hidden rounded-full bg-[color:var(--filete)]">
                    <i className="block h-full rounded-full bg-[color:var(--azul)] progreso-ia" />
                  </div>
                )}
                <p
                  className={casilla ? 'text-[16px] font-semibold' : 'mt-2.5 text-[13.5px] font-medium text-[color:var(--levante)]'}
                  role="status"
                >
                  {casilla ? AVISO_CASILLA : `${paso}…`}
                </p>
                {!casilla && (
                  <div className="mt-4 space-y-2.5" aria-hidden="true">
                    {[94, 100, 88, 62].map((ancho) => (
                      <span key={ancho} className="esqueleto-ia block" style={{ width: `${ancho}%` }} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {error && !ocupado && (
              <div role="alert" className="aviso-ia mt-5">
                <p>{error}</p>
                {ultima && (
                  <button onClick={() => pedir(ultima)} className="accion-ia mt-3">
                    <RotateCcw size={14} aria-hidden="true" /> Reintentar
                  </button>
                )}
              </div>
            )}

            {/* ── la respuesta, como una pieza breve ── */}
            {respuesta && !ocupado && (
              <article className="mt-4 entra" aria-live="polite">
                {respuesta.accion === 'traducir' ? (
                  <div lang={respuesta.idioma}>
                    {enParrafos(respuesta.texto).map((parrafo, i) =>
                      i === 0 ? (
                        // oxlint-disable-next-line react/no-array-index-key -- trozos de una respuesta fija: ni se reordenan ni se quitan
                        <h3 key={i} className="font-serif-title text-[19px] font-bold leading-snug">
                          {parrafo}
                        </h3>
                      ) : (
                        // oxlint-disable-next-line react/no-array-index-key -- trozos de una respuesta fija: ni se reordenan ni se quitan
                        <p key={i} className="mt-3 text-[15px] leading-[1.65]">
                          {parrafo}
                        </p>
                      )
                    )}
                  </div>
                ) : (
                  <p className="text-[16px] leading-[1.65]">
                    {frasear(respuesta.texto).map((f, i) => (
                      // oxlint-disable-next-line react/no-array-index-key -- trozos de una respuesta fija: ni se reordenan ni se quitan
                      <React.Fragment key={i}>
                        <span
                          className={f.fuente ? `frase-ia${f.fuente === enlazada ? ' activa' : ''}` : undefined}
                          onMouseEnter={() => f.fuente && setEnlazada(f.fuente)}
                          onMouseLeave={() => setEnlazada(null)}
                          onFocus={() => f.fuente && setEnlazada(f.fuente)}
                          onBlur={() => setEnlazada(null)}
                        >
                          {f.texto}
                          {/* La cifra lleva a su fuente con un enlace de verdad. */}
                          {f.fuente && (
                            <sup>
                              <a href={`#fuente-ia-${f.fuente}`} className="nota-ia">
                                {f.fuente}
                              </a>
                            </sup>
                          )}
                        </span>{' '}
                      </React.Fragment>
                    ))}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {hayVoz &&
                    (leyendoRespuesta ? (
                      <button onClick={parar} className="accion-ia">
                        <Square size={14} aria-hidden="true" /> Detener
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setLeyendo('respuesta');
                          hablar(trocearTexto(respuesta.texto.replace(/\s*\[\d+\]/g, '')), respuesta.idioma);
                        }}
                        className="accion-ia"
                      >
                        <Headphones size={15} aria-hidden="true" /> Escuchar
                      </button>
                    ))}
                  <button onClick={copiar} className="accion-ia accion-ia--suave">
                    {copiado ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    {copiado ? 'Copiado' : 'Copiar'}
                  </button>
                </div>

                {/* ── las fuentes: la atribución es el eje ── */}
                {respuesta.fuentes && respuesta.fuentes.length > 0 && (
                  <>
                    <p className="rotulo-ia mt-6">Publicado en el diario</p>
                    <ol className="mt-1.5">
                      {respuesta.fuentes.map((fuente, i) => {
                        const n = i + 1;
                        return (
                          // El resalte al pasar el ratón es sólo visual: lo que se pulsa es el enlace.
                          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                          <li
                            key={fuente.href}
                            id={`fuente-ia-${n}`}
                            className={`sintonia-ia flex gap-3 border-t border-[color:var(--filete)] py-2.5${enlazada === n ? ' activa' : ''}`}
                            onMouseEnter={() => setEnlazada(n)}
                            onMouseLeave={() => setEnlazada(null)}
                          >
                            <span className="numero-ia" aria-hidden="true">
                              {n}
                            </span>
                            <span className="min-w-0">
                              <a
                                href={fuente.href}
                                onFocus={() => setEnlazada(n)}
                                onBlur={() => setEnlazada(null)}
                                className="titular-ia block text-[13.5px] font-semibold leading-snug hover:text-[color:var(--azul)]"
                              >
                                {fuente.titulo}
                              </a>
                              <span className="util-ia mt-1 block">
                                {fuente.seccion}
                                {fuente.cabecera ? ` · ${fuente.cabecera}` : ''}
                                {fuente.fecha ? ` · ${fechaCorta(fuente.fecha)}` : ''}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                )}

                {respuesta.siguientes && respuesta.siguientes.length > 0 && (
                  <>
                    <p className="rotulo-ia mt-6">Seguir preguntando</p>
                    <div className="mt-2 flex flex-col items-start gap-1.5">
                      {respuesta.siguientes.map((s) => (
                        <button key={s} onClick={() => preguntar(s, 'diario')} className="chip-ia text-left">
                          {s}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <p className="mt-6 border-t border-[color:var(--filete)] pt-3 text-[12px] leading-relaxed text-[color:var(--levante)]">
                  Redactado a partir de lo publicado. Ante cualquier duda, manda el texto original.
                </p>
              </article>
            )}
          </div>
        )}
      </div>

      {/* ── preguntar: siempre al pie, también con una respuesta delante ── */}
      <footer className="pie-ia border-t border-[color:var(--filete)] px-4 pt-3 pb-3.5">
        <div className="ambito-ia flex items-center justify-between gap-3">
          <p className="rotulo-ia">Pregúntale</p>
          <div
            role="radiogroup"
            tabIndex={-1}
            aria-label="Dónde buscar la respuesta"
            className="segmentos-ia"
            onKeyDown={(e) => conFlechas(e, ['esta', 'diario'] as const, ambito, setAmbito)}
          >
            {(
              [
                ['esta', 'Esta noticia'],
                ['diario', 'Todo el archivo'],
              ] as const
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                role="radio"
                aria-checked={ambito === valor}
                tabIndex={ambito === valor ? 0 : -1}
                onClick={() => setAmbito(valor)}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>

        {!enRespuesta && ambito === 'esta' && (
          <div className="sugerencias-ia mt-2.5 flex flex-wrap gap-1.5">
            {SUGERENCIAS.map((s) => (
              <button key={s} onClick={() => preguntar(s, 'esta')} className="chip-ia">
                {s}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={enviar} className="campo-ia mt-2.5">
          <label htmlFor="pregunta-ia" className="sr-only">
            {ambito === 'diario' ? 'Pregunta a todo el archivo del diario' : 'Pregunta sobre esta noticia'}
          </label>
          <input
            id="pregunta-ia"
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            maxLength={300}
            enterKeyHint="send"
            autoComplete="off"
            // Con menos de 16 px, Safari amplía la página al tocar la caja y el panel se sale.
            placeholder={ambito === 'diario' ? 'Ej.: ¿qué se sabe del agua?' : 'Escribe tu pregunta…'}
            className="flex-1 min-w-0 bg-transparent py-2 text-[16px] focus:outline-none placeholder:text-[color:var(--levante)]"
          />
          <button type="submit" disabled={!escrito.trim() || ocupado} className="enviar-ia" aria-label="Enviar la pregunta">
            <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </form>
        {/* Aquí aparece la casilla de Cloudflare, solo si duda de que pregunte una persona. */}
        <div ref={antirrobots.hueco} className="mt-2 empty:mt-0" />
        {!enRespuesta && (
          <p className="ayuda-ia mt-2 text-[11.5px] leading-snug text-[color:var(--levante)]">
            También entiende «léemela», «ponla en inglés» o «letra más grande».
          </p>
        )}
      </footer>
    </section>
  );
};
