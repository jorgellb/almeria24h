import { decodeHTML } from 'entities';

/**
 * Lo que la sección de Entrevistas lee de cada entrevista (17-dic).
 *
 * Quién habla sale del gestor: el campo «Entrevistado» y su «Cargo» del
 * recuadro «Entrevista» (wordpress/almanzora-astro/inc/entrevista.php). Aquí
 * no se adivina ningún nombre a partir del texto: en una entrevista, atribuir
 * una frase a quien no la dijo no es un fallo de maqueta. Solo se arregla la
 * forma —la web de siempre lo guardaba a veces en mayúsculas y con el cargo
 * detrás de una barra, copiado del pie de foto—.
 *
 * Todo es puro, sin red, para poder probarlo (scripts/probar-entrevistas.mjs).
 */

/** La categoría de las entrevistas en la web (en el gestor, «entrevista-cat»). */
export const SLUG_ENTREVISTAS = 'entrevistas';

export interface Voz {
  nombre: string;
  cargo: string | null;
}

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'van', 'von', 'di', 'el']);

const limpio = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const enMayusculas = (s: string) => /\p{Lu}/u.test(s) && s === s.toUpperCase();

/** Escrito a gritos: casi todas las letras en mayúscula («CONCEJAL … 1er TENIENTE», «HERNÁNDEZ (Cs)»). */
function gritado(s: string): boolean {
  const letras = s.match(/\p{L}/gu)?.length ?? 0;
  const mayusculas = s.match(/\p{Lu}/gu)?.length ?? 0;
  return letras > 0 && mayusculas / letras >= 0.8;
}

/**
 * «JUAN DE LA CRUZ BELMONTE» → «Juan de la Cruz Belmonte». Palabra a palabra:
 * lo que ya trae minúsculas («(Cs)») se respeta, y la mayúscula va en la
 * primera letra aunque delante haya una comilla («‘Tomatito’»).
 */
function nombrePropio(nombre: string): string {
  return nombre
    .split(' ')
    .map((palabra, i) => {
      if (!enMayusculas(palabra)) return palabra;
      const minuscula = palabra.toLowerCase();
      if (i > 0 && PARTICULAS.has(minuscula)) return minuscula;
      return minuscula.replace(/\p{L}/u, (letra) => letra.toUpperCase());
    })
    .join(' ');
}

/**
 * La voz de una entrevista: nombre y cargo. Sin nombre no hay voz.
 *
 * El cargo escrito en su campo manda. Si no lo hay, vale el que venga detrás
 * de una barra en el nombre («Ana Pérez / Alcaldesa de Turre»), salvo que esté
 * en mayúsculas: ahí no hay forma de saber qué va con mayúscula («Vera»,
 * «PSOE») y es mejor no ponerlo que ponerlo mal.
 */
export function vozDe(entrevistado: string | null | undefined, cargo: string | null | undefined): Voz | null {
  const [antes, ...despues] = limpio(entrevistado).split('/');
  const nombre = limpio(antes);
  if (!nombre) return null;
  const trasLaBarra = limpio(despues.join('/'));
  const delCampo = limpio(cargo);
  return {
    nombre: gritado(nombre) ? nombrePropio(nombre) : nombre,
    cargo: delCampo || (trasLaBarra && !gritado(trasLaBarra) ? trasLaBarra : null),
  };
}

/** El texto de un párrafo, sin etiquetas y con las entidades resueltas. */
const texto = (html: string) =>
  decodeHTML(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

const RAYA = /^[-–—]\s*/;
const MAXIMO = 240;

/** Corta en una palabra y cierra con puntos suspensivos. */
function recortar(frase: string, maximo = MAXIMO): string {
  if (frase.length <= maximo) return frase;
  const corte = frase.slice(0, maximo).replace(/\s+\S*$/, '').replace(/[\s,;:.]+$/, '');
  return corte + '…';
}

/**
 * La primera pregunta y su respuesta, para la apertura de la sección.
 *
 * Las entrevistas del diario siguen la norma de la prensa en español: cada
 * turno es un párrafo que empieza con raya («– ¿Qué ha pretendido…?», «– Dar
 * salida…»). Así que el primer intercambio son las dos primeras rayas
 * seguidas, aunque la pregunta no lleve signos («– Usted es neurocirujano…»).
 * Las pocas escritas sin rayas abren la pregunta con «¿» y la cierran con «?»
 * en un párrafo propio, y la respuesta va en el siguiente.
 *
 * Si pregunta y respuesta van en el mismo párrafo no se parte nada: el corte
 * sería una suposición, y es preferible no enseñar intercambio.
 */
export function primerIntercambio(html: string): { pregunta: string; respuesta: string } | null {
  const parrafos = [...html.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)].map((m) => texto(m[0])).filter(Boolean);
  for (let i = 0; i < parrafos.length - 1; i++) {
    const [uno, dos] = [parrafos[i], parrafos[i + 1]];
    const conRayas = RAYA.test(uno) && RAYA.test(dos);
    const sinRayas = /^¿[^?]+\?$/.test(uno) && !/^[-¿–—]/.test(dos);
    if (!conRayas && !sinRayas) continue;
    const pregunta = uno.replace(RAYA, '');
    const respuesta = dos.replace(RAYA, '');
    if (pregunta && respuesta) return { pregunta: recortar(pregunta, 200), respuesta: recortar(respuesta) };
  }
  return null;
}

/**
 * La entradilla que se enseña. Fuera el crédito de la foto que alguna trae
 * delante («Foto: Rodrigo Valero.»), y nada si en realidad es el arranque del
 * pregunta-respuesta (eso ya lo enseña el intercambio) o el texto de ejemplo
 * del campo que alguien dejó sin cambiar.
 */
export function entradillaDeEntrevista(entradilla: string | null | undefined): string | null {
  const sinFoto = limpio(entradilla).replace(/^Foto:[^.]*\.\s*/i, '');
  if (!sinFoto || /^[-–—¿]/.test(sinFoto) || /^esta es la entradilla/i.test(sinFoto)) return null;
  return sinFoto;
}

/** Para comparar titulares: sin comillas de ningún tipo, ni mayúsculas, ni espacios de más. */
const comparable = (titulo: string) =>
  titulo.replace(/["“”«»'‘’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * La misma entrevista publicada dos veces sale una vez: la primera de la
 * lista, que llega ordenada de más nueva a más vieja.
 */
export function sinRepetidas<T extends { title: string }>(piezas: T[]): T[] {
  const vistos = new Set<string>();
  return piezas.filter((p) => {
    const clave = comparable(p.title);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/** El índice de entrevistados, de la A a la Z como se ordena en español. */
export function indiceDeVoces<T extends { nombre: string }>(voces: T[]): T[] {
  const orden = new Intl.Collator('es', { sensitivity: 'base' });
  return [...voces].sort((a, b) => orden.compare(a.nombre, b.nombre));
}

/*
  LA PUBLICIDAD DENTRO DE UNA ENTREVISTA (17-dic, Jorge: «la publicidad central
  irá cada dos preguntas con sus respuestas», solo en las entrevistas).

  Una noticia lleva un anuncio cada tres bloques (REGLAS_ARTICULO). En una
  entrevista eso cae donde cae: entre una pregunta y su respuesta, o en mitad de
  una respuesta de varios párrafos. Aquí la unidad es la pareja de pregunta y
  respuesta, y el anuncio va delante de la tercera pregunta, de la quinta…

  CÓMO SE RECONOCE UNA PREGUNTA. Por la negrita, que es como la marcan las
  veintiocho de la web de siempre: un párrafo con todo el texto en negrita —la
  raya del principio aparte—. No vale el signo de interrogación: muchas
  preguntas son afirmaciones («Usted conoce el museo desde el principio.») y
  muchas respuestas llevan una pregunta dentro. Un nombre en negrita en mitad
  de un párrafo no lo convierte en pregunta: cuenta la proporción.
*/

const PROPORCION_EN_NEGRITA = 0.8;
const LISTA = /^<(ul|ol)\b[^>]*>/i;
const LADILLO = /^<h[2-4][\s>]/i;

const sinEspacios = (s: string) => s.replace(/\s+/g, '');

/** El bloque va casi entero en negrita: es una pregunta. */
function esPregunta(html: string): boolean {
  const todo = sinEspacios(texto(html).replace(RAYA, ''));
  if (todo.length === 0) return false;
  const enNegrita = [...html.matchAll(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => sinEspacios(texto(m[2])))
    .join('');
  return enNegrita.length / todo.length >= PROPORCION_EN_NEGRITA;
}

/**
 * Una entrevista escrita como lista —cada pregunta y cada respuesta, un punto—
 * es un solo bloque, y ahí no cabe nada en medio. Se parte en una lista por
 * pregunta, con sus respuestas; lo que hubiera antes de la primera, aparte.
 */
function partirLista(bloque: string): string[] {
  const apertura = bloque.match(LISTA);
  if (!apertura) return [bloque];
  const puntos = bloque.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) ?? [];
  if (!puntos.some(esPregunta)) return [bloque];

  const cierre = `</${apertura[1].toLowerCase()}>`;
  const trozos: string[][] = [];
  for (const punto of puntos) {
    if (esPregunta(punto) || trozos.length === 0) trozos.push([]);
    trozos[trozos.length - 1].push(punto);
  }
  return trozos.map((t) => apertura[0] + t.join('') + cierre);
}

/** El bloque empieza por una pregunta; en una lista ya partida, su primer punto. */
function empiezaPorPregunta(bloque: string): boolean {
  if (!LISTA.test(bloque)) return esPregunta(bloque);
  const primero = bloque.match(/<li\b[^>]*>[\s\S]*?<\/li>/i);
  return primero !== null && esPregunta(primero[0]);
}

/**
 * Los bloques de una entrevista y dónde va la publicidad: delante de la
 * tercera pregunta, de la quinta… La posición N va detrás del bloque N-1,
 * como en `calcularPosiciones`.
 *
 * Devuelve null si el texto no tiene al menos dos preguntas reconocibles: no
 * es una entrevista de pregunta y respuesta y la ficha usa la regla de siempre.
 */
export function publicidadDeEntrevista(
  bloques: string[]
): { bloques: string[]; posiciones: number[] } | null {
  const partidos = bloques.flatMap(partirLista);

  // Dos párrafos en negrita seguidos son una misma pregunta.
  const preguntas = partidos.flatMap((bloque, i) =>
    empiezaPorPregunta(bloque) && !(i > 0 && esPregunta(partidos[i - 1])) ? [i] : []
  );
  if (preguntas.length < 2) return null;

  const posiciones = preguntas
    .filter((_, n) => n > 0 && n % 2 === 0)
    .map((inicio) => {
      // El destacado que encabeza una pregunta se queda con ella.
      let posicion = inicio;
      while (posicion > 1 && LADILLO.test(partidos[posicion - 1])) posicion--;
      return posicion;
    });

  return { bloques: partidos, posiciones };
}
