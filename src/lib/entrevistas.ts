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
    const sinRayas = /^¿[^?]+\?$/.test(uno) && !/^[¿-–—]/.test(dos);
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
