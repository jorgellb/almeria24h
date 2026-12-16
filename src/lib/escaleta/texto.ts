/**
 * Lo que se hace con el texto de un episodio: limpiar lo que devuelve Whisper,
 * prepararlo para el modelo que saca los temas, comprobar lo que el modelo
 * contesta y presentarlo en la ficha.
 *
 * Sin dependencias: lo usan el trabajador del servidor, la ficha y las pruebas.
 */

/** Un trozo de lo que devuelve Whisper con `verbose_json`. */
export interface Segmento {
  start: number;
  end?: number;
  text: string;
  no_speech_prob?: number;
  avg_logprob?: number;
}

/** [segundo del episodio con una décima, texto]: así se guarda la transcripción. */
export type Frase = [number, string];

export interface Tema {
  /** Segundo del episodio donde empieza: el de su primera frase. */
  t: number;
  titulo: string;
  resumen: string;
}

/*
  Lo que Whisper «oye» en el silencio o en la música. Aprendió de subtítulos de
  vídeos y, cuando no hay voz, rellena con las coletillas que más vio. En
  español la más famosa es la de Amara.org.
*/
const ALUCINACIONES = [
  /amara\.org/i,
  /suscr[ií]bete/i,
  /gracias por ver el v[ií]deo/i,
  /subt[ií]tul(os|ado) (realizados )?por/i,
  /transcripci[oó]n realizada por/i,
];

/** Silencio que Whisper convierte en palabras: se descarta. */
const SIN_VOZ = 0.8;

const normal = (texto: string) => texto.toLowerCase().replace(/\s+/g, ' ').trim();

/** Fuera vacíos, silencios, alucinaciones conocidas y la misma frase repetida seguida. */
export function limpiarSegmentos(segmentos: Segmento[]): Segmento[] {
  const limpios: Segmento[] = [];
  let anterior = '';
  for (const s of segmentos) {
    const text = (s.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text || !Number.isFinite(s.start)) continue;
    if ((s.no_speech_prob ?? 0) >= SIN_VOZ) continue;
    if (ALUCINACIONES.some((r) => r.test(text))) continue;
    if (normal(text) === anterior) continue;
    anterior = normal(text);
    limpios.push({ ...s, text });
  }
  return limpios;
}

export const aFrases = (segmentos: Segmento[]): Frase[] =>
  segmentos.map((s) => [Math.round(s.start * 10) / 10, s.text.replace(/\s+/g, ' ').trim()]);

/** Una línea por frase con su segundo entero delante: «[125] En Vera, …». */
export const lineasParaElModelo = (frases: Frase[]): string =>
  frases.map(([t, texto]) => `[${Math.floor(t)}] ${texto}`).join('\n');

function recortar(texto: string, maximo: number): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length <= maximo ? limpio : limpio.slice(0, maximo - 1).trimEnd() + '…';
}

/** La frase en la que empieza un tema: la última que empieza antes (con un segundo de margen). */
function fraseDe(frases: Frase[], t: number): number {
  let elegida = frases.length ? frases[0][0] : 0;
  for (const [inicio] of frases) {
    if (inicio <= t + 1) elegida = inicio;
    else break;
  }
  return elegida;
}

/**
 * Los temas que propone el modelo, comprobados.
 *
 * El modelo puede envolver el JSON en un bloque de código, repetir un tema,
 * desordenarlos o dar un segundo que no existe. Aquí se aceptan solo los que
 * tienen titular y caen dentro de la emisión; cada uno se lleva al principio de
 * su frase, para que al pulsarlo se oiga desde el comienzo y no a media palabra.
 */
export function temasDelModelo(respuesta: string, frases: Frase[], duracion: number): Tema[] {
  let datos: unknown;
  try {
    const desde = respuesta.indexOf('{');
    const hasta = respuesta.lastIndexOf('}');
    datos = JSON.parse(respuesta.slice(desde, hasta + 1));
  } catch {
    throw new Error('El modelo no devolvió temas válidos.');
  }
  const lista = (datos as { temas?: unknown })?.temas;
  if (!Array.isArray(lista)) throw new Error('El modelo no devolvió temas válidos.');

  const candidatos: Tema[] = [];
  for (const x of lista as Array<Record<string, unknown>>) {
    const t = typeof x?.t === 'number' ? x.t : typeof x?.t === 'string' && x.t.trim() !== '' ? Number(x.t) : NaN;
    const titulo = recortar(String(x?.titulo ?? ''), 120);
    if (!Number.isFinite(t) || t < 0 || !titulo) continue;
    if (duracion > 0 && t > duracion) continue;
    candidatos.push({ t: fraseDe(frases, t), titulo, resumen: recortar(String(x?.resumen ?? ''), 220) });
  }

  const vistos = new Set<number>();
  const temas = candidatos
    .map((tema, orden) => ({ tema, orden }))
    .sort((a, b) => a.tema.t - b.tema.t || a.orden - b.orden)
    .map(({ tema }) => tema)
    .filter((tema) => !vistos.has(tema.t) && Boolean(vistos.add(tema.t)));
  if (!temas.length) throw new Error('El modelo no devolvió temas válidos.');
  return temas;
}

const dos = (n: number) => String(n).padStart(2, '0');

/** «1:05», «1:29:09». Lo que no es un número, «0:00». */
export function reloj(segundos: number): string {
  const s = Number.isFinite(segundos) && segundos > 0 ? Math.floor(segundos) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}

/** El tema que suena en el segundo `t`: el último que ya ha empezado. -1 antes del primero. */
export function temaEn(temas: ReadonlyArray<{ t: number }>, t: number): number {
  let actual = -1;
  for (let i = 0; i < temas.length && temas[i].t <= t; i++) actual = i;
  return actual;
}

export interface Parrafo {
  /** El tema al que pertenece (-1 si la emisión aún no tiene escaleta). */
  tema: number;
  t: number;
  texto: string;
}

/** La transcripción en párrafos de como mucho `maximoS` segundos que no cruzan de un tema a otro. */
export function parrafos(frases: Frase[], temas: ReadonlyArray<{ t: number }>, maximoS = 60): Parrafo[] {
  const salida: Parrafo[] = [];
  let actual: Parrafo | null = null;
  for (const [t, texto] of frases) {
    const tema = temaEn(temas, t);
    if (!actual || tema !== actual.tema || t - actual.t >= maximoS) {
      actual = { tema, t, texto };
      salida.push(actual);
    } else {
      actual.texto += ' ' + texto;
    }
  }
  return salida;
}

/* La sintonía, los titulares o la despedida no dicen nada a quien busca. */
const DE_CONTINUIDAD = /^(sinton[ií]a|titulares|sumario|presentaci[oó]n|bienvenida|despedida|cierre|publicidad|cu[nñ]as?)\b/i;

/** La descripción del episodio para buscadores, con los temas de verdad hasta 300 caracteres. */
export function descripcionConTemas(base: string, temas: ReadonlyArray<{ titulo: string }>): string {
  const titulos = temas.map((t) => t.titulo.replace(/[.\s]+$/, '')).filter((t) => t && !DE_CONTINUIDAD.test(t));
  let lista = '';
  for (const titulo of titulos) {
    const otra = lista ? `${lista}; ${titulo}` : titulo;
    if (`${base} En esta emisión: ${otra}.`.length > 300) break;
    lista = otra;
  }
  return lista ? `${base} En esta emisión: ${lista}.` : base;
}
