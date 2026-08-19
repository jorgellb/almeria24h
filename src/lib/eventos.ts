/**
 * Agenda del Levante Almeriense.
 *
 * Los eventos salen de Turismo Levante Almeriense, que publica con The Events
 * Calendar sobre WordPress. Ese plugin expone una API propia, así que no hay
 * que raspar HTML: se pide la lista ya estructurada y se traduce a lo que
 * necesita la página. Si mañana rediseñan su web, esto sigue funcionando.
 */

const ORIGEN = 'https://www.turismolevantealmeriense.es';
const API = `${ORIGEN}/wp-json/tribe/events/v1/events`;

/** Cuánto se reutiliza la respuesta antes de volver a preguntar. */
const FRESCURA_MS = 15 * 60 * 1000;

export interface Evento {
  id: string;
  titulo: string;
  /** Ficha en el medio de origen. La agenda enlaza allí, no la copia. */
  url: string;
  imagen: string | null;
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

function limpiar(html: unknown): string | null {
  if (typeof html !== 'string') return null;
  const texto = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#8217;|&#039;|&rsquo;/g, '’')
    .replace(/&laquo;|&#171;/g, '«')
    .replace(/&raquo;|&#187;/g, '»')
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

function aEvento(crudo: any): Evento | null {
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
    dia: inicio.dia,
    hora: crudo.all_day ? null : inicio.hora,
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

  enCurso ??= pedirALaFuente().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Petición en vuelo, para que varias visitas a la vez no se dupliquen. */
let enCurso: Promise<Agenda> | null = null;

async function pedirALaFuente(): Promise<Agenda> {
  try {
    /*
      La API pagina de 10 en 10 por defecto. Con 50 caben todos los eventos
      vivos de una comarca con holgura, y si algún día no cupieran, el propio
      `total` lo diría en el registro.
    */
    const respuesta = await fetch(`${API}?per_page=50&status=publish`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Almeria24h/1.0' },
      signal: AbortSignal.timeout(12_000),
    });

    if (!respuesta.ok) throw new Error(`la fuente respondió ${respuesta.status}`);

    const datos = await respuesta.json();
    const eventos = (Array.isArray(datos.events) ? datos.events : [])
      .map(aEvento)
      .filter((e: Evento | null): e is Evento => e !== null)
      // Lo pasado no interesa: se corta por el día de hoy en hora española.
      .filter((e: Evento) => (e.diaFin ?? e.dia) >= hoyEnEspana())
      .sort((a: Evento, b: Evento) => (a.dia + (a.hora ?? '')).localeCompare(b.dia + (b.hora ?? '')));

    if (datos.total > 50) {
      console.warn(`[agenda] La fuente tiene ${datos.total} eventos y sólo se piden 50.`);
    }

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
    if (memoria) return { ...memoria.agenda, falloOrigen: true };

    return {
      eventos: [],
      municipios: [],
      actualizado: new Date().toISOString(),
      falloOrigen: true,
    };
  }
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
