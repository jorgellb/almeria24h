/**
 * Las páginas «El tiempo en <pueblo>» (src/pages/tiempo/[pueblo].astro, 21-dic).
 *
 * POR QUÉ. /tiempo salía en Google para «tiempo» (4.127 impresiones en tres meses, en la
 * posición 9) y casi nadie pulsaba: era UNA página para catorce pueblos y su predicción la
 * pintaba el navegador, así que en el HTML solo había «Consultando el cielo de la comarca…».
 * Las búsquedas de verdad son de un pueblo («el tiempo en vera playa», «tiempo cuevas del
 * almanzora»). Cada pueblo del mapa tiene ahora su página, con la predicción escrita en el
 * HTML: la hora en curso, las próximas horas y los próximos días.
 *
 * Son los catorce del mapa del tiempo (src/data/levante.ts), no los de las secciones de
 * noticias: Sorbas y Taberno están en el mapa y no tienen sección; Arboleas y Zurgena tienen
 * sección y no están en el mapa.
 *
 * Aquí solo las cuentas y los textos, sin pedir nada a nadie, para poder probarlos.
 */
import { MUNICIPIOS_LEVANTE } from '../data/levante.ts';
import { PUEBLOS } from '../data/categorias.ts';
import { fuerzaViento, vientoLocal } from './cielo.ts';
import { ANCHO_MAXIMO, anchoDeTitulo, MARCA } from './seo/metadatos.ts';
import { slugDelPueblo } from './tiempoRutas.ts';

export interface PuebloDelTiempo {
  slug: string;
  /** Código del INE: el de la predicción. */
  codigo: string;
  nombre: string;
  /** Su sección de noticias, o null si no la tiene. */
  noticias: string | null;
}

const CON_NOTICIAS = new Set(PUEBLOS.map((p) => p.slug));

export const PUEBLOS_DEL_TIEMPO: PuebloDelTiempo[] = MUNICIPIOS_LEVANTE.map((m) => {
  const slug = slugDelPueblo(m.nombre);
  return { slug, codigo: m.codigo, nombre: m.nombre, noticias: CON_NOTICIAS.has(slug) ? `/seccion/${slug}` : null };
}).sort((a, b) => a.slug.localeCompare(b.slug, 'es'));

const POR_SLUG = new Map(PUEBLOS_DEL_TIEMPO.map((p) => [p.slug, p]));

export function puebloDelTiempo(slug: string): PuebloDelTiempo | undefined {
  return POR_SLUG.get(slug);
}

/**
 * «El tiempo en Vera por horas | Actualidad Almanzora», como se busca («el tiempo en
 * garrucha por horas»). Sin la marca si no cabe en el resultado de Google (Cuevas del Almanzora).
 */
export function tituloDelTiempo(nombre: string): string {
  const propio = `El tiempo en ${nombre} por horas`;
  const conMarca = `${propio} | ${MARCA}`;
  return anchoDeTitulo(conMarca) <= ANCHO_MAXIMO ? conMarca : propio;
}

export function descripcionDelTiempo(nombre: string): string {
  return `Previsión del tiempo en ${nombre} (Almería) por horas y para los próximos días: temperatura, cielo, lluvia y viento.`;
}

const RELOJ = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' });
const DIA_SEMANA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', timeZone: 'Europe/Madrid' });

/** «08:00», en la hora de Madrid. MET habla en UTC. */
export function horaLocal(iso: string): string {
  return RELOJ.format(new Date(iso));
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/* Las fechas de MET son días («2026-12-23»): a mediodía UTC caen en ese día en Madrid. */
const aMediodia = (fecha: string) => Date.parse(`${fecha}T12:00:00Z`);

/** «Hoy», «Mañana» o «Miércoles 23». */
export function nombreDelDia(fecha: string, hoy: string): string {
  const dias = Math.round((aMediodia(fecha) - aMediodia(hoy)) / 86_400_000);
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  return mayuscula(DIA_SEMANA.format(new Date(aMediodia(fecha))));
}

const decimal = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** Como en la ficha del mapa: «Sin lluvia», «0,4 l/m²» o «—» si no se sabe. */
export function textoLluvia(mm: number | null | undefined): string {
  return mm == null ? '—' : mm === 0 ? 'Sin lluvia' : `${decimal(mm)} l/m²`;
}

/**
 * «Flojo de levante, 12 km/h»: la fuerza y el viento de esta costa, como en los partes
 * («viento flojo de levante»). Así la fuerza concuerda siempre con «viento»: con el nombre
 * delante saldría «tramontana moderado».
 */
export function textoViento(kmh: number | null | undefined, grados: number | null | undefined): string {
  if (kmh == null) return '—';
  if (kmh < 5) return 'En calma';
  const local = vientoLocal(grados);
  return local ? `${mayuscula(fuerzaViento(kmh))} de ${local.nombre}, ${kmh} km/h` : `${kmh} km/h`;
}

/** «Poco nuboso, con máxima de 18 °C y mínima de 9 °C. Sin lluvia prevista.», con lo que haya. */
export function fraseDelDia(d: {
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  lluviaMm?: number | null;
}): string {
  const temperaturas =
    d.maxima != null && d.minima != null
      ? `máxima de ${d.maxima} °C y mínima de ${d.minima} °C`
      : d.maxima != null
        ? `máxima de ${d.maxima} °C`
        : d.minima != null
          ? `mínima de ${d.minima} °C`
          : '';
  let frase = d.cielo
    ? temperaturas
      ? `${d.cielo}, con ${temperaturas}.`
      : `${d.cielo}.`
    : temperaturas
      ? `${mayuscula(temperaturas)}.`
      : '';
  if (frase && d.lluviaMm != null) {
    frase += d.lluviaMm === 0 ? ' Sin lluvia prevista.' : ` Se esperan ${decimal(d.lluviaMm)} l/m².`;
  }
  return frase;
}
