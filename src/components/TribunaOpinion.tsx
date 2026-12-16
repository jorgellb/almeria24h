import React, { useMemo, useState } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { MostrarMas, usarReveladas, POR_TANDA } from './MostrarMas';
import { porOrdenEditorial } from '../lib/ordenEditorial';

/**
 * La sección de Opinión: el archivo completo con la maqueta del bloque de
 * portada, no una maqueta nueva.
 *
 * Esto se rehízo tres veces persiguiendo un diseño «propio» —tarjetas grandes,
 * fotos a 4:3, medallones con iniciales— y las tres quedaron peor que el bloque
 * que ya existía en la home. La elegancia de aquel bloque está en cinco
 * decisiones concretas, y ninguna de las tres versiones tenía ninguna:
 *
 *   · La fotografía es PEQUEÑA y redonda, 56 px, al lado de la firma. No es la
 *     protagonista: es el retrato de quien escribe.
 *   · El titular va en CURSIVA. Es la convención tipográfica del artículo de
 *     opinión desde que existen los periódicos, y es lo que hace que una página
 *     se lea como opinión antes de leer una palabra.
 *   · La fecha en monoespaciada y versalitas. Un detalle mínimo que da el aire
 *     de teletipo.
 *   · Un filete bajo la firma, separando a quien escribe de lo que escribe.
 *   · La entradilla en Merriweather, la de cuerpo de texto, no en la de
 *     titulares.
 *
 * Así que esta página extiende ese bloque en vez de competir con él: quien
 * pulsa «Opinión» en la portada llega a más de lo mismo, que es exactamente lo
 * que debe pasar.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
}

/**
 * La casa firma de dos formas —«Actualidad Almanzora» y «Editor Actualidad
 * Almanzora»— y eso no es una firma: es el periódico. Se agrupa para que las
 * firmas de verdad no queden enterradas bajo la cabecera.
 */
const ES_LA_CASA = /^(editor\s+)?actualidad\s+almanzora$/i;
const firmaDe = (autor?: string) =>
  !autor || ES_LA_CASA.test(autor.trim()) ? 'Redacción' : autor.trim();

/**
 * El nombre de la firma, en capital.
 *
 * En la base vienen gritados —«CLEMENTE FLORES», «JOSE Mª MARTÍNEZ DE HARO»—
 * porque así se escribieron en WordPress. Un índice de firmas en mayúsculas
 * sostenidas se lee peor y, en una página de opinión, parece un titular de
 * sucesos.
 *
 * Sólo se toca lo que viene entero en mayúsculas: si alguien escribió «Enrique
 * Fernández Bolea» con su capitalización, se respeta. Y las partículas se
 * quedan en minúscula, que es como se escribe un apellido en español: «Martínez
 * de Haro», no «Martínez De Haro».
 */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'van', 'von', 'di', 'el']);

function enCapital(nombre: string): string {
  if (nombre !== nombre.toUpperCase()) return nombre;
  return nombre
    .toLowerCase()
    .split(/\s+/)
    .map((palabra, i) =>
      i > 0 && PARTICULAS.has(palabra)
        ? palabra
        : palabra.charAt(0).toUpperCase() + palabra.slice(1)
    )
    .join(' ');
}

/** Iniciales para cuando la columna no trae fotografía. */
const iniciales = (nombre: string) =>
  nombre
    .replace(/\b(de|del|la|las|los|y)\b/gi, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });

/** El retrato redondo del bloque de portada, en dos tamaños. */
const Retrato: React.FC<{ pieza: ArticuloEnPortada; grande?: boolean }> = ({ pieza, grande }) => {
  const nombre = firmaDe(pieza.author);
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-amber-900/10 ring-1 ring-amber-900/20 dark:bg-amber-100/10 dark:ring-amber-100/15 ${
        grande ? 'h-20 w-20' : 'h-14 w-14'
      }`}
    >
      {hayFoto(pieza.imageUrl) ? (
        <img src={pieza.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span
          className={`font-serif-title font-black text-amber-900/70 dark:text-amber-500/80 ${
            grande ? 'text-2xl' : 'text-base'
          }`}
        >
          {iniciales(nombre)}
        </span>
      )}
    </span>
  );
};

/** Firma y fecha, con el filete debajo. El gesto que ordena la columna. */
const Credito: React.FC<{ pieza: ArticuloEnPortada; grande?: boolean }> = ({ pieza, grande }) => (
  <>
    <span className="flex items-center gap-3.5">
      <Retrato pieza={pieza} grande={grande} />
      <span className="min-w-0">
        {/* Sin recorte: una firma cortada a la mitad se lee como un fallo. */}
        <span
          className={`block font-bold uppercase leading-tight tracking-[0.15em] text-amber-900 dark:text-amber-500 ${
            grande ? 'text-sm' : 'text-[11px]'
          }`}
        >
          {enCapital(firmaDe(pieza.author))}
        </span>
        <span className="mt-0.5 block font-mono text-[10px] uppercase text-zinc-500">
          {fechaCorta(pieza.publishedAt)}
        </span>
      </span>
    </span>
    <span className="mt-4 mb-3 block h-px bg-amber-900/20 dark:bg-amber-100/15" />
  </>
);

export const TribunaOpinion: React.FC<Props> = ({ piezas, nombreSeccion, descripcion }) => {
  /*
    Firma elegida. El filtrado se hace aquí y no navegando porque en esta
    sección tenemos el archivo COMPLETO: 43 columnas de un límite de 50. En la
    portada esto mismo salió mal —se filtraba una ventana de 120 piezas sobre
    1507— pero aquí no hay ventana que valga.
  */
  const [firmaActiva, setFirmaActiva] = useState<string | null>(null);

  const todas = useMemo(
    () => [...piezas].sort(porOrdenEditorial),
    [piezas]
  );

  /* El índice se calcula sobre TODAS, no sobre lo filtrado: si no, al elegir
     una firma el índice se quedaría con una sola entrada y no habría vuelta. */
  const firmas = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of todas) {
      const f = firmaDe(p.author);
      cuenta.set(f, (cuenta.get(f) ?? 0) + 1);
    }
    return [...cuenta.entries()]
      .filter(([n]) => n !== 'Redacción')
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [todas]);

  const ordenadas = useMemo(
    () => (firmaActiva ? todas.filter((p) => firmaDe(p.author) === firmaActiva) : todas),
    [todas, firmaActiva]
  );

  /*
    El botón aquí sólo DESTAPA: la lista ya está entera en el navegador porque
    el índice de arriba cuenta sobre ella, y si sólo tuviera media tanda diría
    «Antas 15» y al pulsar saldrían cuatro.

    Va ANTES del return de lista vacía a propósito: un enganche de React no
    puede quedar detrás de un `return`, o al quedarse la sección sin piezas
    cambiaría el número de enganches entre un pintado y otro y React se rompe.
    Por eso recibe `ordenadas.slice(1)` en vez de `resto`, que se calcula más
    abajo: es la misma lista, la de después de la pieza que abre.
  */
  const { visibles: aLaVista, restantes, mas, reiniciar } = usarReveladas(
    ordenadas.slice(1),
    POR_TANDA
  );
  /* Al cambiar de filtro se vuelve a la primera tanda. */
  React.useEffect(reiniciar, [firmaActiva, reiniciar]);

  const posicionesCentrales = useAnunciosDeSeccion(aLaVista.length);

  /* Los tramos en que se parte la lista: uno por cada anuncio que toca, y el
     resto al final. Cada uno se pinta como una rejilla independiente. */
  const tramos = useMemo(() => {
    const grupos: { piezas: typeof aLaVista; anuncio: number | null }[] = [];
    let actual: typeof aLaVista = [];

    aLaVista.forEach((p, i) => {
      actual.push(p);
      if (posicionesCentrales.includes(i + 1)) {
        grupos.push({ piezas: actual, anuncio: posicionesCentrales.indexOf(i + 1) });
        actual = [];
      }
    });

    if (actual.length > 0) grupos.push({ piezas: actual, anuncio: null });
    return grupos;
  }, [aLaVista, posicionesCentrales]);

  if (ordenadas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl italic">
        Todavía no hay columnas publicadas.
      </p>
    );
  }

  const [abre] = ordenadas;
  const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera con el mismo aire que la del bloque: antetítulo, título, filete */}
        <header className="border-b border-amber-900/25 pb-5 dark:border-amber-100/20">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber-800 dark:text-amber-500">
            Tribuna
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {firmaActiva ? (
            /* Con filtro puesto manda saber qué se está viendo, no la
               descripción de la sección. */
            <p className="mt-3 font-news-body text-sm text-zinc-600 dark:text-zinc-400">
              Columnas de <span className="font-bold">{enCapital(firmaActiva)}</span>
            </p>
          ) : (
            descripcion && (
              <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {descripcion}
              </p>
            )
          )}
        </header>

        {/* La columna que abre: la misma pieza, a mayor tamaño */}
        <article className="border-b border-amber-900/15 py-9 dark:border-amber-100/10">
          <a href={enlace(abre)} className="group block sm:max-w-3xl">
            <Credito pieza={abre} grande />
            <h2 className="font-serif-title text-3xl font-bold italic leading-snug transition-colors group-hover:text-amber-800 dark:group-hover:text-amber-500 sm:text-[2.5rem]">
              {abre.title}
            </h2>
            {sinFirmaDuplicada(abre.subtitle, abre.author) && (
              <p className="mt-3.5 font-news-body text-base leading-relaxed text-zinc-600 dark:text-zinc-400 line-clamp-4">
                {sinFirmaDuplicada(abre.subtitle, abre.author)}
              </p>
            )}
          </a>
        </article>

        {/* Índice de firmas: nombres y número, sin adornos */}
        {firmas.length > 1 && (
          <nav className="border-b border-amber-900/15 py-5 dark:border-amber-100/10">
            <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-800/70 dark:text-amber-500/70">
              Firmas
            </p>
            <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
              {firmas.map(([nombre, n]) => {
                const activa = firmaActiva === nombre;
                return (
                  <li key={nombre}>
                    <button
                      type="button"
                      /* Pulsar la misma firma deshace el filtro: es lo que
                         espera quien la pulsa por segunda vez. */
                      onClick={() => setFirmaActiva(activa ? null : nombre)}
                      aria-pressed={activa}
                      className={`flex items-baseline gap-1.5 border-b transition-colors ${
                        activa
                          ? 'border-amber-800 text-amber-800 dark:border-amber-500 dark:text-amber-500'
                          : 'border-transparent hover:border-amber-900/40 dark:hover:border-amber-500/40'
                      }`}
                    >
                      <span className="font-serif-title text-[15px] font-bold italic">
                        {enCapital(nombre)}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-zinc-500">{n}</span>
                    </button>
                  </li>
                );
              })}

              {firmaActiva && (
                <li>
                  <button
                    type="button"
                    onClick={() => setFirmaActiva(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 underline underline-offset-4 hover:text-amber-800 dark:hover:text-amber-500"
                  >
                    Ver todas
                  </button>
                </li>
              )}
            </ul>
          </nav>
        )}

        {/*
          El archivo, en columnas con filete vertical. Es la rejilla del bloque
          de portada repetida hacia abajo: en móvil el filete se vuelve
          horizontal, como allí.
        */}
        {/*
          Relleno UNIFORME en todas las piezas y margen negativo en la lista.

          Antes se le quitaba el relleno a unas y a otras no, según la paridad
          del índice. Eso vale para dos columnas, pero las clases `sm:` siguen
          aplicando en tres, así que la segunda pieza perdía el relleno derecho
          —siendo la del medio— y la tercera el izquierdo. De ahí que unos
          bloques tuvieran aire y otros no.

          Dando el mismo relleno a todas y tirando de la lista hacia fuera con
          `-mx-7`, los bordes cuadran con el contenedor sin una sola excepción,
          y deja de depender de cuántas columnas haya.
        */}
        {/*
          LA LISTA SE PARTE EN TRAMOS, igual que en Mancomunidad, y cada tramo
          es su propia rejilla. Los filetes de estas celdas se deciden por
          posición en la fila, así que un anuncio como celda más correría las
          cuentas y descuadraría la lista de ahí para abajo. Cerrando la rejilla
          y abriendo otra, el contador vuelve a empezar.
        */}
        {tramos.map((tramo, iTramo) => (
        <React.Fragment key={iTramo}>
        <ul className="grid grid-cols-1 sm:-mx-4 sm:grid-cols-2 lg:grid-cols-3">
          {tramo.piezas.map((p) => {
            const entradilla = sinFirmaDuplicada(p.subtitle, p.author);
            return (
              <li
                key={p.id}
                /*
                  Los filetes se deciden por posición en la fila, no por
                  índice. Las reglas `lg:` cubren las tres posiciones (3n+1,
                  3n+2, 3n) y Tailwind las emite después de las `sm:`, así que
                  en tres columnas mandan ellas sin ambigüedad.
                */
                className="border-amber-900/15 px-0 py-7 [&:not(:first-child)]:border-t sm:px-4 sm:[&:nth-child(-n+2)]:border-t-0 sm:[&:nth-child(2n)]:border-l lg:[&:nth-child(-n+3)]:border-t-0 lg:[&:nth-child(3n)]:border-l lg:[&:nth-child(3n+1)]:border-l-0 lg:[&:nth-child(3n+2)]:border-l dark:border-amber-100/10"
              >
                <a href={enlace(p)} className="group block">
                  <Credito pieza={p} />
                  <h3 className="font-serif-title text-xl font-bold italic leading-snug transition-colors group-hover:text-amber-800 dark:group-hover:text-amber-500">
                    {p.title}
                  </h3>
                  {entradilla && (
                    <p className="mt-2.5 font-news-body text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 line-clamp-4">
                      {entradilla}
                    </p>
                  )}
                </a>
              </li>
            );
          })}
        </ul>

        {tramo.anuncio !== null && (
          <div className="py-7">
            <AdCentralUnidad indice={tramo.anuncio} />
          </div>
        )}
        </React.Fragment>
        ))}

        <MostrarMas
          restantes={restantes}
          conCifra
          onMas={mas}
          className="border-amber-900/40 text-amber-900 hover:bg-amber-900 hover:text-[#f4ecdd] dark:border-amber-500/40 dark:text-amber-500 dark:hover:bg-amber-500 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
