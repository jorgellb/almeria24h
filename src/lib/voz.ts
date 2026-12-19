import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * Locución en voz alta.
 *
 * Vive aquí y no dentro de un componente porque ahora la usan dos: la barra de
 * la noticia, que lee el artículo, y el Modo Servicio, que lee lo que el
 * asistente escribe —un resumen fácil, una traducción, una respuesta—. Duplicar
 * esta lógica habría significado dos voces distintas y dos comportamientos
 * distintos en la misma página.
 */

export type EstadoVoz = 'parado' | 'leyendo' | 'pausado';

export interface TrozoVoz {
  texto: string;
  /** Elemento que se resalta mientras suena, si lo hay. */
  elemento?: HTMLElement | null;
  /** Silencio después, en milisegundos. Marca el final de un párrafo. */
  pausa?: number;
}

/**
 * La mejor voz disponible para un idioma.
 *
 * La lista depende del sistema, y va desde las voces de los años dos mil
 * —metálicas, con entonación plana— hasta las neuronales de ahora, que
 * respiran y acentúan. Sin elegir, el navegador coge la primera, que suele ser
 * la peor. Se puntúa lo que delata a las buenas.
 */
export function elegirVoz(
  voces: SpeechSynthesisVoice[],
  prefijo = 'es'
): SpeechSynthesisVoice | null {
  const candidatas = voces.filter((v) => v.lang?.toLowerCase().startsWith(prefijo));
  if (candidatas.length === 0) return null;

  /** Variante preferida: castellano de España, inglés británico, etc. */
  const preferida: Record<string, string> = {
    es: 'es-es',
    en: 'en-gb',
    de: 'de-de',
    fr: 'fr-fr',
    nl: 'nl-nl',
  };

  const puntuar = (v: SpeechSynthesisVoice) => {
    let puntos = 0;
    // Nombres con los que se anuncian las voces neuronales.
    if (/natural|neural|premium|enhanced|online/i.test(v.name)) puntos += 100;
    // Las que no se sintetizan en el aparato suelen ser las de servidor.
    if (!v.localService) puntos += 50;
    if (/google/i.test(v.name)) puntos += 40;
    if (v.lang.toLowerCase() === preferida[prefijo]) puntos += 25;
    // «Desktop» marca a las viejas voces SAPI de Windows.
    if (/desktop/i.test(v.name)) puntos -= 40;
    /* «Compact» marca en iOS y macOS a la versión reducida de una voz: la que
       viene instalada de fábrica y suena peor que la descargable del mismo
       nombre. Sin esto, en un iPhone salía elegida «Mónica (compact)» teniendo
       al lado la buena. */
    if (/compact/i.test(v.name)) puntos -= 35;
    return puntos;
  };

  return [...candidatas].sort((a, b) => puntuar(b) - puntuar(a))[0];
}

/**
 * Parte un texto en frases, juntando las demasiado cortas.
 *
 * Se trocea por dos motivos. Uno técnico: los navegadores cortan la locución a
 * mitad cuando se les manda un texto largo de una vez. Y otro de oído: entre
 * dos frases hay una pausa natural. Leído de un tirón suena a máquina
 * justamente por no respirar nunca.
 */
export function frasear(parrafo: string): string[] {
  const crudas = parrafo.match(/[^.!?…]+[.!?…]*/g) ?? [parrafo];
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
    if (nodo.closest('[aria-hidden="true"], [data-ad-formato], figure')) continue;

    const texto = nodo.textContent?.replace(/\s+/g, ' ').trim();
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

export function useLocutor() {
  const [estado, setEstado] = useState<EstadoVoz>('parado');
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>([]);
  /*
    Si el navegador sabe leer en voz alta. En el servidor se da por bueno (como se
    pintaba antes) y en el navegador se mira de verdad, sin un efecto que lo
    cambie después de pintar.
  */
  const soportado = useSyncExternalStore(sinCambios, hayVozEnElNavegador, () => true);

  const trozos = useRef<TrozoVoz[]>([]);
  const indice = useRef(0);
  const resaltado = useRef<HTMLElement | null>(null);
  const vozActual = useRef<SpeechSynthesisVoice | null>(null);
  // Distingue el parón que pide el lector del que provoca el propio navegador.
  const detenido = useRef(false);

  useEffect(() => {
    if (!hayVozEnElNavegador()) return;
    // Las voces llegan tarde: en Chrome la primera llamada devuelve una lista
    // vacía y el navegador avisa después con este evento.
    const cargar = () => setVoces(window.speechSynthesis.getVoices());
    cargar();
    window.speechSynthesis.addEventListener('voiceschanged', cargar);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', cargar);
  }, []);

  const limpiarResaltado = useCallback(() => {
    resaltado.current?.classList.remove('leyendo-ahora');
    resaltado.current = null;
  }, []);

  const parar = useCallback(() => {
    detenido.current = true;
    window.speechSynthesis?.cancel();
    limpiarResaltado();
    setEstado('parado');
    setProgreso({ actual: 0, total: 0 });
  }, [limpiarResaltado]);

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
    /*
      LEVANTAR LA BANDERA ANTES DE CANCELAR. No es un detalle: es lo que
      diferencia callar de encadenar la noticia entera.

      Las frases van en cadena —cada una arranca la siguiente en su `onend`—, y
      Chrome DISPARA ESE MISMO `onend` al cancelar. Así que un `cancel` a secas
      no calla nada: corta la frase en curso, el navegador anuncia que terminó,
      y `decirSiguiente` la toma por acabada y arranca la de después. Al salir
      de una noticia se oía parar el titular y empezar el cuerpo, encima ya de
      la página siguiente, y seguir hasta el final.

      `decirSiguiente` sí mira `detenido`, así que poniéndola antes la cadena
      se para de verdad. `hablar` la baja al empezar una lectura nueva.
    */
    const callar = () => {
      detenido.current = true;
      window.speechSynthesis?.cancel();
    };

    window.addEventListener('pagehide', callar);
    document.addEventListener('astro:before-preparation', callar);
    document.addEventListener('astro:before-swap', callar);

    return () => {
      window.removeEventListener('pagehide', callar);
      document.removeEventListener('astro:before-preparation', callar);
      document.removeEventListener('astro:before-swap', callar);
      callar();
    };
  }, []);

  // Con nombre propio: se vuelve a llamar a sí misma al acabar cada trozo.
  const decirSiguiente = useCallback(function decir() {
    if (detenido.current) return;

    const trozo = trozos.current[indice.current];
    if (!trozo) {
      limpiarResaltado();
      setEstado('parado');
      setProgreso({ actual: 0, total: 0 });
      return;
    }

    // Se marca lo que suena para poder seguir la lectura con la vista.
    if (trozo.elemento && trozo.elemento !== resaltado.current) {
      limpiarResaltado();
      trozo.elemento.classList.add('leyendo-ahora');
      resaltado.current = trozo.elemento;
    }
    setProgreso({ actual: indice.current + 1, total: trozos.current.length });

    const locucion = new SpeechSynthesisUtterance(trozo.texto);
    const voz = vozActual.current;
    locucion.lang = voz?.lang ?? 'es-ES';
    if (voz) locucion.voice = voz;
    /*
      Un pelo por debajo del ritmo por defecto y con el tono sin tocar. Subir
      el tono es lo que da ese aire de dibujo animado que delata a las voces
      sintéticas; leer un poco más despacio es lo que hace un locutor.
    */
    locucion.rate = 0.97;
    locucion.pitch = 1;

    const seguir = () => {
      indice.current += 1;
      if (trozo.pausa) setTimeout(decir, trozo.pausa);
      else decir();
    };

    locucion.addEventListener('end', seguir);
    locucion.addEventListener('error', seguir);

    window.speechSynthesis.speak(locucion);
  }, [limpiarResaltado]);

  const hablar = useCallback(
    (lista: TrozoVoz[], idioma = 'es') => {
      if (lista.length === 0 || !window.speechSynthesis) return;

      window.speechSynthesis.cancel();
      vozActual.current = elegirVoz(window.speechSynthesis.getVoices(), idioma);
      trozos.current = lista;
      indice.current = 0;
      detenido.current = false;
      setEstado('leyendo');
      decirSiguiente();

      /*
        Hay aparatos sin ninguna voz instalada. Ahí `speak` no falla ni avisa:
        simplemente no suena nada, y el botón se quedaría en «Pausar» para
        siempre. Si al segundo no ha empezado a hablar, se vuelve al estado
        inicial en vez de dejar al lector esperando algo que no va a llegar.
      */
      setTimeout(() => {
        const sintesis = window.speechSynthesis;
        if (!detenido.current && !sintesis.speaking && !sintesis.pending) parar();
      }, 1200);
    },
    [decirSiguiente, parar]
  );

  /*
    Chrome deja de hablar solo pasados unos segundos si nadie le toca. Este
    pellizco periódico lo mantiene despierto; se salta cuando ha sido el lector
    quien ha pausado, para no reanudar por su cuenta.
  */
  useEffect(() => {
    if (estado !== 'leyendo') return;
    const reloj = setInterval(() => {
      if (!window.speechSynthesis.paused) window.speechSynthesis.resume();
    }, 5000);
    return () => clearInterval(reloj);
  }, [estado]);

  const alternarPausa = useCallback(() => {
    setEstado((previo) => {
      if (previo === 'leyendo') {
        window.speechSynthesis.pause();
        return 'pausado';
      }
      if (previo === 'pausado') {
        window.speechSynthesis.resume();
        return 'leyendo';
      }
      return previo;
    });
  }, []);

  return { estado, progreso, voces, soportado, hablar, alternarPausa, parar };
}
