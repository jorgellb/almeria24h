import { useEffect, useState, useSyncExternalStore } from 'react';
import { crearLocutor, type Locutor, type SituacionVoz, type TrozoVoz } from './locutor.ts';
import { alSonarOtro, empiezaASonar } from './unSoloSonido.ts';

/**
 * Locución en voz alta.
 *
 * Vive aquí y no dentro de un componente porque ahora la usan dos: la barra de
 * la noticia, que lee el artículo, y el Modo Servicio, que lee lo que el
 * asistente escribe —un resumen fácil, una traducción, una respuesta—. Duplicar
 * esta lógica habría significado dos voces distintas y dos comportamientos
 * distintos en la misma página.
 *
 * Qué se lee está aquí; cómo suena, y lo que hay que aguantarle a cada navegador,
 * en locutor.ts.
 */

/**
 * Parte un texto en frases, juntando las demasiado cortas.
 *
 * Se trocea por dos motivos. Uno técnico: los navegadores cortan la locución a
 * mitad cuando se les manda un texto largo de una vez. Y otro de oído: entre
 * dos frases hay una pausa natural. Leído de un tirón suena a máquina
 * justamente por no respirar nunca.
 */
export function frasear(parrafo: string): string[] {
  /*
    La frase acaba en un signo SEGUIDO DE ESPACIO, o con unas comillas o un
    paréntesis que cierren. Partiendo en cualquier punto, «4.500 euros» se leía
    «cuatro. Quinientos euros», y lo mismo las horas (19.30) y las direcciones.
  */
  const crudas = parrafo.match(/.+?[.!?…]+[»”"')\]]*(?=\s|$)|.+$/gs) ?? [parrafo];
  const frases: string[] = [];

  for (const cruda of crudas) {
    const frase = cruda.trim();
    if (!frase) continue;

    const anterior = frases[frases.length - 1];
    /*
      Una frase de tres palabras suelta deja un silencio raro, y abreviaturas
      como «Sr.» o «etc.» parten donde no toca. Juntándolas con la anterior
      mientras quepan, la locución fluye.
    */
    if (
      anterior &&
      (frase.length < 35 || anterior.length < 35) &&
      anterior.length + frase.length < 240
    ) {
      frases[frases.length - 1] = `${anterior} ${frase}`;
    } else {
      frases.push(frase);
    }
  }

  return frases.length > 0 ? frases : [parrafo];
}

/** Elementos que se leen de un artículo. El resto —pies, anuncios— se salta. */
const LEIBLES = 'p, h2, h3, h4, li, blockquote';
/** Lo que no se lee nunca, tampoco dentro de un párrafo o una lista. */
const MUDOS = '[aria-hidden="true"], [data-ad-formato], figure, script, style';

/**
 * Lo que dice un elemento por sí mismo, sin lo que ya se lee aparte.
 *
 * Una cita lleva sus párrafos dentro, y una lista puede llevar otra: leyendo el
 * texto entero de cada uno, la cita sonaba dos veces y las sublistas otra más.
 */
function textoPropio(nodo: Node): string {
  let texto = '';
  for (const hijo of Array.from(nodo.childNodes)) {
    if (hijo.nodeType === 3) texto += hijo.nodeValue ?? '';
    else if (hijo.nodeType === 1) {
      const elemento = hijo as HTMLElement;
      // El espacio evita que dos bloques seguidos se peguen en una sola palabra.
      if (elemento.matches(`${LEIBLES}, ${MUDOS}, br`)) texto += ' ';
      else texto += textoPropio(elemento);
    }
  }
  return texto;
}

/**
 * Saca el texto del artículo del HTML ya pintado.
 *
 * No se pasa por props a propósito: así vale igual para una noticia ingerida
 * —párrafos sueltos— y para una entrada escrita en el panel —HTML con
 * títulos, listas y citas—, sin duplicar el contenido en el JavaScript que
 * descarga el lector.
 */
export function recogerArticulo(objetivo: string, titulo: string): TrozoVoz[] {
  const raiz = typeof document !== 'undefined' ? document.getElementById(objetivo) : null;
  if (!raiz) return [];

  const trozos: TrozoVoz[] = [];
  const añadir = (texto: string, elemento: HTMLElement | null, ultimaDelBloque: boolean) => {
    trozos.push({ texto, elemento, pausa: ultimaDelBloque ? 320 : 0 });
  };

  // El titular primero, con una pausa larga antes del cuerpo.
  if (titulo.trim()) añadir(titulo.trim(), null, true);

  for (const nodo of Array.from(raiz.querySelectorAll<HTMLElement>(LEIBLES))) {
    /*
      Fuera la publicidad y todo lo marcado como decorativo: los anuncios
      llevan la palabra «Publicidad» encima, y leerla en mitad de la noticia
      es lo primero que haría abandonar a quien escucha.
    */
    if (nodo.closest(MUDOS)) continue;

    const texto = textoPropio(nodo).replace(/\s+/g, ' ').trim();
    if (!texto) continue;

    const frases = frasear(texto);
    frases.forEach((frase, i) => añadir(frase, nodo, i === frases.length - 1));
  }

  return trozos;
}

/** Convierte un texto corrido en trozos listos para locutar. */
export function trocearTexto(texto: string): TrozoVoz[] {
  const parrafos = texto
    .split(/\n{2,}|\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const trozos: TrozoVoz[] = [];
  for (const parrafo of parrafos) {
    const frases = frasear(parrafo);
    frases.forEach((frase, i) =>
      trozos.push({ texto: frase, pausa: i === frases.length - 1 ? 320 : 0 })
    );
  }
  return trozos;
}

/** Si este navegador tiene síntesis de voz. No cambia mientras la página está abierta. */
const hayVozEnElNavegador = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
const sinCambios = () => () => {};

const EN_SILENCIO: SituacionVoz = { estado: 'parado', actual: 0, total: 0, fallo: false };

export function useLocutor() {
  const [situacion, setSituacion] = useState<SituacionVoz>(EN_SILENCIO);
  /*
    Si el navegador sabe leer en voz alta. En el servidor se da por bueno (como se
    pintaba antes) y en el navegador se mira de verdad, sin un efecto que lo
    cambie después de pintar.
  */
  const soportado = useSyncExternalStore(sinCambios, hayVozEnElNavegador, () => true);

  const [locutor] = useState(() => {
    let resaltado: HTMLElement | null = null;
    let leyendo = false;
    const nuevo: Locutor = crearLocutor({
      sintesis: () => window.speechSynthesis,
      locucion: (texto) => new SpeechSynthesisUtterance(texto),
      oculta: () => document.hidden,
      alCambiar: (situacion) => {
        // Al empezar y al reanudar, lo que estuviera sonando —la radio, un audio— se calla.
        const empieza = situacion.estado === 'leyendo' && !leyendo;
        leyendo = situacion.estado === 'leyendo';
        if (empieza) empiezaASonar(nuevo);
        setSituacion(situacion);
      },
      // Se marca lo que suena para poder seguir la lectura con la vista.
      alSonar: (trozo) => {
        const elemento = trozo ? (trozo.elemento ?? resaltado) : null;
        if (elemento === resaltado) return;
        resaltado?.classList.remove('leyendo-ahora');
        elemento?.classList.add('leyendo-ahora');
        resaltado = elemento;
      },
    });
    return nuevo;
  });

  // Y al revés: si el lector pone la radio, la lectura se queda en pausa donde iba.
  useEffect(() => alSonarOtro(locutor, locutor.pausar), [locutor]);

  useEffect(() => {
    // Las voces llegan tarde: la primera vez la lista sale vacía. Pedirla ya hace que
    // esté cuando el lector pulse.
    if (hayVozEnElNavegador()) window.speechSynthesis.getVoices();
  }, []);

  /*
    Al salir de la noticia la locución seguiría sonando sobre la siguiente, y
    sin mandos: el botón se va con la página, así que quien escucha se queda
    sin manera de pararlo salvo cerrando la pestaña. Audio que sobrevive a sus
    controles es un fallo, no una comodidad. La barra de la radio persiste a
    propósito, pero persiste CON su botón.

    Cuatro redes, porque cada una cubre un caso que las otras no:

      · La limpieza del efecto, al desmontarse el componente. Es la que actúa
        hoy en escritorio y funciona: comprobado en producción saliendo a otra
        noticia, a una sección y con el botón atrás, cancela en las tres.

      · `pagehide`, para cuando el documento se descarga de verdad —cerrar la
        pestaña, ir a otro sitio—, donde no hay desmontaje que valga.

      · `astro:before-preparation`, que es el evento propio del enrutador de
        Astro y salta AL EMPEZAR la navegación, antes de ir a buscar la página
        nueva. Es el momento correcto, y no `astro:before-swap`: ése no salta
        hasta que la página siguiente está descargada y lista para entrar, y
        en ese hueco —cientos de milisegundos de red— la página vieja sigue
        viva y sigue locutando.

        Se midió en producción, que es donde hay latencia: cancelando en
        `before-swap` seguían colándose una o dos frases después de pulsar el
        enlace. En local no se veía, porque ahí la navegación es instantánea y
        el hueco no existe. `before-swap` se conserva de segunda red, por si
        alguna navegación llegara sin preparación.

    Cancelar de más no rompe nada: si no había nada sonando, `cancel` no hace
    nada. Y ningún componente que use esto sobrevive a la navegación —el Modo
    Servicio se monta por noticia y tampoco persiste—, así que no hay locución
    legítima que se pueda cortar por error.
  */
  useEffect(() => {
    // Al volver de otra aplicación o de la pantalla bloqueada, el iPhone la ha dejado callada.
    const alVolver = () => document.hidden || locutor.alVolver();
    window.addEventListener('pagehide', locutor.parar);
    document.addEventListener('astro:before-preparation', locutor.parar);
    document.addEventListener('astro:before-swap', locutor.parar);
    document.addEventListener('visibilitychange', alVolver);

    return () => {
      window.removeEventListener('pagehide', locutor.parar);
      document.removeEventListener('astro:before-preparation', locutor.parar);
      document.removeEventListener('astro:before-swap', locutor.parar);
      document.removeEventListener('visibilitychange', alVolver);
      locutor.parar();
    };
  }, [locutor]);

  return {
    estado: situacion.estado,
    progreso: { actual: situacion.actual, total: situacion.total },
    /** El aparato no ha podido leer. */
    fallo: situacion.fallo,
    soportado,
    hablar: locutor.hablar,
    alternarPausa: locutor.alternarPausa,
    parar: locutor.parar,
  };
}
