/**
 * El motor de la lectura en voz alta: encadena las frases y aguanta lo que hace
 * mal la síntesis de voz de cada navegador. Sin React, para poder probarlo
 * (scripts/probar-locutor.mjs); el gancho está en voz.ts.
 *
 * Casi todo lo raro de aquí es por el iPhone y el iPad (23-dic), donde todos los
 * navegadores son Safari por dentro:
 *   · A veces no avisa de que una frase ha terminado, y la lectura se quedaba
 *     muda para siempre. Se vigila cada segundo.
 *   · Cancelar y hablar acto seguido atasca la cola. Solo se cancela si hay algo
 *     sonando, y entonces se espera un poco.
 *   · Lo primero que suena tiene que pedirse dentro del toque del lector.
 *   · Pausar y reanudar no es de fiar, y menos tras bloquear la pantalla. Se
 *     calla y, al seguir, se repite la frase por donde iba.
 */

export type EstadoVoz = 'parado' | 'leyendo' | 'pausado';

export interface TrozoVoz {
  texto: string;
  /** Elemento que se resalta mientras suena, si lo hay. */
  elemento?: HTMLElement | null;
  /** Silencio después, en milisegundos. Marca el final de un párrafo. */
  pausa?: number;
}

export interface SituacionVoz {
  estado: EstadoVoz;
  /** Frase que suena, empezando por 1, y cuántas hay. */
  actual: number;
  total: number;
  /** El aparato no ha podido leer: hay que decirlo, no quedarse esperando. */
  fallo: boolean;
}

interface Entorno {
  sintesis(): SpeechSynthesis | undefined;
  locucion(texto: string): SpeechSynthesisUtterance;
  /** La página no está a la vista: otra pestaña, otra aplicación, pantalla bloqueada. */
  oculta(): boolean;
  alCambiar(situacion: SituacionVoz): void;
  /** Qué trozo suena, para resaltarlo. */
  alSonar?(trozo: TrozoVoz | null): void;
}

export interface Locutor {
  hablar(lista: TrozoVoz[], idioma?: string): void;
  alternarPausa(): void;
  /** Se calla donde iba, para seguir luego. Si no estaba leyendo, no hace nada. */
  pausar(): void;
  parar(): void;
  alVolver(): void;
}

/** Variante preferida: castellano de España, inglés británico, etc. */
const VARIANTE: Record<string, string> = { es: 'es-ES', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', nl: 'nl-NL' };

/** Lo que se deja pasar entre cancelar una frase y pedir otra. */
const TRAS_CANCELAR_MS = 150;

/*
  Las voces «Eloquence» de Apple, de sintetizador antiguo, y las de broma. Desde iOS 18
  hay iPhone que solo enseñan estas para el castellano, y van las primeras por orden
  alfabético: salía elegida Eddy.
*/
const DE_ROBOT =
  /eloquence|^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i;

const lenguaDe = (v: SpeechSynthesisVoice) => (v.lang ?? '').replace('_', '-').toLowerCase();

/**
 * La mejor voz disponible para un idioma, o ninguna si las que hay son peores que
 * la que pondría el sistema por su cuenta.
 *
 * La lista depende del sistema, y va desde las voces de los años dos mil
 * —metálicas, con entonación plana— hasta las neuronales de ahora, que
 * respiran y acentúan. Sin elegir, el navegador coge la primera, que suele ser
 * la peor. Se puntúa lo que delata a las buenas.
 */
export function elegirVoz(voces: SpeechSynthesisVoice[], prefijo = 'es'): SpeechSynthesisVoice | null {
  const puntuar = (v: SpeechSynthesisVoice) => {
    // Apple no pone la calidad en el nombre («Mónica»), sino en la dirección
    // («com.apple.voice.compact.es-ES.Monica»).
    const señas = `${v.name} ${v.voiceURI ?? ''}`;
    let puntos = 0;
    // Nombres con los que se anuncian las voces neuronales.
    if (/natural|neural|premium|enhanced|online/i.test(señas)) puntos += 100;
    // Las que no se sintetizan en el aparato suelen ser las de servidor.
    if (!v.localService) puntos += 50;
    if (/google/i.test(v.name)) puntos += 40;
    if (lenguaDe(v) === VARIANTE[prefijo]?.toLowerCase()) puntos += 25;
    // «Desktop» marca a las viejas voces SAPI de Windows.
    if (/desktop/i.test(v.name)) puntos -= 40;
    // «Compact» es la versión reducida de una voz de Apple, la que viene de fábrica.
    if (/compact/i.test(señas)) puntos -= 35;
    return puntos;
  };

  return (
    voces
      .filter((v) => lenguaDe(v).startsWith(prefijo) && !DE_ROBOT.test(v.voiceURI ?? '') && !DE_ROBOT.test(v.name))
      .sort((a, b) => puntuar(b) - puntuar(a))[0] ?? null
  );
}

/** El que está leyendo ahora. La síntesis es una sola para toda la página, y botones hay dos. */
let enElAire: Locutor | null = null;

export function crearLocutor({ sintesis, locucion, oculta, alCambiar, alSonar }: Entorno): Locutor {
  let trozos: TrozoVoz[] = [];
  let indice = 0;
  let idioma = 'es';
  let voz: SpeechSynthesisVoice | null = null;
  let estado: EstadoVoz = 'parado';
  let erroresSeguidos = 0;
  let vigilante: ReturnType<typeof setInterval> | undefined;
  /*
    La frase en curso y su turno. Los avisos de lo cancelado llegan tarde —Chrome y Safari
    anuncian «terminada» al cancelar—, y sin comprobar de quién son, un aviso viejo hacía
    avanzar la lectura nueva: se saltaba frases o sonaban dos a la vez. Guardar la frase
    sirve además para que el navegador no la tire antes de avisar de su final.
  */
  let turno = 0;
  let enCurso: SpeechSynthesisUtterance | null = null;

  const contar = (fallo = false) => {
    const parado = estado === 'parado';
    alCambiar({ estado, actual: parado ? 0 : indice + 1, total: parado ? 0 : trozos.length, fallo });
  };

  /** Deja de sonar. Dice si había algo que cortar. */
  const callar = (): boolean => {
    turno += 1;
    clearInterval(vigilante);
    enCurso = null;
    const s = sintesis();
    if (!s || (!s.speaking && !s.pending)) return false;
    s.cancel();
    return true;
  };

  const terminar = (fallo = false) => {
    callar();
    estado = 'parado';
    if (enElAire === locutor) enElAire = null;
    alSonar?.(null);
    contar(fallo);
  };

  /** Pide la frase: ya, si no había nada sonando (Safari lo exige dentro del toque), o tras un respiro. */
  const arrancar = (cortado: boolean) => {
    if (!cortado) return decir();
    const mio = turno;
    setTimeout(() => mio === turno && decir(), TRAS_CANCELAR_MS);
  };

  const siguiente = () => {
    const pausa = trozos[indice]?.pausa ?? 0;
    const cortado = callar();
    indice += 1;
    const mio = turno;
    if (pausa || cortado) setTimeout(() => mio === turno && decir(), Math.max(pausa, cortado ? TRAS_CANCELAR_MS : 0));
    else decir();
  };

  function decir() {
    const s = sintesis();
    const trozo = trozos[indice];
    if (!s || !trozo) return terminar();

    turno += 1;
    const mio = turno;
    alSonar?.(trozo);
    contar();

    const frase = locucion(trozo.texto);
    enCurso = frase;
    // Sin voz elegida manda el idioma: antes era siempre castellano y una traducción
    // al alemán se leía con acento de aquí.
    frase.lang = voz?.lang ?? VARIANTE[idioma] ?? idioma;
    if (voz) frase.voice = voz;
    /*
      Un pelo por debajo del ritmo por defecto y con el tono sin tocar. Subir
      el tono es lo que da ese aire de dibujo animado que delata a las voces
      sintéticas; leer un poco más despacio es lo que hace un locutor.
    */
    frase.rate = 0.97;
    frase.pitch = 1;

    let empezada = false;
    frase.addEventListener('start', () => {
      empezada = true;
      if (enCurso === frase) erroresSeguidos = 0;
    });
    frase.addEventListener('end', () => enCurso === frase && siguiente());
    frase.addEventListener('error', () => {
      if (enCurso !== frase) return;
      // Una frase suelta puede fallar; tres seguidas es que aquí no suena nada.
      erroresSeguidos += 1;
      if (erroresSeguidos >= 3) terminar(true);
      else siguiente();
    });

    s.speak(frase);
    if (mio === turno) vigilar(mio, trozo.texto.length, () => empezada, () => (empezada = true));
  }

  /** Cada segundo: que haya empezado, que no se haya callado sin avisar y que no se eternice. */
  function vigilar(mio: number, letras: number, empezada: () => boolean, darPorEmpezada: () => void) {
    // El doble de lo que tarda en leerse, y algo más. Unas 14 letras por segundo.
    const tope = 8 + letras / 7;
    let segundos = 0;
    let callada = 0;
    clearInterval(vigilante);
    vigilante = setInterval(() => {
      const s = sintesis();
      if (mio !== turno || !s) return;
      // Fuera de la vista el sistema puede haberla callado: se espera a que el lector vuelva.
      if (oculta()) return;
      segundos += 1;
      if (s.speaking) darPorEmpezada();
      callada = s.speaking || s.pending ? 0 : callada + 1;

      if (!empezada()) {
        if (segundos >= 4) terminar(true);
      } else if (callada >= 2 || segundos > tope) {
        siguiente();
      } else if (segundos % 5 === 0 && !s.paused) {
        // Chrome deja de hablar solo pasados unos segundos si nadie le toca.
        s.resume();
      }
    }, 1000);
  }

  const locutor: Locutor = {
    hablar(lista, nuevoIdioma = 'es') {
      const s = sintesis();
      if (lista.length === 0 || !s) return;
      // Si estaba leyendo el otro botón de la página, se para.
      const sonaba = s.speaking || s.pending;
      if (enElAire && enElAire !== locutor) enElAire.parar();
      enElAire = locutor;
      callar();
      trozos = lista;
      indice = 0;
      idioma = nuevoIdioma;
      voz = elegirVoz(s.getVoices(), idioma);
      erroresSeguidos = 0;
      estado = 'leyendo';
      arrancar(sonaba);
    },
    pausar() {
      if (estado !== 'leyendo') return;
      callar();
      estado = 'pausado';
      contar();
    },
    alternarPausa() {
      if (estado === 'leyendo') {
        locutor.pausar();
      } else if (estado === 'pausado') {
        estado = 'leyendo';
        contar();
        arrancar(callar());
      }
    },
    parar: () => terminar(),
    alVolver() {
      if (estado !== 'leyendo') return;
      const s = sintesis();
      if (s && !s.speaking && !s.pending) arrancar(true);
    },
  };
  return locutor;
}
