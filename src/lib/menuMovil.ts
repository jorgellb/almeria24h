/**
 * El menú del móvil «En antena» (propuesta C, elegida por Jorge el 19-dic): lo que
 * se puede calcular sin pantalla.
 *
 * Arriba van las secciones del archivo, en botones grandes; abajo, en tres
 * casillas, lo que no es sección (Agenda, Tiempo, Informativos), cada una con su
 * dato del día: el próximo acto, los grados de ahora y el último informativo.
 */

/** Lo justo de una entrada del menú para repartirla. */
interface ConDireccion {
  href: string;
}

/**
 * Secciones arriba, el resto abajo, cada grupo en el orden del gestor.
 *
 * Se reparte por la dirección y no por una lista de nombres: si mañana el panel
 * añade al menú otra página que no sea sección, cae sola en las casillas.
 */
export function repartirMenu<T extends ConDireccion>(entradas: T[]): { secciones: T[]; servicios: T[] } {
  const esSeccion = (e: T) => e.href.startsWith('/seccion/');
  const secciones = entradas.filter(esSeccion);
  const servicios = entradas.filter((e) => !esSeccion(e));
  /*
    Las secciones van de dos en dos: con un número impar queda un hueco al lado
    de la última. Lo cierra la Agenda (22-dic, al salir Actividades del menú):
    actos, ferias y conciertos son lo más parecido a una sección, y en escritorio
    va justo detrás de Opinión. Tiempo e Informativos se quedan abajo, que su
    casilla es para el dato del día. Con secciones pares, la Agenda vuelve a la
    suya sola.
  */
  const agenda = servicios.find((e) => e.href.startsWith('/agenda'));
  if (secciones.length % 2 === 1 && agenda) {
    return { secciones: [...secciones, agenda], servicios: servicios.filter((e) => e !== agenda) };
  }
  return { secciones, servicios };
}

/** «OPINIÓN» → «Opinión». El gestor guarda los nombres en mayúsculas para la barra. */
export function capitalizar(texto: string): string {
  const minusculas = texto.toLocaleLowerCase('es');
  return minusculas.charAt(0).toLocaleUpperCase('es') + minusculas.slice(1);
}

/** El dato de las casillas que no está en la cabecera. Cada uno, null si no hay. */
export interface ResumenMenu {
  agenda: { dia: string; hora: string | null } | null;
  informativo: { publicadoEn: string } | null;
}

/**
 * El próximo acto de la agenda y el último informativo.
 *
 * El próximo acto es el primero que EMPIEZA desde hoy («YYYY-MM-DD» de Almería),
 * por día y hora; los que duran todo el día van antes que los de hora. Lo que ya
 * estaba en marcha no cuenta: «Mercado Navideño, desde el día 5» no es lo que
 * viene. Del podcast solo vale el informativo: la última emisión puede ser la
 * agenda cultural.
 */
export function resumenParaMenu(
  eventos: { dia: string; hora: string | null }[],
  episodios: { tipo: string; publicadoEn: string | null }[],
  hoy: string
): ResumenMenu {
  const proximo = eventos
    .filter((e) => e.dia >= hoy)
    .sort((a, b) => a.dia.localeCompare(b.dia) || (a.hora ?? '').localeCompare(b.hora ?? ''))[0];
  const informativo = episodios
    .filter((e): e is { tipo: string; publicadoEn: string } => e.tipo === 'informativo' && !!e.publicadoEn)
    .sort((a, b) => Date.parse(b.publicadoEn) - Date.parse(a.publicadoEn))[0];
  return {
    agenda: proximo ? { dia: proximo.dia, hora: proximo.hora } : null,
    informativo: informativo ? { publicadoEn: informativo.publicadoEn } : null,
  };
}

/* Las abreviaturas de siempre, y no las de Intl: según la versión, «dic» o «dic.». */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** «2026-12-20» → «20 dic». */
function diaCorto(dia: string): string {
  const [, mes, numero] = dia.split('-').map(Number);
  return `${numero} ${MESES[mes - 1]}`;
}

/**
 * «20 dic · 20:00», o «Hoy · 20:00». Una fecha, nunca «dentro de 3 horas»: la
 * hora de un acto es la que pone el cartel.
 */
export function detalleAgenda(acto: { dia: string; hora: string | null }, hoy: string): string {
  const cuando = acto.dia === hoy ? 'Hoy' : diaCorto(acto.dia);
  return acto.hora ? `${cuando} · ${acto.hora}` : cuando;
}

/** «YYYY-MM-DD» del día en Almería, que no es el de UTC entre las 22 o 23 h y medianoche. */
export function diaEnAlmeria(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
}

/** «Del 18 dic»: el día del informativo en Almería, que es el que dice su título. */
export function detalleInformativo(publicadoEn: string): string | null {
  const instante = new Date(publicadoEn);
  if (Number.isNaN(instante.getTime())) return null;
  return `Del ${diaCorto(diaEnAlmeria(instante))}`;
}

/** «Vera 20°»: los grados de ahora o, si la predicción aún no tiene la hora en curso, la máxima. */
export function detalleTiempo(
  tiempo: { municipio: string; maxima: number | null; ahora?: { temperatura: number | null } | null } | null
): string | null {
  if (!tiempo) return null;
  const grados = tiempo.ahora?.temperatura ?? tiempo.maxima;
  return grados == null ? null : `${tiempo.municipio} ${Math.round(grados)}°`;
}
