import React, { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { recogerArticulo, trocearTexto, useLocutor } from '../lib/voz';
import { EJEMPLOS, interpretar } from '../lib/asistente/ordenes';
import { useRadio } from '../lib/radioStore';

/**
 * El redactor de guardia.
 *
 * Concepto: sintonizar. La respuesta no se dibuja como burbuja de chat —se
 * compone como una pieza breve— y las fuentes que la sostienen entran debajo
 * como emisoras sintonizadas, numeradas y rotuladas con municipio, cabecera y
 * fecha. Pasar por una frase enciende la sintonía que la sostiene, y al revés.
 *
 * Esa atribución es el eje del diseño y no un pie de página, porque es lo único
 * que un periódico local puede ofrecer y un chatbot cualquiera no.
 *
 * Los rótulos de utilidad van en mono: frecuencia, municipio, cabecera, fecha y
 * numeración. Es el detalle que cose la parte de imprenta con la parte de
 * emisora; con la sans corriente esto se lee como una aplicación más.
 */

const IDIOMAS = [
  { codigo: 'en', nombre: 'English', rotulo: 'inglés' },
  { codigo: 'de', nombre: 'Deutsch', rotulo: 'alemán' },
  { codigo: 'fr', nombre: 'Français', rotulo: 'francés' },
  { codigo: 'nl', nombre: 'Nederlands', rotulo: 'neerlandés' },
] as const;

const TAMANOS = ['normal', 'grande', 'enorme'] as const;
type Tamano = (typeof TAMANOS)[number];
const CLAVE_TAMANO = 'a24h:tamano-lectura';

/** Justo encima de la barra de la radio, que puede recogerse. */
const SOBRE_LA_RADIO = 'calc(var(--alto-radio, 5.5rem) + 1rem)';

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

interface Respuesta {
  texto: string;
  idioma: string;
  antetitulo: string;
  fuentes?: Fuente[];
}

type Ambito = 'esta' | 'diario';

/** «2026-08-10» → «10 AGO 2026», que es como se fecha una pieza. */
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d} ${MESES[Number(m) - 1] ?? ''} ${a}`;
}

/**
 * Trocea la respuesta en frases y se queda con la fuente que cita cada una.
 *
 * El modelo escribe las referencias como [2] dentro del texto. Aquí se
 * convierten en el vínculo con la sintonía: sin esto, las fuentes serían una
 * lista al final que nadie relaciona con nada de lo que ha leído.
 */
function frasear(texto: string): Array<{ texto: string; fuente: number | null }> {
  const crudas = texto.match(/[^.!?…]+[.!?…]*/g) ?? [texto];
  return crudas
    .map((cruda) => {
      const frase = cruda.trim();
      const cita = frase.match(/\[(\d+)\]/);
      return {
        texto: frase.replace(/\s*\[\d+\](?:,\s*\[\d+\])*/g, '').trim(),
        fuente: cita ? Number(cita[1]) : null,
      };
    })
    .filter((f) => f.texto.length > 0);
}

export const ModoServicio: React.FC<Props> = ({
  slug,
  titulo,
  tipo = 'noticia',
  objetivo = 'cuerpo-lectura',
}) => {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<'inicio' | 'idiomas'>('inicio');
  const [paso, setPaso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [escrito, setEscrito] = useState('');
  const [ambito, setAmbito] = useState<Ambito>('esta');
  const [tamano, setTamano] = useState<Tamano>('normal');
  const [leyendo, setLeyendo] = useState<'nada' | 'noticia' | 'respuesta'>('nada');
  const [enlazada, setEnlazada] = useState<number | null>(null);

  const { estado, progreso, soportado: hayVoz, hablar, alternarPausa, parar } = useLocutor();
  const { isPlaying } = useRadio();

  /* ---------------- tamaño de letra ---------------- */

  const aplicarTamano = useCallback(
    (nuevo: Tamano) => {
      const caja = document.getElementById(objetivo);
      if (caja) caja.dataset.tamano = nuevo;
      setTamano(nuevo);
      try {
        localStorage.setItem(CLAVE_TAMANO, nuevo);
      } catch {
        /* Navegación privada: se aplica, no se recuerda. */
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
      const actual = TAMANOS.indexOf(tamano);
      aplicarTamano(TAMANOS[hacia === 'mas' ? Math.min(2, actual + 1) : Math.max(0, actual - 1)]);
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
      setError(null);
      setRespuesta(null);
      setVista('inicio');
      parar();

      /*
        Los pasos se anuncian mientras se trabaja. Un punto girando no dice
        nada; «contrastando cabeceras» dice qué se está haciendo y de paso
        explica por qué tarda unos segundos.
      */
      const pasos =
        accion === 'buscar'
          ? ['consultando el archivo', 'contrastando cabeceras y fechas', 'redactando']
          : ['leyendo la pieza', 'redactando'];
      setPaso(pasos[0]);
      let i = 0;
      const reloj = setInterval(() => {
        i += 1;
        if (i < pasos.length) setPaso(pasos[i]);
      }, 1400);

      try {
        const r = await fetch('/api/asistente', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, tipo, accion, ...extra }),
        });
        const datos = await r.json();
        if (!r.ok) throw new Error(datos.error ?? 'no se ha podido completar');
        setRespuesta({
          texto: datos.texto,
          idioma: datos.idioma ?? 'es',
          antetitulo,
          fuentes: datos.fuentes,
        });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        clearInterval(reloj);
        setPaso(null);
      }
    },
    [slug, tipo, parar]
  );

  const leerNoticia = useCallback(() => {
    setLeyendo('noticia');
    hablar(recogerArticulo(objetivo, titulo), 'es');
  }, [hablar, objetivo, titulo]);

  const atender = useCallback(
    (dicho: string) => {
      const orden = interpretar(dicho);
      switch (orden.tipo) {
        case 'parar': parar(); return;
        case 'leer': leerNoticia(); return;
        case 'facil': pedir('facil', {}, 'en fácil'); return;
        case 'traducir': {
          const idioma = IDIOMAS.find((i) => i.codigo === orden.idioma);
          pedir('traducir', { idioma: orden.idioma }, `en ${idioma?.rotulo ?? 'otro idioma'}`);
          return;
        }
        case 'letra': moverTamano(orden.hacia); return;
        case 'buscar':
          setAmbito('diario');
          pedir('buscar', { pregunta: orden.consulta }, 'en el archivo');
          return;
        default:
          if (ambito === 'diario') pedir('buscar', { pregunta: orden.consulta }, 'en el archivo');
          else pedir('preguntar', { pregunta: orden.consulta }, 'sobre esta pieza');
      }
    },
    [ambito, leerNoticia, moverTamano, parar, pedir]
  );


  const enviar = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texto = escrito.trim();
    if (!texto) return;
    setEscrito('');
    atender(texto);
  };

  const ocupado = paso !== null;
  const escalon = TAMANOS.indexOf(tamano);
  const frases = respuesta ? frasear(respuesta.texto) : [];

  /* ------------------------------------------------------------ */

  if (!abierto) {
    return (
      <button
        onClick={() => setAbierto(true)}
        style={{ bottom: SOBRE_LA_RADIO }}
        /*
          Cuadrado de esquina apenas redondeada, no pastilla: es el registro de
          esta interfaz. En móvil, sólo el icono; con rótulo tapaba dos líneas
          de la noticia, que es lo que el lector ha venido a leer.
        */
        className="dial-ia fixed right-4 z-40 inline-flex items-center gap-2.5 rounded-sm border border-[color:var(--filete)] bg-[color:var(--cal)] p-1.5 sm:pr-3.5 shadow-[0_1px_2px_rgba(16,20,28,.10)] hover:border-[color:var(--azul)] transition-colors"
        aria-label="Abrir el redactor de guardia: preguntar, escuchar la noticia o traducirla"
      >
        <img src="/img/logo-actualidad-peque.png" alt="" width="26" height="26" className="block" />
        <span className="util-ia hidden sm:inline">
          {estado !== 'parado' ? 'leyendo' : 'redactor de guardia'}
        </span>
      </button>
    );
  }

  return (
    <section
      style={{ bottom: SOBRE_LA_RADIO }}
      className="dial-ia fixed inset-x-2 sm:inset-x-auto sm:right-4 z-40 sm:w-[26rem] max-h-[82vh] flex flex-col rounded-sm border border-[color:var(--tinta)]/15 bg-[color:var(--cal)] text-[color:var(--tinta)] shadow-[0_24px_60px_-12px_rgba(16,20,28,.45),0_2px_6px_rgba(16,20,28,.12)] overflow-hidden"
      aria-label="Redactor de guardia"
    >
      {/*
        Mancheta. Dos tonos, como el logotipo de la casa: «Actualidad» en tinta
        y «Almanzora» en azul. El rol baja a la línea de utilidad de abajo: con
        el nombre completo ya no cabían los dos en la misma línea sin apretarlo
        todo, y la mancheta es lo que manda.
      */}
      <header className="flex items-baseline gap-3 bg-[color:var(--tinta)]/[0.04] px-4 pt-3.5 pb-2">
        <span className="font-serif-title text-[15px] font-black leading-none tracking-tight">
          Actualidad <span className="text-[color:var(--azul)]">Almanzora</span>
        </span>
        <button
          onClick={() => setAbierto(false)}
          className="util-ia ml-auto hover:text-[color:var(--tinta)] transition-colors"
          aria-label="Cerrar"
        >
          cerrar
        </button>
      </header>

      {/*
        El rol a la izquierda y la emisora a la derecha, en una sola línea.

        «Fuera de antena» se ha caído: con él, los cuatro rótulos no cabían en
        los 368px útiles del panel y la línea se partía en cuatro trozos. La
        frecuencia sola ya dice que hay emisora; el estado sólo habla cuando
        hay algo que decir, y entonces lo hace en rojo.
      */}
      {/*
        DOBLE FILETE bajo la mancheta, que es como cierra su cabecera un
        periódico: una línea fina y otra más marcada. Con un filete solo, la
        cabecera y las acciones parecían la misma lista.
      */}
      <div className="flex items-baseline gap-2.5 bg-[color:var(--tinta)]/[0.04] px-4 pb-3 border-b border-[color:var(--filete)]">
        <span className="util-ia">redactor de guardia</span>
        <span className="ml-auto text-[13px] tracking-tight" style={{ fontFamily: 'var(--font-util)' }}>
          105.6 <span className="util-ia">fm</span>
        </span>
        {isPlaying && (
          <span className="util-ia" style={{ color: 'var(--directo)' }}>
            en directo
          </span>
        )}
        {estado !== 'parado' && (
          <span className="util-ia">
            {progreso.actual}/{progreso.total}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3.5">
        {vista === 'idiomas' ? (
          <div>
            <button onClick={() => setVista('inicio')} className="util-ia mb-3 block hover:text-[color:var(--tinta)]">
              ← volver
            </button>
            <ul>
              {IDIOMAS.map((idioma) => (
                <li key={idioma.codigo}>
                  <button
                    onClick={() => pedir('traducir', { idioma: idioma.codigo }, `en ${idioma.rotulo}`)}
                    disabled={ocupado}
                    className="w-full flex items-baseline justify-between gap-3 border-b border-[color:var(--filete)] py-2.5 text-left hover:text-[color:var(--azul)] disabled:opacity-40"
                  >
                    <span className="font-serif-title text-base font-bold">{idioma.nombre}</span>
                    <span className="util-ia">{idioma.rotulo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          !respuesta &&
          !ocupado && (
            <>
              {/* ── acciones: lista con filete, no botones de colores ── */}
              <ul>
                {(estado === 'parado' || leyendo !== 'noticia') && hayVoz && (
                  <Accion texto="escuchar la noticia" onClick={leerNoticia} />
                )}
                {estado !== 'parado' && leyendo === 'noticia' && (
                  <li className="flex gap-4 border-b border-[color:var(--filete)] py-2.5">
                    <button onClick={alternarPausa} className="font-serif-title text-[17px] font-bold hover:text-[color:var(--azul)]">
                      {estado === 'leyendo' ? 'pausar' : 'continuar'}
                    </button>
                    <button onClick={parar} className="util-ia hover:text-[color:var(--tinta)]">detener</button>
                  </li>
                )}
                <Accion texto="explicarla en fácil" onClick={() => pedir('facil', {}, 'en fácil')} desactivado={ocupado} />
                <Accion texto="traducirla" nota="4 idiomas" onClick={() => setVista('idiomas')} />
              </ul>

              {/* ── tamaño de letra ── */}
              <div className="flex items-center justify-between gap-3 border-b border-[color:var(--filete)] py-2.5">
                <span className="util-ia">tamaño de letra</span>
                <span className="flex items-center gap-3">
                  <button onClick={() => moverTamano('menos')} disabled={escalon === 0} className="util-ia disabled:opacity-30 hover:text-[color:var(--tinta)]">menos</button>
                  <span className="flex gap-1" aria-hidden="true">
                    {TAMANOS.map((_, i) => (
                      <span
                        key={i}
                        className="block w-1 h-1"
                        style={{ background: i <= escalon ? 'var(--ocre)' : 'var(--filete)' }}
                      />
                    ))}
                  </span>
                  <button onClick={() => moverTamano('mas')} disabled={escalon === 2} className="util-ia disabled:opacity-30 hover:text-[color:var(--tinta)]">más</button>
                </span>
              </div>

              {/*
                El campo de abajo no es sólo para preguntar: también entiende
                órdenes escritas. Sin decirlo, nadie escribe «léemela» a una
                caja que pone «pregunta sobre esta pieza».
              */}
              <p className="util-ia en-frase mt-3.5">
                o escribe «{EJEMPLOS[0]}», «{EJEMPLOS[1]}» o «{EJEMPLOS[2]}»
              </p>
            </>
          )
        )}

        {/* ── componiendo ───────────────────────────────────── */}
        {ocupado && (
          <div>
            <div className="h-px bg-[color:var(--filete)] overflow-hidden">
              <i className="block h-px bg-[color:var(--azul)] progreso-ia" />
            </div>
            <p className="util-ia mt-2.5" role="status">{paso}</p>
          </div>
        )}

        {error && (
          <p className="mt-1 border-l-2 pl-3 py-1 text-sm" style={{ borderColor: 'var(--directo)', color: 'var(--directo)' }}>
            {error}
          </p>
        )}


        {/* ── la respuesta, como una pieza breve ─────────────── */}
        {respuesta && !ocupado && (
          <article className="entra">
            <p className="util-ia flex items-center gap-2.5" style={{ color: 'var(--ocre)' }}>
              {respuesta.antetitulo}
              <span className="flex-1 h-px" style={{ background: 'var(--filete)' }} />
            </p>

            <p className="mt-2.5 text-[15px] leading-[1.65]">
              {frases.map((f, i) => (
                <React.Fragment key={i}>
                  <span
                    className={`frase-ia${enlazada !== null && f.fuente === enlazada ? ' activa' : ''}`}
                    data-f={f.fuente ?? undefined}
                    onMouseEnter={() => f.fuente && setEnlazada(f.fuente)}
                    onMouseLeave={() => setEnlazada(null)}
                    onFocus={() => f.fuente && setEnlazada(f.fuente)}
                    onBlur={() => setEnlazada(null)}
                  >
                    {f.texto}
                    {/* La cifra lleva a su fuente: así el teclado llega a ella
                        con un enlace de verdad, y al enfocarlo la frase se
                        subraya igual que al pasar el ratón (el foco de React
                        sube hasta el span). */}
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

            {hayVoz && (
              <div className="mt-4 pt-3 border-t border-[color:var(--filete)] flex items-center gap-4">
                {leyendo === 'respuesta' && estado !== 'parado' ? (
                  <button onClick={parar} className="util-ia" style={{ color: 'var(--azul)' }}>detener</button>
                ) : (
                  <button
                    onClick={() => {
                      setLeyendo('respuesta');
                      hablar(trocearTexto(respuesta.texto), respuesta.idioma);
                    }}
                    className="util-ia"
                    style={{ color: 'var(--azul)' }}
                  >
                    escuchar la respuesta
                  </button>
                )}
                <span className="util-ia ml-auto">voz de la emisora</span>
              </div>
            )}

            {/* ── las sintonías: la atribución es el eje ──────── */}
            {respuesta.fuentes && respuesta.fuentes.length > 0 && (
              <>
                <p className="util-ia mt-5 mb-1">sintonizadas</p>
                <ol>
                  {respuesta.fuentes.map((fuente, i) => {
                    const n = i + 1;
                    const activa = enlazada === n;
                    return (
                      // El resalte al pasar el ratón es sólo visual: lo que se
                      // pulsa es el enlace de dentro.
                      // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                      <li
                        key={fuente.href}
                        id={`fuente-ia-${n}`}
                        className={`sintonia-ia border-t border-[color:var(--filete)] py-2.5${activa ? ' activa' : ''}`}
                        onMouseEnter={() => setEnlazada(n)}
                        onMouseLeave={() => setEnlazada(null)}
                      >
                        <span className="flex items-center gap-2">
                          <span className="aguja-ia block w-4 h-px" style={{ height: activa ? 2 : 1 }} />
                          <span className="util-ia" style={{ color: 'var(--ocre)' }}>
                            {String(n).padStart(2, '0')}
                          </span>
                        </span>
                        <a
                          href={fuente.href}
                          onFocus={() => setEnlazada(n)}
                          onBlur={() => setEnlazada(null)}
                          className="titular-ia mt-1 block text-[13px] leading-snug hover:text-[color:var(--azul)]"
                        >
                          {fuente.titulo}
                        </a>
                        <span className="util-ia mt-1 block">
                          {fuente.seccion}
                          {fuente.cabecera ? ` · ${fuente.cabecera}` : ''}
                          {fuente.fecha ? ` · ${fechaCorta(fuente.fecha)}` : ''}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}

            <p className="util-ia en-frase mt-4 pt-3 border-t border-[color:var(--filete)]">
              redactado a partir de lo publicado. ante cualquier duda, manda el
              texto original.
            </p>

            <button
              onClick={() => setRespuesta(null)}
              className="util-ia mt-3 hover:text-[color:var(--tinta)]"
            >
              ← volver a las acciones
            </button>
          </article>
        )}
      </div>

      {/*
        ── preguntar: un filete, no una caja ─────────────────

        Va sobre el mismo fondo entintado que la mancheta. Con las dos bandas,
        el panel se lee en tres partes —cabecera, cuerpo y pie— como una página
        compuesta, en vez de como una lista que se acaba donde se acaba.
      */}
      <div className="bg-[color:var(--tinta)]/[0.04] px-4 pt-2.5 pb-3 border-t border-[color:var(--filete)]">
        <div className="flex gap-4">
          {(
            [
              ['esta', 'esta pieza'],
              ['diario', 'todo el archivo'],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              onClick={() => setAmbito(valor)}
              aria-pressed={ambito === valor}
              className="util-ia pb-0.5 border-b"
              style={{
                color: ambito === valor ? 'var(--tinta)' : undefined,
                borderColor: ambito === valor ? 'var(--ocre)' : 'transparent',
              }}
            >
              {rotulo}
            </button>
          ))}
        </div>

        <form onSubmit={enviar} className="mt-2 flex items-baseline gap-3 border-b border-[color:var(--tinta)] pb-1.5 focus-within:border-[color:var(--azul)]">
          <label htmlFor="pregunta-ia" className="sr-only">escribe tu pregunta</label>
          <input
            id="pregunta-ia"
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            placeholder={ambito === 'diario' ? 'pregunta al archivo…' : 'pregunta sobre esta pieza…'}
            className="flex-1 min-w-0 bg-transparent font-serif-title text-lg focus:outline-none placeholder:text-[color:var(--levante)] placeholder:font-normal"
          />
          <button
            type="submit"
            disabled={!escrito.trim() || ocupado}
            className="util-ia disabled:opacity-30"
            style={{ color: 'var(--azul)' }}
          >
            preguntar
          </button>
        </form>

      </div>
    </section>
  );
};

/* ---------------------------------------------------------------- */

const Accion: React.FC<{
  texto: string;
  nota?: string;
  onClick: () => void;
  desactivado?: boolean;
}> = ({ texto, nota, onClick, desactivado }) => (
  <li>
    {/*
      LA ACCIÓN SE COMPORTA COMO UN BOTÓN SIN PARECER UNO.

      Eran renglones de texto: nada decía que se podían pulsar hasta que el
      ratón encima cambiaba el color. Ahora, al acercarse, aparece un cuadro
      ocre a la izquierda —el mismo gesto con el que un periódico marca una
      entradilla— y el renglón se desplaza un pelo. Es afinado, pero es lo que
      distingue una lista de un menú.
    */}
    <button
      onClick={onClick}
      disabled={desactivado}
      className="group w-full flex items-baseline gap-3 border-b border-[color:var(--filete)] py-2.5 text-left transition-colors hover:text-[color:var(--azul)] disabled:opacity-40"
    >
      <span
        aria-hidden="true"
        className="mt-[7px] block h-1.5 w-1.5 shrink-0 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
        style={{ background: 'var(--ocre)' }}
      />
      <span className="font-serif-title text-[17px] font-bold transition-transform duration-200 group-hover:translate-x-0.5">
        {texto}
      </span>
      {nota && <span className="util-ia ml-auto">{nota}</span>}
    </button>
  </li>
);
