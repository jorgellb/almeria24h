import React, { useMemo } from 'react';
import {
  AD_CENTRAL_ANCHO,
  isFilled,
  marquesinaSegundos,
  visiblesDe,
  type AdSlot,
} from '../data/ads';
import { useAdSlots } from '../lib/adsClient';
import { calcularPosiciones, REGLAS_CASCADA, unidadDelHueco } from '../lib/adPlacement';
import { AdCreative } from './AdCreative';

/**
 * Carril central: publicidad intercalada en el cuerpo del diario.
 *
 * CADA HUECO ES UN BLOQUE INDEPENDIENTE. `centro-1`, `centro-2`… son unidades
 * separadas y se colocan por separado, en su orden.
 *
 * Antes no era así: todos los huecos con formato pequeño se fundían en UNA
 * marquesina, de modo que dos anunciantes distintos acababan desfilando en la
 * misma tira. Eso rompía lo que el panel promete —un hueco, un anunciante— y
 * ocupaba un solo sitio del artículo con lo que se había contratado como dos.
 *
 * El formato dice cómo se pinta el bloque, no con quién se junta:
 *   - `ancho`   → un banner que cruza el carril.
 *   - `pequeno` → una tira con LAS IMÁGENES DE ESE HUECO en fila, moviéndose.
 *
 * Un hueco pequeño con seis fotos es un carrusel de seis; dos huecos pequeños
 * son dos carruseles, cada uno con lo suyo y en su sitio del texto.
 */

export type UnidadCentral =
  | { tipo: 'ancho'; slot: AdSlot }
  | { tipo: 'marquesina'; slot: AdSlot };

export function useUnidadesCentrales(): UnidadCentral[] {
  const { slots } = useAdSlots();

  /*
    Se respeta el orden de los huecos —centro-1, centro-2…— porque es el que se
    ve en el panel y el que espera quien vendió la campaña. Antes los anchos se
    adelantaban y los pequeños caían todos al final.
  */
  return slots
    .filter((s) => s.id.startsWith('centro') && isFilled(s))
    .map((slot) => ({
      tipo: slot.formato === 'pequeno' ? ('marquesina' as const) : ('ancho' as const),
      slot,
    }));
}

/**
 * Dónde caen los anuncios dentro de la lista de una sección.
 *
 * Existe porque NUEVE secciones se quedaron sin publicidad central. El
 * intercalado vivía dentro de `NewsPortal`, y al darle maqueta propia a
 * Noticias, Sucesos, Cultura, Turismo, Mancomunidad, Opinión, Serie,
 * Actividades y Entrevistas, ninguna volvió a pasar por ahí. Sólo Agricultura
 * se montó el reparto por su cuenta; el resto llevaba el carril central a cero
 * a cualquier anchura, con las campañas contratadas y sin salir.
 *
 * Se reparte con las reglas de cascada —una fila de titular mide un tercio que
 * un bloque de portada— y con tope en las campañas cargadas: si no hay
 * ninguna, no se coloca nada y la lista baja limpia.
 *
 * Devuelve las posiciones tal cual para que quien pinta use `includes` al
 * decidir y `indexOf` al numerar la unidad, que es como ya lo hacía
 * Agricultura.
 */
export function useAnunciosDeSeccion(totalCeldas: number): number[] {
  const unidades = useUnidadesCentrales();

  return useMemo(
    () =>
      calcularPosiciones(totalCeldas, {
        ...REGLAS_CASCADA,
        maximo: unidades.length,
      }),
    [totalCeldas, unidades.length]
  );
}

/*
  EL GIRO DE LA VISITA. Un número al azar, el mismo para todos los anuncios de
  la página: cada anuncio es una isla de React aparte, pero todas comparten
  este módulo en el navegador, así que siguen la misma rueda y no repiten
  campaña hasta haberlas dado todas. Se saca la primera vez que hace falta, y
  eso solo pasa en el navegador: en el servidor no hay campañas cargadas y el
  anuncio sale vacío, así que tampoco hay nada que no cuadre al hidratar.
*/
let giro: number | null = null;
function giroDeLaVisita(): number {
  giro ??= Math.floor(Math.random() * 1_000_000);
  return giro;
}

/**
 * Pinta la unidad que ocupa una posición.
 *
 * Si se piden más posiciones que unidades disponibles, se reutilizan en
 * ciclo: con dos campañas y tres huecos, la primera vuelve a salir abajo.
 * Es lo que hace cualquier gestor publicitario cuando falta inventario, y
 * evita dejar huecos vacíos a mitad de página.
 *
 * `girar`: solo en el texto de las noticias, las columnas y las entrevistas
 * (unidadDelHueco, en lib/adPlacement.ts, explica por qué). La portada y las
 * secciones conservan el orden del panel.
 */
export const AdCentralUnidad: React.FC<{ indice: number; girar?: boolean }> = ({ indice, girar = false }) => {
  const unidades = useUnidadesCentrales();
  if (unidades.length === 0) return null;

  const unidad = unidades[unidadDelHueco(indice, unidades.length, girar ? giroDeLaVisita() : 0)];

  return (
    /* Sin aria-hidden: dentro van los enlaces del anunciante, que se alcanzan con
       el tabulador, y un enlace con foco dentro de algo oculto al lector de
       pantalla se queda mudo. Cada pieza ya dice «Publicidad: …» en su etiqueta. */
    <div className="my-8">
      {unidad.tipo === 'ancho' ? (
        <BannerAncho slot={unidad.slot} />
      ) : (
        <Marquesina slot={unidad.slot} />
      )}
    </div>
  );
};

const Etiqueta = () => (
  <p data-rotulo-anuncio className="mb-2 text-[10px] uppercase tracking-widest text-zinc-600 dark:text-zinc-400 text-center">
    Publicidad
  </p>
);

export const BannerAncho: React.FC<{ slot: AdSlot }> = ({ slot }) => (
  <div data-ad-slot={slot.id} data-anunciante={slot.advertiser} data-ad-formato="ancho">
    <Etiqueta />
    {/*
      Ocupa todo el ancho del carril, sin tope.

      Antes se limitaba a los 970px de la creatividad estándar del IAB, y con
      el carril ya en 1036 quedaban dos franjas muertas a los lados: el banner
      no llegaba a los bordes y parecía descolocado respecto a las bandas de
      sección, que sí llegan.

      La proporción se mantiene, así que el hueco crece y encoge sin deformar
      nada. Es 970×330 y no 970×250 como antes: las creatividades que se cargan
      de verdad rondan la proporción 3, y con el hueco a 3,88 se les recortaba
      una cuarta parte del alto. Ahora encajan sin recorte.

      En el móvil (menos de 768 px), si alguna pieza del hueco trae su imagen de
      móvil (300×250), la caja entera pasa a 6:5 (global.css): las piezas que no
      la tienen salen con bandas, pero la caja no cambia de alto al rotar. Con
      código de red se ve el código y no las piezas: la caja sigue siendo la ancha.
    */}
    <div
      className={`banner-ancho w-full overflow-hidden rounded-lg${
        !slot.html && slot.media.some((pieza) => pieza.urlMovil) ? ' banner-ancho--con-movil' : ''
      }`}
      style={{ ['--banner-proporcion' as string]: `${AD_CENTRAL_ANCHO.width} / ${AD_CENTRAL_ANCHO.height}` }}
    >
      <AdCreative slot={slot} />
    </div>
  </div>
);

/**
 * Tira con las imágenes de UN hueco, desfilando.
 *
 * Las piezas son las de este hueco y de ningún otro: es lo que se contrata al
 * comprar un bloque pequeño —varias creatividades en fila, moviéndose— y lo
 * que el panel deja configurar subiendo varias imágenes al mismo hueco.
 *
 * Cada pieza se pinta con `AdCreative` pasándole el hueco con una sola imagen.
 * Así hereda el enlace, el vídeo, el texto alternativo y el resto sin duplicar
 * nada, y de paso no rota: aquí el movimiento lo pone la tira.
 */
export const Marquesina: React.FC<{ slot: AdSlot }> = ({ slot }) => {
  const piezas = slot.media;
  /*
    Cuántas se ven a la vez en escritorio, tableta y móvil, elegidas en el gestor.
    El CSS escoge la del aparato y hace cada imagen del ancho justo para llenar
    la columna. Si caben todas, en ese aparato la tira se queda quieta y centrada.
  */
  const visibles = visiblesDe(slot.visibles);
  const quieta = (n: number) => (piezas.length <= n ? true : undefined);
  const duracion = marquesinaSegundos(
    slot.marquesinaS ?? (slot.rotationMs ? Math.round(slot.rotationMs / 1000) : undefined)
  );

  return (
    /*
      El marcador del hueco va AQUÍ y una sola vez, no en cada imagen. Las vistas
      no salen de él: cada `AdCreative` de la tira apunta la suya en el contador
      (src/lib/contadorAnuncios.ts), que cuenta cada imagen una vez por página
      aunque salga en las dos copias de la tira, y cada empresa una vez por hueco.
    */
    <div data-ad-slot={slot.id} data-anunciante={slot.advertiser} data-ad-formato="pequeno">
      <Etiqueta />

      {/*
        La lista se duplica para que el bucle no dé un salto al reiniciarse:
        cuando la primera copia sale por la izquierda, la segunda ocupa
        exactamente su sitio. Por eso la animación llega sólo al -50%.
      */}
      <div
        className="marquesina"
        style={{
          ['--v-escritorio' as string]: String(visibles.escritorio),
          ['--v-tableta' as string]: String(visibles.tableta),
          ['--v-movil' as string]: String(visibles.movil),
        }}
        data-quieta-escritorio={quieta(visibles.escritorio)}
        data-quieta-tableta={quieta(visibles.tableta)}
        data-quieta-movil={quieta(visibles.movil)}
      >
        <div
          className="marquesina__pista"
          style={{ ['--marquesina-duracion' as string]: `${duracion}s` }}
        >
          {[0, 1].map((copia) => (
            /* La copia es solo para el bucle: ni el lector de pantalla ni el tabulador
               la recorren (sin `inert`, sus enlaces recibían el foco estando ocultos). */
            <div className="marquesina__grupo" key={copia} aria-hidden={copia === 1} inert={copia === 1}>
              {piezas.map((pieza, i) => (
                // oxlint-disable-next-line react/no-array-index-key -- las piezas del gestor de antes no traen id y la tira no se reordena
                <div key={`${copia}-${i}-${pieza.url}`} className="marquesina__pieza shrink-0 overflow-hidden rounded-lg">
                  <AdCreative slot={{ ...slot, media: [pieza] }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
