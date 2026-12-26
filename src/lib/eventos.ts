/**
 * Agenda del Levante Almeriense.
 *
 * Los eventos salen de Turismo Levante Almeriense, que publica con The Events
 * Calendar sobre WordPress. Ese plugin expone una API propia, así que no hay
 * que raspar HTML: se pide la lista ya estructurada y se traduce a lo que
 * necesita la página. Si mañana rediseñan su web, esto sigue funcionando.
 */

import { antesDe, TARDE } from './antesDe.ts';
import { atributosDeFoto } from './fotos.ts';

const ORIGEN = 'https://www.turismolevantealmeriense.es';
const API = `${ORIGEN}/wp-json/tribe/events/v1/events`;

/** Cuánto se reutiliza la respuesta antes de volver a preguntar. */
const FRESCURA_MS = 15 * 60 * 1000;
const PAUSA_TRAS_FALLO_MS = 60 * 1000;
/** Con la memoria vacía, lo que se espera a la fuente (suele tardar menos de tres segundos). */
const ESPERA_SIN_COPIA_MS = 3_000;

/** Páginas de 50 que se leen como mucho: 250 citas vivas en una comarca sobran. */
const MAX_PAGINAS = 5;

export interface Evento {
  id: string;
  titulo: string;
  /** Ficha en el medio de origen. La agenda enlaza allí, no la copia. */
  url: string;
  imagen: string | null;
  /**
   * La misma foto en los tamaños que guarda la fuente, de menor a mayor, para
   * el `srcset`. Vacía si no los da. Ver `copiasDeLaFoto`.
   */
  copias: { url: string; ancho: number }[];
  /** «YYYY-MM-DD». Se guarda partido a propósito, ver `partirFecha`. */
  dia: string;
  /** «HH:MM», o null si dura todo el día. */
  hora: string | null;
  diaFin: string | null;
  todoElDia: boolean;
  municipio: string | null;
  lugar: string | null;
  direccion: string | null;
  coste: string | null;
  resumen: string | null;
}

export interface Agenda {
  eventos: Evento[];
  /** Municipios presentes, ordenados, para los filtros. */
  municipios: string[];
  /** Cuándo se pidió la lista. */
  actualizado: string;
  /** La fuente no respondió y se sirve lo último que hubo, o nada. */
  falloOrigen: boolean;
}

/*
  Las fechas llegan como «2026-08-11 11:00:00», sin zona horaria, y aparte
  viene el campo `timezone` con Europe/Madrid. Convertirlas a Date las
  interpretaría en la zona del servidor —que en un contenedor suele ser UTC— y
  todos los eventos aparecerían dos horas antes en verano. Se parten a mano y
  no se tocan: la hora que publica el origen es la hora del evento.
*/
function partirFecha(fecha: string): { dia: string; hora: string } {
  const [parteDia = '', parteHora = ''] = String(fecha).split(' ');
  return { dia: parteDia, hora: parteHora.slice(0, 5) };
}

/*
  Las entidades que escribe WordPress en títulos y resúmenes. Antes sólo se
  traducían seis a mano y el resto salía tal cual en la página: «Patinaje en
  Mojácar &#8211; mes de diciembre». Ahora las numéricas valen todas, y de las
  que van con nombre, las que aparecen en textos en español.
*/
const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„',
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', deg: '°', euro: '€',
  iexcl: '¡', iquest: '¿', ordm: 'º', ordf: 'ª', copy: '©', reg: '®', trade: '™',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  agrave: 'à', egrave: 'è', ograve: 'ò', Agrave: 'À', Egrave: 'È', Ograve: 'Ò',
  ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü', ccedil: 'ç', Ccedil: 'Ç',
};

/**
 * Descodifica en UNA pasada: «&amp;#8211;» queda en «&#8211;», que es lo que
 * escribió quien lo publicó, y no en un guion. Lo que no se reconoce se deja.
 */
function descodificar(texto: string): string {
  return texto.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entera, cuerpo: string) => {
    if (cuerpo[0] !== '#') return ENTIDADES[cuerpo] ?? entera;
    const numero = cuerpo[1] === 'x' || cuerpo[1] === 'X' ? parseInt(cuerpo.slice(2), 16) : Number(cuerpo.slice(1));
    if (!Number.isInteger(numero) || numero <= 0 || numero > 0x10ffff) return entera;
    // El 160 es el espacio duro: en un titular, un espacio como cualquier otro.
    return numero === 160 ? ' ' : String.fromCodePoint(numero);
  });
}

/** Texto plano a partir del HTML de la fuente; null si no queda nada. */
export function limpiar(html: unknown): string | null {
  if (typeof html !== 'string') return null;
  const texto = descodificar(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return texto || null;
}

/**
 * Una dirección de la fuente, sólo si es una dirección de verdad.
 *
 * Lo que llega aquí lo escribe otra redacción en su WordPress, y acaba en un
 * `href` y en un `src` de nuestra página. Un `javascript:` colado ahí se
 * ejecutaría en nuestro dominio al pulsar, así que se admiten http y https y
 * nada más. Si no cuadra, se devuelve el respaldo: mejor un enlace a la portada
 * de la fuente que uno que no se sabe adónde lleva.
 */
function direccion(valor: unknown, respaldo: string | null = null): string | null {
  if (typeof valor !== 'string' || !valor) return respaldo;
  try {
    const url = new URL(valor);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : respaldo;
  } catch {
    return respaldo;
  }
}

/*
  LAS COPIAS DE LA FOTO. Los carteles llegan enteros (1.145 × 1.600 y más) y
  la ficha los enseña a 176 px: la agenda bajaba 14 MB de fotos (17-dic). El
  WordPress de origen guarda copias reducidas de cada una y las da en
  `image.sizes`; con ellas el navegador baja la que le sirve.

  Solo valen las que tienen la misma forma que la original: la miniatura de
  150 × 150 es un recorte cuadrado, otra imagen, y en un `srcset` el navegador
  podría elegirla. La original va al final, como la mayor.
*/
const MISMA_FORMA = 0.02;

function copiasDeLaFoto(imagen: any): { url: string; ancho: number }[] {
  if (!imagen || typeof imagen !== 'object') return [];
  const ancho = Number(imagen.width);
  const alto = Number(imagen.height);
  const forma = ancho > 0 && alto > 0 ? ancho / alto : null;
  const copias: { url: string; ancho: number }[] = [];

  for (const copia of Object.values(imagen.sizes ?? {}) as any[]) {
    const url = direccion(copia?.url);
    const w = Number(copia?.width);
    const h = Number(copia?.height);
    if (!url || !(w > 0) || !(h > 0)) continue;
    if (forma !== null && Math.abs(w / h - forma) / forma > MISMA_FORMA) continue;
    copias.push({ url, ancho: w });
  }
  const original = direccion(imagen.url);
  if (copias.length > 0 && original && ancho > 0) copias.push({ url: original, ancho });

  // De menor a mayor y sin dos con el mismo ancho, que el `srcset` no admite.
  copias.sort((a, b) => a.ancho - b.ancho);
  return copias.filter((c, i) => i === 0 || c.ancho !== copias[i - 1].ancho);
}

/*
  LO QUE MIDE LA FOTO DE LA TARJETA: 11rem (sm:w-44) desde 640 px. Por debajo
  va a lo ancho, pero recortada a 16:9: del cartel se ve una franja. Se
  declaran 256 px a propósito, no 100vw: un móvil de densidad 3 pediría
  1.170 px y acabaría bajando el cartel entero; así pide la de 800, que ya da
  el doble de lo que se ve. Si cambia la tarjeta, cambia esto.
*/
const MEDIDA_EN_TARJETA = '(min-width: 640px) 11rem, 256px';

/**
 * `srcset` y `sizes` de la foto de la tarjeta.
 *
 * Las de turismo se piden a la web, reducidas y en WebP (ver lib/fotos.ts):
 * las copias de la fuente son PNG y, en el móvil, el cartel de 768 px pesaba
 * 1 MB (17-dic). Si la foto viene de otro sitio, se usan las copias que da la
 * fuente; y si tampoco hay, va sola en su `src`.
 */
export function atributosDeFotoDeEvento(evento: Evento): { srcset?: string; sizes?: string } {
  const reducida = atributosDeFoto(evento.imagen, MEDIDA_EN_TARJETA);
  if (reducida.srcset) return reducida;
  if (evento.copias.length === 0) return {};
  return { srcset: evento.copias.map((c) => `${c.url} ${c.ancho}w`).join(', '), sizes: MEDIDA_EN_TARJETA };
}

export function aEvento(crudo: any): Evento | null {
  if (!crudo?.title || !crudo?.start_date) return null;

  const inicio = partirFecha(crudo.start_date);
  const fin = crudo.end_date ? partirFecha(crudo.end_date) : null;

  /*
    En esta fuente las categorías son municipios: Mojácar, Turre,
    Huércal-Overa. Es la clasificación más útil para el lector —lo primero que
    pregunta es dónde—, así que se usa como tal.
  */
  /* Por `limpiar` como el título, y no con un `String()` pelado: es texto que
     escribe otra casa y que acaba en la página y en los datos estructurados. */
  const municipio = Array.isArray(crudo.categories) && crudo.categories[0]?.name
    ? limpiar(crudo.categories[0].name)
    : null;

  // `venue` llega como objeto cuando hay sitio y como array vacío cuando no.
  const sede = crudo.venue && !Array.isArray(crudo.venue) ? crudo.venue : null;

  return {
    id: String(crudo.id ?? crudo.global_id ?? crudo.url),
    titulo: limpiar(crudo.title) ?? 'Sin título',
    url: direccion(crudo.url, ORIGEN) ?? ORIGEN,
    imagen: direccion(crudo.image?.url ?? crudo.image),
    copias: copiasDeLaFoto(crudo.image),
    dia: inicio.dia,
    /* Las 00:00 sin «todo el día» es la hora que deja el calendario cuando no se
       rellena: enseñarla como «00:00 h» sería inventar una sesión a medianoche. */
    hora: crudo.all_day || inicio.hora === '00:00' ? null : inicio.hora,
    diaFin: fin && fin.dia !== inicio.dia ? fin.dia : null,
    todoElDia: Boolean(crudo.all_day),
    municipio,
    lugar: limpiar(sede?.venue),
    direccion: limpiar(sede?.address),
    coste: limpiar(crudo.cost),
    resumen: limpiar(crudo.excerpt) ?? limpiar(crudo.description),
  };
}

let memoria: { agenda: Agenda; caduca: number } | null = null;

/** Hoy en hora española, independientemente de dónde corra el servidor. */
export function hoyEnEspana(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * La agenda, sin hacer esperar a nadie.
 *
 * Antes, cada vez que la copia en memoria caducaba, el lector que llegaba justo
 * en ese momento pagaba la visita a la fuente entera: casi tres segundos
 * mirando una página en blanco, y una vez cada cuarto de hora había alguien a
 * quien le tocaba.
 *
 * Ahora sólo se espera cuando no hay absolutamente nada que enseñar. Si la
 * copia existe pero ha caducado, se sirve tal cual —una agenda de hace un rato
 * es la misma agenda— y la actualización se lanza por detrás para el siguiente.
 * Y las peticiones que coinciden comparten la misma llamada, en vez de salir
 * todas a la fuente a la vez.
 */
/**
 * Una agenda sin nada porque la fuente falló y no había copia. Así no se guarda
 * en Cloudflare ni en el menú del móvil como si la semana viniera vacía.
 */
export function vaciaPorFallo(agenda: Agenda): boolean {
  return agenda.falloOrigen && agenda.eventos.length === 0;
}

export async function obtenerAgenda(): Promise<Agenda> {
  if (memoria && memoria.caduca > Date.now()) return memoria.agenda;

  if (memoria) {
    if (!enCurso) {
      enCurso = pedirALaFuente().finally(() => {
        enCurso = null;
      });
      // Nadie la espera: un fallo aquí no puede tumbar la petición en curso.
      enCurso.catch(() => {});
    }
    return memoria.agenda;
  }

  /*
    Sin nada guardado: recién arrancada la web y con la fuente caída. Cada visita la
    llamaba otra vez y esperaba hasta doce segundos (26-dic). Ahora se espera poco, la
    carga sigue por detrás, y tras un fallo se deja un minuto de descanso.
  */
  if (sinIntentarHasta > Date.now()) return agendaVacia();
  enCurso ??= pedirALaFuente().finally(() => {
    enCurso = null;
  });
  const agenda = await antesDe(enCurso, ESPERA_SIN_COPIA_MS);
  return agenda === TARDE ? agendaVacia() : agenda;
}

/** Hasta cuándo no se vuelve a llamar a la fuente si falló sin haber copia. */
let sinIntentarHasta = 0;

function agendaVacia(): Agenda {
  return { eventos: [], municipios: [], actualizado: new Date().toISOString(), falloOrigen: true };
}

/** Petición en vuelo, para que varias visitas a la vez no se dupliquen. */
let enCurso: Promise<Agenda> | null = null;

async function pedirALaFuente(): Promise<Agenda> {
  try {
    /*
      Por defecto la fuente sólo da lo que empieza de ahora en adelante, y se
      quedaban fuera las programaciones que ya han arrancado y siguen abiertas
      —la temporada de teatro, el patinaje de invierno—: la mitad de la agenda.
      Con `ends_after` da todo lo que todavía no ha terminado.

      Pagina de 50 en 50 y se recorren las páginas que haya, con un tope por si
      algún día devolviera algo absurdo.
    */
    const hoy = hoyEnEspana();
    const crudos: unknown[] = [];
    let total = 0;
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const url = `${API}?per_page=50&status=publish&ends_after=${hoy}&page=${pagina}`;
      const respuesta = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'Almeria24h/1.0' },
        signal: AbortSignal.timeout(12_000),
      });

      if (!respuesta.ok) {
        await respuesta.body?.cancel().catch(() => {});
        throw new Error(`la fuente respondió ${respuesta.status}`);
      }

      const datos = await respuesta.json();
      if (Array.isArray(datos.events)) crudos.push(...datos.events);
      total = Number(datos.total) || crudos.length;
      if (pagina >= (Number(datos.total_pages) || 1)) break;
    }

    if (crudos.length < total) {
      console.warn(`[agenda] La fuente tiene ${total} eventos y sólo se han leído ${crudos.length}.`);
    }

    const eventos = crudos
      .map(aEvento)
      .filter((e: Evento | null): e is Evento => e !== null)
      // Lo que ya terminó no interesa: se corta por el día de hoy en hora española.
      .filter((e: Evento) => (e.diaFin ?? e.dia) >= hoy)
      .sort((a: Evento, b: Evento) => (a.dia + (a.hora ?? '')).localeCompare(b.dia + (b.hora ?? '')));

    const agenda: Agenda = {
      eventos,
      municipios: [...new Set(eventos.map((e: Evento) => e.municipio).filter(Boolean))].sort(
        (a, b) => String(a).localeCompare(String(b), 'es')
      ) as string[],
      actualizado: new Date().toISOString(),
      falloOrigen: false,
    };

    memoria = { agenda, caduca: Date.now() + FRESCURA_MS };
    console.log(`[agenda] ${eventos.length} eventos de Turismo Levante Almeriense`);
    return agenda;
  } catch (error) {
    console.error('[agenda] No se pudo leer la fuente:', (error as Error).message);

    /*
      Si la fuente falla, se sirve lo último que hubo aunque esté caducado. Una
      agenda de ayer es infinitamente mejor que una página de error: los
      eventos de la semana que viene siguen siendo los mismos.
    */
    if (memoria) {
      // Un minuto sin volver a llamar a la fuente caída: antes cada visita lo intentaba otra vez.
      memoria.caduca = Date.now() + PAUSA_TRAS_FALLO_MS;
      return { ...memoria.agenda, falloOrigen: true };
    }

    sinIntentarHasta = Date.now() + PAUSA_TRAS_FALLO_MS;
    return agendaVacia();
  }
}

/**
 * Lo que ya ha empezado y sigue abierto, aparte de lo que empieza hoy o después.
 *
 * Una temporada de teatro que arrancó en octubre no puede ir al bloque de
 * octubre: ese mes ya no se pinta. Va arriba, en «Ya en marcha», ordenada por
 * el día en que acaba, que es lo que le importa a quien aún no ha ido.
 */
export function repartirAgenda(eventos: Evento[], hoy: string): { enMarcha: Evento[]; proximos: Evento[] } {
  const enMarcha = eventos
    .filter((e) => e.dia < hoy && (e.diaFin ?? e.dia) >= hoy)
    .sort((a, b) => (a.diaFin ?? a.dia).localeCompare(b.diaFin ?? b.dia));
  const proximos = eventos.filter((e) => e.dia >= hoy);
  return { enMarcha, proximos };
}

/**
 * «2026-12-18T18:00:00+01:00»: el día y la hora del evento con la zona de
 * Madrid de ESE día. Antes iba siempre «+02:00», y en invierno los datos para
 * los buscadores decían una hora más tarde de la real.
 */
export function fechaConZona(dia: string, hora: string | null): string {
  if (!hora) return dia;
  const [a, m, d] = dia.split('-').map(Number);
  const [h, min] = hora.split(':').map(Number);
  // Se prueba con +01:00: si a esa hora Madrid va en verano, la zona es +02:00.
  const instante = new Date(Date.UTC(a, m - 1, d, h - 1, min));
  const nombre = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', timeZoneName: 'shortOffset' })
    .formatToParts(instante)
    .find((parte) => parte.type === 'timeZoneName')?.value;
  const zona = nombre === 'GMT+2' ? '+02:00' : '+01:00';
  return `${dia}T${hora}:00${zona}`;
}

/* ------------------------------------------------------------------ */

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const MES_CORTO = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

export function nombreMes(mes: number): string {
  return MESES[mes - 1] ?? '';
}

export function mesCorto(dia: string): string {
  return MES_CORTO[Number(dia.slice(5, 7)) - 1] ?? '';
}

export function numeroDia(dia: string): string {
  return String(Number(dia.slice(8, 10)));
}

/** Día de la semana, con el lunes como 0, sin pasar por zonas horarias. */
export function diaSemana(dia: string): number {
  const [a, m, d] = dia.split('-').map(Number);
  // Date.UTC evita que la zona del servidor desplace el día.
  return (new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7;
}

export function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** Agrupa por mes, conservando el orden. */
export function porMeses(eventos: Evento[]): Array<{
  clave: string;
  anio: number;
  mes: number;
  eventos: Evento[];
}> {
  const mapa = new Map<string, Evento[]>();
  for (const evento of eventos) {
    const clave = evento.dia.slice(0, 7);
    const lista = mapa.get(clave);
    if (lista) lista.push(evento);
    else mapa.set(clave, [evento]);
  }

  return [...mapa.entries()].map(([clave, lista]) => ({
    clave,
    anio: Number(clave.slice(0, 4)),
    mes: Number(clave.slice(5, 7)),
    eventos: lista,
  }));
}
