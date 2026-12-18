/**
 * Fase 6 del plan SEO (18-dic): el título y la descripción que ven los
 * buscadores, sacados del propio texto. Nada se inventa ni se reescribe: el
 * titular y el cuerpo de la noticia siguen intactos y lo que escribe la
 * redacción en Rank Math manda siempre.
 *
 * - Descripción: un extracto literal cortado por frases completas, en vez de
 *   los 160 primeros caracteres partidos a media palabra. Se salta la firma
 *   escrita delante, los pies de foto y las llamadas («Vea nuestra portada»).
 * - Título de noticia: el titular tal cual durante 7 días (Google News pide que
 *   coincida). En el archivo se quita «ÚLTIMA HORA:», una etiqueta inicial en
 *   mayúsculas pasa a tipo frase y, si el titular no dice dónde ni quién habla,
 *   se añade el municipio o «Entrevista a …» en lugar de la marca.
 * - Título de podcast: «Informativo del 17 de diciembre de 2026 | Radio
 *   Actualidad Almanzora».
 *
 * Sin dependencias, salvo la firma: lo prueba Node tal cual
 * (scripts/probar-seo-metadatos.mjs).
 */
import { sinFirmaEscrita } from '../firma.ts';

export const MARCA = 'Actualidad Almanzora';
export const MARCA_RADIO = 'Radio Actualidad Almanzora';
/** Ancho que cabe en un resultado de Google de escritorio. */
export const ANCHO_MAXIMO = 600;
const DIAS_DE_ACTUALIDAD = 7;

/*
  Anchura de cada letra en décimas de píxel con Arial (Liberation Sans) a
  20 px, la del título de un resultado de escritorio. Es la misma medida que el
  motor del plan (scripts/comun.py, px_titulo).
*/
const ANCHURAS: Record<string, string> = {
  38: "'",
  44: 'ijl‘’',
  52: '|',
  56: ' !,./:;I[\\]ftÍíì',
  67: '()-`r{}¡“”·',
  71: '"',
  73: 'º',
  74: 'ª',
  78: '*',
  94: '^',
  100: 'Jcksvxyzç',
  111: '#$0123456789?L_abdeghnopquáéóúñüàèòù«»–€',
  117: '+<=>~',
  122: 'FTZ¿',
  133: '&ABEKPSVXYÁÉ',
  144: 'CDHNRUwÚÑÜÇ',
  156: 'GOQÓ',
  167: 'Mm',
  178: '%',
  189: 'W',
  200: '—…',
  203: '@',
};
const ANCHO = new Map<string, number>();
for (const [decimas, letras] of Object.entries(ANCHURAS)) {
  for (const letra of letras) ANCHO.set(letra, Number(decimas));
}

export function anchoDeTitulo(texto: string): number {
  let decimas = 0;
  for (const letra of texto) decimas += ANCHO.get(letra) ?? 111;
  return Math.round(decimas / 10);
}

/* ---------------------------------------------------------------- texto */

const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', bdquo: '„',
  hellip: '…', ndash: '–', mdash: '—', iexcl: '¡', iquest: '¿', middot: '·', ordm: 'º', ordf: 'ª', euro: '€',
};

function decodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entera, nombre: string) => {
    if (nombre[0] === '#') {
      const codigo = nombre[1] === 'x' || nombre[1] === 'X' ? parseInt(nombre.slice(2), 16) : parseInt(nombre.slice(1), 10);
      return Number.isFinite(codigo) && codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entera;
    }
    return ENTIDADES[nombre.toLowerCase()] ?? entera;
  });
}

function textoDeHtml(html: string): string {
  return decodificar(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/* Párrafos que no son la noticia: pies de foto y llamadas a otra cosa. */
const LLAMADA = /VEA NUESTRA PORTADA|PUEDE INTERESAR|LEA TAMBI[ÉE]N|^\s*Foto/i;
/*
  Firma delante del texto que no es la de las columnas («PEDRO PERALES LARIOS*»
  la quita sinFirmaEscrita): «Por Juan Pérez.» o «Redacción.». Solo nombres
  propios, para no comerse «Por Navidad, el Ayuntamiento…».
*/
const FIRMA = /^\s*(?:Por\s+\p{Lu}\p{L}+(?:\s+(?:de\s+|del\s+|la\s+)?\p{Lu}\p{L}+){1,3}\s*[.|–-]|Redacción\s*[.|–-])\s*/u;

function enMayusculas(texto: string): boolean {
  return texto === texto.toUpperCase() && texto !== texto.toLowerCase();
}

/* Un cuerpo sin párrafos (texto suelto) se lee entero, sin los shortcodes («[aal_flipbook id=3]»). */
const SHORTCODE = /\[\/?[a-z_-]+[^\]]*\]/gi;

/** Los primeros párrafos de verdad del cuerpo, hasta unos 400 caracteres. */
export function primerosParrafos(html: string): string {
  const trozos: string[] = [];
  let total = 0;
  for (const parrafo of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const texto = textoDeHtml(parrafo[1]);
    if (texto.length < 30 || LLAMADA.test(texto) || enMayusculas(texto)) continue;
    trozos.push(texto);
    total += texto.length;
    if (total > 400) break;
  }
  return trozos.join(' ');
}

const COLGANTE =
  /\s(?:a|al|ante|con|de|del|desde|e|el|en|entre|hacia|hasta|la|las|lo|los|o|para|por|que|se|sin|sobre|su|sus|tras|u|un|una|unos|unas|y)$/iu;

/**
 * Un resumen de hasta `maximo` caracteres con frases enteras. Si la primera
 * frase ya no cabe, se corta en una palabra con «…».
 */
export function recortarDescripcion(texto: string, maximo = 160): string {
  const limpio = sinFirmaEscrita(texto.replace(FIRMA, '')).replace(/\s+/g, ' ').trim();
  if (limpio.length <= maximo) return limpio;
  let salida = '';
  for (const frase of limpio.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«“"])/u)) {
    if (salida.length + frase.length + 1 > maximo) break;
    salida = `${salida} ${frase}`.trim();
  }
  if (salida.length >= 70) return salida;
  // Hueco para «…». Si lo que sigue no es un espacio, la última palabra va partida: fuera.
  const tope = maximo - 1;
  let corte = limpio.slice(0, tope);
  if (!/\s/.test(limpio.charAt(tope))) {
    const espacio = corte.lastIndexOf(' ');
    if (espacio > 0) corte = corte.slice(0, espacio);
  }
  // Fuera la puntuación que abre algo o queda colgando (la que cierra, «"» o «–», se queda) y
  // las palabras que no dicen nada sin la siguiente («…y a la…» → «…y»).
  let anterior = '';
  while (anterior !== corte) {
    anterior = corte;
    corte = corte.replace(/[\s,;:(«“]+$/u, '').replace(COLGANTE, '');
  }
  return `${corte}…`;
}

/**
 * La descripción de una noticia: la de Rank Math si la redacción la escribió;
 * si no, la entradilla (si tiene sustancia) o los primeros párrafos.
 */
export function descripcionDeNoticia(datos: {
  manual?: string | null;
  entradilla?: string | null;
  cuerpoHtml: string;
}): string {
  const manual = datos.manual?.trim();
  if (manual) return manual;
  const entradilla = datos.entradilla?.trim() ?? '';
  const fuente =
    entradilla.length >= 60
      ? entradilla
      : primerosParrafos(datos.cuerpoHtml) || textoDeHtml(datos.cuerpoHtml.replace(SHORTCODE, ' ')) || entradilla;
  return fuente ? recortarDescripcion(fuente) : '';
}

/* --------------------------------------------------------------- títulos */

/* Las secciones de municipio y su nombre. */
export const MUNICIPIOS: Record<string, string> = {
  antas: 'Antas',
  arboleas: 'Arboleas',
  bedar: 'Bédar',
  carboneras: 'Carboneras',
  'cuevas-del-almanzora': 'Cuevas del Almanzora',
  garrucha: 'Garrucha',
  'huercal-overa': 'Huércal-Overa',
  'los-gallardos': 'Los Gallardos',
  lubrin: 'Lubrín',
  mojacar: 'Mojácar',
  pulpi: 'Pulpí',
  turre: 'Turre',
  vera: 'Vera',
  zurgena: 'Zurgena',
};

/*
  Nombres que ya dicen dónde pasa algo: los municipios (con sus variantes), las
  pedanías y la comarca. Si el titular lleva alguno, no se añade el municipio.
*/
const LUGARES = [
  ...Object.values(MUNICIPIOS),
  'Bedar', 'Huércal Overa', 'Huercal-Overa', 'Huercal Overa', 'Lubrin', 'Mojacar', 'Pulpi', 'Cuevas',
  'Villaricos', 'Palomares', 'Guazamara', 'Las Herrerías', 'Puerto Rey', 'Terreros', 'Pilar de Jaravía',
  'La Alfoquia', 'Santa María de Nieva', 'Algarrobico', 'Macenas',
  'Albánchez', 'Albox', 'Cantoria', 'Macael', 'Olula del Río', 'Oria', 'Purchena', 'Serón', 'Tíjola', 'Sorbas',
  'Níjar', 'Tabernas', 'Vélez-Rubio', 'Vélez-Blanco', 'Roquetas', 'El Ejido', 'Lorca', 'Águilas', 'Puerto Lumbreras',
  'Mazarrón', 'Almería', 'Levante', 'Almanzora', 'comarca', 'provincia', 'Andalucía', 'Murcia',
];
const DICE_DONDE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${LUGARES.sort((a, b) => b.length - a.length).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`,
  'u'
);

const ULTIMA_HORA = /^\s*[ÚU]LTIMA HORA\s*[:.\-–|]\s*/i;
const ETIQUETA = /^\s*([A-ZÁÉÍÓÚÑ]{3,}(?:\s+[A-ZÁÉÍÓÚÑ]{2,})*)\s*:\s*/u;
const CITA = /^\s*[“"«'‘]/u;

const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * «PROGRAMA ESPECIAL: …» → «Programa especial: …». Una sola palabra de hasta
 * cuatro letras es una sigla («TSJA:», «PSOE:») y se queda como está.
 */
function etiquetaEnFrase(titular: string): string {
  return titular.replace(ETIQUETA, (entera, etiqueta: string) => {
    if (!etiqueta.includes(' ') && etiqueta.length <= 4) return entera;
    return `${conMayuscula(etiqueta.toLowerCase())}: `;
  });
}

function cabe(titulo: string): boolean {
  return anchoDeTitulo(titulo) <= ANCHO_MAXIMO;
}

export function tituloDeNoticia(datos: {
  titular: string;
  /** El título de Rank Math, si la redacción lo escribió: manda siempre. */
  manual?: string | null;
  publicada?: string | null;
  ahora?: Date;
  esOpinion?: boolean;
  esEntrevista?: boolean;
  entrevistado?: string | null;
  /** Slugs de las secciones de la noticia. */
  secciones?: string[];
}): string {
  const manual = datos.manual?.trim();
  if (manual) return manual;
  const titular = datos.titular.trim();
  const deSiempre = `${titular} | ${MARCA}`;

  const publicada = datos.publicada ? new Date(datos.publicada).getTime() : NaN;
  const ahora = (datos.ahora ?? new Date()).getTime();
  // De actualidad (o sin fecha): el título coincide con el titular, como pide Google News.
  if (!Number.isFinite(publicada) || ahora - publicada <= DIAS_DE_ACTUALIDAD * 86_400_000) return deSiempre;
  // Las columnas de opinión no se tocan.
  if (datos.esOpinion) return deSiempre;

  let base = titular;
  if (ULTIMA_HORA.test(base)) base = conMayuscula(base.replace(ULTIMA_HORA, ''));
  base = etiquetaEnFrase(base);

  const quien = datos.entrevistado?.trim();
  if (datos.esEntrevista && quien && CITA.test(base) && !base.includes(quien)) {
    const conQuien = `${base} | Entrevista a ${quien}`;
    if (cabe(conQuien)) return conQuien;
  }

  const municipios = [...new Set((datos.secciones ?? []).map((s) => MUNICIPIOS[s]).filter(Boolean))];
  if (municipios.length === 1 && !DICE_DONDE.test(base)) {
    const conLugar = `${base} | ${municipios[0]}`;
    if (cabe(conLugar)) return conLugar;
  }

  return `${base} | ${MARCA}`;
}

/* --------------------------------------------------------------- podcast */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Año, mes y día de un instante en la hora de Almería. */
function diaDeAlmeria(instante: Date): { anio: number; mes: number; dia: number } | null {
  if (Number.isNaN(instante.getTime())) return null;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(instante);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return { anio: valor('year'), mes: valor('month'), dia: valor('day') };
}

/** La fecha escrita en el título («17/12/2026», «15/05/25», «13/10/026»), si es una fecha de verdad. */
function fechaDelTitulo(titulo: string): { anio: number; mes: number; dia: number } | null {
  const m = /(\d{1,2})[/-](\d{1,2})-?[/-](\d{2,4})/.exec(titulo);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  let anio = Number(m[3]);
  if (anio < 1000) anio = 2000 + (anio % 100);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia ? { anio, mes, dia } : null;
}

const diasEntre = (a: { anio: number; mes: number; dia: number }, b: { anio: number; mes: number; dia: number }) =>
  Math.round((Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / 86_400_000);

/**
 * «Informativo 17/12/2026» → «Informativo del 17 de diciembre de 2026 | Radio
 * Actualidad Almanzora». Vale la fecha del título si se publicó ese día o
 * hasta tres después; si no cuadra («Informativo 16/06/2026» publicado en
 * febrero) es una errata y manda el día de publicación.
 */
export function tituloDePodcast(datos: { titulo: string; tipo?: string | null; publicada?: string | null }): string {
  const titulo = datos.titulo.trim();
  const programa =
    datos.tipo === 'informativo' || /^\s*informa/i.test(titulo)
      ? 'Informativo'
      : datos.tipo === 'agenda' || /^\s*agenda/i.test(titulo)
        ? 'Agenda Cultural'
        : null;
  const delTitulo = fechaDelTitulo(titulo);
  const publicada = datos.publicada ? diaDeAlmeria(new Date(datos.publicada)) : null;
  const dia =
    delTitulo && (!publicada || (diasEntre(delTitulo, publicada) >= 0 && diasEntre(delTitulo, publicada) <= 3))
      ? delTitulo
      : publicada;
  if (!programa || !dia) return `${titulo} | ${MARCA_RADIO}`;
  return `${programa} del ${dia.dia} de ${MESES[dia.mes - 1]} de ${dia.anio} | ${MARCA_RADIO}`;
}
