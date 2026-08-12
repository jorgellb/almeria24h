/**
 * Qué ha querido decir el lector.
 *
 * Nadie escribe «acción: traducir, idioma: inglés»: escribe «ponla en inglés»
 * o «léemela». Sin esto, cualquier orden acabaría tratada como una pregunta y
 * el modelo contestaría explicando en vez de hacer.
 *
 * Se escribe: el dictado por voz se retiró, y el campo de texto es ahora la
 * única entrada. La salida sí sigue siendo hablada cuando el lector lo pide.
 *
 * Se resuelve aquí, en el navegador y sin coste: reconocer «para» no merece una
 * llamada a un modelo de lenguaje. Lo que no encaja en ninguna orden se manda
 * como pregunta, que es el comportamiento razonable por defecto.
 */

export type Orden =
  | { tipo: 'leer' }
  | { tipo: 'parar' }
  | { tipo: 'facil' }
  | { tipo: 'traducir'; idioma: 'en' | 'de' | 'fr' | 'nl' }
  | { tipo: 'letra'; hacia: 'mas' | 'menos' }
  | { tipo: 'buscar'; consulta: string }
  | { tipo: 'preguntar'; consulta: string };

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const IDIOMAS: Array<[RegExp, 'en' | 'de' | 'fr' | 'nl']> = [
  [/\b(ingles|english|britanico)\b/, 'en'],
  [/\b(aleman|deutsch|alemana)\b/, 'de'],
  [/\b(frances|francais|francesa)\b/, 'fr'],
  [/\b(neerlandes|holandes|nederlands|holandesa)\b/, 'nl'],
];

export function interpretar(dicho: string): Orden {
  const t = normalizar(dicho);

  // Parar va primero: si alguien dice «para» mientras suena, no hay más que hablar.
  if (/\b(para|parate|paralo|deten|detente|detenlo|calla|callate|silencio|basta|stop)\b/.test(t)) {
    return { tipo: 'parar' };
  }

  /*
    Traducir se comprueba antes que leer porque «léemela en inglés» lleva las
    dos cosas, y lo que pide de verdad es la traducción.
  */
  for (const [patron, idioma] of IDIOMAS) {
    if (patron.test(t) && /\b(traduce|traducela|traducelo|traducir|traduccion|pon|ponmelo|ponla|leemela|lee|en)\b/.test(t)) {
      return { tipo: 'traducir', idioma };
    }
  }

  if (/\b(letra|texto|fuente)\b/.test(t) && /\b(grande|mayor|aumenta|agranda|sube)\b/.test(t)) {
    return { tipo: 'letra', hacia: 'mas' };
  }
  if (/\b(letra|texto|fuente)\b/.test(t) && /\b(pequena|menor|reduce|achica|baja)\b/.test(t)) {
    return { tipo: 'letra', hacia: 'menos' };
  }

  if (/\b(explicamela|explicala|explicame|explica|resumela|resumelo|resume|resumen|facil|sencillo|sencilla|claro)\b/.test(t)) {
    return { tipo: 'facil' };
  }

  if (/\b(leemela|leemelo|leeme|leela|leelo|lee|leer|escuchar|escuchala|escucharla|lectura|locucion)\b/.test(t)) {
    return { tipo: 'leer' };
  }

  /*
    «¿qué se sabe de…?», «busca…», «en el diario…»: el lector quiere el archivo
    entero, no la noticia que tiene delante.
  */
  if (/\b(busca|buscame|buscar)\b/.test(t) || /\b(en el (diario|periodico)|del diario|otras noticias|mas noticias)\b/.test(t)) {
    const consulta = dicho
      .replace(/\b(busca(me)?|buscar)\b/gi, '')
      .replace(/\b(en el (diario|periódico|periodico))\b/gi, '')
      .trim();
    return { tipo: 'buscar', consulta: consulta || dicho };
  }

  return { tipo: 'preguntar', consulta: dicho };
}

/** Lo que se le enseña al lector como ejemplos de lo que puede escribir. */
export const EJEMPLOS = [
  'Léemela',
  'Explícamela fácil',
  'Ponla en inglés',
  '¿A qué hora es?',
  'Busca el incendio de Los Gallardos',
];
