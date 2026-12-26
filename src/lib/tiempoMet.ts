import { antesDe } from './antesDe.ts';
import type { Ahora, DiaTiempo, Hora, IconoTiempo, Tiempo } from './tiempo';

/**
 * La predicción del Levante, de MET Norway (el instituto meteorológico noruego).
 *
 * POR QUÉ MET Y NO OPEN-METEO. Open-Meteo, que se usó desde agosto, reparte su
 * cupo gratuito POR DIRECCIÓN IP: diez mil llamadas al día entre todas las
 * aplicaciones que salen a internet desde el mismo servidor. En galeon hay
 * otra aplicación que también lo usa, y el 15 de diciembre agotó el cupo a las
 * once de la mañana: desde ahí, «Daily API request limit exceeded» y el mapa y
 * la cabecera en blanco el resto del día. Lo que gaste otra aplicación no se
 * puede controlar desde aquí.
 *
 * MET no tiene cupo diario: pide que cada aplicación se identifique por su
 * nombre, que no pase de veinte peticiones por segundo y que no vuelva a pedir
 * un punto antes de la hora que marca su cabecera `Expires`, preguntando luego
 * «¿ha cambiado?» con `If-Modified-Since`. Son catorce peticiones cada media
 * hora, como mucho; casi todas se contestan con un 304 vacío.
 *
 * Y trae lo que el mapa ya tenía previsto enseñar y Open-Meteo no daba:
 * humedad, sensación térmica e índice ultravioleta. Lo que no trae es la
 * PROBABILIDAD de lluvia; trae los litros previstos, que es lo que se enseña.
 *
 * Licencia: CC BY 4.0. Hay que citar a MET Norway donde se enseñen los datos.
 *
 * AEMET, que sería lo oficial, necesita una clave que caduca (la de la web
 * caducó) y va en dos pasos con un cupo por minuto: no sirve para esto sin
 * una cola de fondo. El historial de `tiempo.ts` guarda cómo se hizo.
 */

const API = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';

/** Días que se resumen: hoy y cuatro más. */
const DIAS = 5;

/** Aunque `Expires` diga menos, no se pregunta más a menudo que esto. */
const VIGENCIA_MINIMA_MS = 15 * 60_000;
/** Si no viene `Expires`, lo que dura una predicción. */
const VIGENCIA_SIN_CABECERA_MS = 30 * 60_000;
/** Tras un fallo, el descanso antes de volver a pedir ese punto. */
const DESCANSO_FALLO_MS = 5 * 60_000;
/** Tras un 429 o un 403 (MET dice que hay que bajar el ritmo), más largo. */
const DESCANSO_FRENO_MS = 30 * 60_000;
/** Peticiones a la vez: MET admite veinte por segundo; con cuatro sobra. */
const A_LA_VEZ = 4;
/** Ocho segundos de tope por petición. */
const TOPE_MS = 8_000;

/* ------------------------------------------------------------------ */
/* La serie de MET                                                      */
/* ------------------------------------------------------------------ */

interface Periodo {
  summary?: { symbol_code?: string };
  details?: { precipitation_amount?: number; air_temperature_max?: number; air_temperature_min?: number };
}

export interface PuntoMet {
  time: string;
  data: {
    instant: {
      details: {
        air_temperature?: number;
        apparent_air_temperature?: number;
        relative_humidity?: number;
        wind_speed?: number;
        wind_from_direction?: number;
        ultraviolet_index_clear_sky?: number;
      };
    };
    next_1_hours?: Periodo;
    next_6_hours?: Periodo;
    next_12_hours?: Periodo;
  };
}

const MADRID = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Día y hora de Madrid de un instante. MET habla en UTC. */
function enMadrid(instante: number): { dia: string; hora: number } {
  const partes = Object.fromEntries(MADRID.formatToParts(new Date(instante)).map((p) => [p.type, p.value]));
  return { dia: `${partes.year}-${partes.month}-${partes.day}`, hora: Number(partes.hour) };
}

/** «YYYY-MM-DD» de Madrid. Las 23:00 UTC de diciembre ya son el día siguiente. */
export function diaLocal(iso: string): string {
  return enMadrid(Date.parse(iso)).dia;
}

/* ------------------------------------------------------------------ */
/* Los símbolos                                                         */
/* ------------------------------------------------------------------ */

/*
  Los símbolos de MET, sin el «_day» / «_night» del final. La gravedad sirve
  para elegir el cielo del día: la tormenta pesa más que la lluvia, la lluvia
  más que la niebla y la niebla más que las nubes. De 5 en adelante, cae algo.
*/
const SIMBOLOS: Record<string, { cielo: string; icono: IconoTiempo; gravedad: number }> = {
  clearsky: { cielo: 'Despejado', icono: 'sol', gravedad: 0 },
  fair: { cielo: 'Poco nuboso', icono: 'sol', gravedad: 1 },
  partlycloudy: { cielo: 'Parcialmente nuboso', icono: 'nubes', gravedad: 2 },
  cloudy: { cielo: 'Nuboso', icono: 'nubes', gravedad: 3 },
  fog: { cielo: 'Niebla', icono: 'niebla', gravedad: 4 },
  lightrainshowers: { cielo: 'Chubascos débiles', icono: 'lluvia', gravedad: 5 },
  lightrain: { cielo: 'Lluvia débil', icono: 'lluvia', gravedad: 6 },
  rainshowers: { cielo: 'Chubascos', icono: 'lluvia', gravedad: 7 },
  rain: { cielo: 'Lluvia', icono: 'lluvia', gravedad: 8 },
  heavyrainshowers: { cielo: 'Chubascos fuertes', icono: 'lluvia', gravedad: 9 },
  heavyrain: { cielo: 'Lluvia fuerte', icono: 'lluvia', gravedad: 10 },
  lightsleetshowers: { cielo: 'Chubascos de aguanieve', icono: 'nieve', gravedad: 11 },
  lightsleet: { cielo: 'Aguanieve débil', icono: 'nieve', gravedad: 11 },
  sleetshowers: { cielo: 'Chubascos de aguanieve', icono: 'nieve', gravedad: 12 },
  sleet: { cielo: 'Aguanieve', icono: 'nieve', gravedad: 12 },
  heavysleetshowers: { cielo: 'Chubascos de aguanieve fuertes', icono: 'nieve', gravedad: 13 },
  heavysleet: { cielo: 'Aguanieve fuerte', icono: 'nieve', gravedad: 13 },
  lightsnowshowers: { cielo: 'Chubascos de nieve débiles', icono: 'nieve', gravedad: 14 },
  lightsnow: { cielo: 'Nieve débil', icono: 'nieve', gravedad: 14 },
  snowshowers: { cielo: 'Chubascos de nieve', icono: 'nieve', gravedad: 15 },
  snow: { cielo: 'Nieve', icono: 'nieve', gravedad: 15 },
  heavysnowshowers: { cielo: 'Chubascos de nieve fuertes', icono: 'nieve', gravedad: 16 },
  heavysnow: { cielo: 'Nieve intensa', icono: 'nieve', gravedad: 16 },
};

/** Las variantes con tormenta: «rainandthunder», «lightssnowshowersandthunder»… */
const TORMENTA = /andthunder$/;

export function traducirSimbolo(codigo: string | undefined | null): {
  cielo: string | null;
  icono: IconoTiempo;
  gravedad: number;
} {
  const base = String(codigo ?? '').replace(/_(day|night|polartwilight)$/, '');
  if (TORMENTA.test(base)) {
    const sin = SIMBOLOS[base.replace(TORMENTA, '')];
    const nieve = sin?.icono === 'nieve';
    return { cielo: nieve ? 'Nieve con tormenta' : 'Lluvia con tormenta', icono: 'tormenta', gravedad: 20 + (sin?.gravedad ?? 0) };
  }
  // Un símbolo desconocido no se inventa: sin texto y con nubes, lo menos comprometido.
  return SIMBOLOS[base] ?? { cielo: null, icono: 'nubes', gravedad: 2.5 };
}

/* ------------------------------------------------------------------ */
/* Resumen por días                                                     */
/* ------------------------------------------------------------------ */

export interface ResumenDia {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  sensacionMax: number | null;
  sensacionMin: number | null;
  humedadMax: number | null;
  humedadMin: number | null;
  uvMax: number | null;
  /** Litros por metro cuadrado previstos en el día, con un decimal. */
  lluviaMm: number | null;
  vientoKmh: number | null;
  vientoDireccion: string | null;
  vientoGrados: number | null;
  cielo: string | null;
  icono: IconoTiempo;
  /** El símbolo de MET del cielo elegido, sin «_day»/«_night». */
  simbolo: string | null;
  gravedad: number;
}

const RUMBOS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const rumbo = (grados: number | undefined) =>
  grados === undefined || !Number.isFinite(grados) ? null : RUMBOS[Math.round(grados / 45) % 8];

const entero = (n: number | null) => (n === null ? null : Math.round(n));
const mayor = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));
const menor = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));
const numero = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);

interface Acumulado {
  maxima: number | null;
  minima: number | null;
  sensacionMax: number | null;
  sensacionMin: number | null;
  humedadMax: number | null;
  humedadMin: number | null;
  uvMax: number | null;
  lluvia: number;
  conLluvia: boolean;
  viento: number | null;
  vientoDe: number | undefined;
  cielos: Array<{ simbolo: string; deDia: boolean }>;
}

const vacio = (): Acumulado => ({
  maxima: null, minima: null, sensacionMax: null, sensacionMin: null, humedadMax: null, humedadMin: null,
  uvMax: null, lluvia: 0, conLluvia: false, viento: null, vientoDe: undefined, cielos: [],
});

/** Horas «de luz» a efectos del cielo del día, en hora de Madrid. */
const deDia = (hora: number) => hora >= 8 && hora <= 19;

/**
 * El cielo de un día.
 *
 * Si en algún momento llueve, nieva o hay tormenta, eso es lo que se enseña, y
 * lo más fuerte: quien mira el mapa quiere saber si sacar el paraguas. Si no
 * cae nada, el cielo que más se repite en las horas de luz —la niebla de las
 * cuatro de la madrugada no hace de un día soleado un día de niebla—, y a
 * igualdad, el más cubierto.
 */
function cieloDelDia(cielos: Acumulado['cielos']) {
  const traducidos = cielos.map((c) => ({ ...traducirSimbolo(c.simbolo), deDia: c.deDia, base: c.simbolo.replace(/_(day|night|polartwilight)$/, '') }));
  if (traducidos.length === 0) return { cielo: null, icono: 'nubes' as IconoTiempo, gravedad: 2.5 };

  const cae = traducidos.filter((t) => t.gravedad >= 5);
  if (cae.length > 0) return cae.reduce((a, b) => (b.gravedad > a.gravedad ? b : a));

  const candidatos = traducidos.some((t) => t.deDia) ? traducidos.filter((t) => t.deDia) : traducidos;
  const cuenta = new Map<string, number>();
  for (const c of candidatos) cuenta.set(c.base, (cuenta.get(c.base) ?? 0) + 1);
  return candidatos.reduce((a, b) => {
    const ca = cuenta.get(a.base) ?? 0;
    const cb = cuenta.get(b.base) ?? 0;
    return cb > ca || (cb === ca && b.gravedad > a.gravedad) ? b : a;
  });
}

/**
 * Resume la serie de MET en días de Madrid, empezando por `hoy`.
 *
 * MET da un punto por hora los dos o tres primeros días y luego uno cada seis
 * horas. En la parte horaria cada punto trae su hora siguiente (`next_1_hours`);
 * en la otra, sus seis horas (`next_6_hours`) con la máxima y la mínima de ese
 * tramo. Cada tramo cuenta para el día de Madrid en que EMPIEZA.
 */
export function resumirDias(serie: PuntoMet[], hoy: string, dias = DIAS): ResumenDia[] {
  const porDia = new Map<string, Acumulado>();

  for (const punto of serie) {
    const instante = Date.parse(punto.time);
    if (!Number.isFinite(instante)) continue;
    const { dia, hora } = enMadrid(instante);
    if (dia < hoy) continue;

    let a = porDia.get(dia);
    if (!a) porDia.set(dia, (a = vacio()));

    const ahora = punto.data?.instant?.details ?? {};
    const t = numero(ahora.air_temperature);
    a.maxima = mayor(a.maxima, t);
    a.minima = menor(a.minima, t);
    const s = numero(ahora.apparent_air_temperature);
    a.sensacionMax = mayor(a.sensacionMax, s);
    a.sensacionMin = menor(a.sensacionMin, s);
    const h = numero(ahora.relative_humidity);
    a.humedadMax = mayor(a.humedadMax, h);
    a.humedadMin = menor(a.humedadMin, h);
    a.uvMax = mayor(a.uvMax, numero(ahora.ultraviolet_index_clear_sky));
    const v = numero(ahora.wind_speed);
    if (v !== null && (a.viento === null || v > a.viento)) {
      a.viento = v;
      a.vientoDe = numero(ahora.wind_from_direction) ?? undefined;
    }

    const unaHora = punto.data?.next_1_hours;
    const seisHoras = punto.data?.next_6_hours;
    if (unaHora) {
      const mm = numero(unaHora.details?.precipitation_amount);
      if (mm !== null) {
        a.lluvia += mm;
        a.conLluvia = true;
      }
      if (unaHora.summary?.symbol_code) a.cielos.push({ simbolo: unaHora.summary.symbol_code, deDia: deDia(hora) });
    } else if (seisHoras) {
      const mm = numero(seisHoras.details?.precipitation_amount);
      if (mm !== null) {
        a.lluvia += mm;
        a.conLluvia = true;
      }
      a.maxima = mayor(a.maxima, numero(seisHoras.details?.air_temperature_max));
      a.minima = menor(a.minima, numero(seisHoras.details?.air_temperature_min));
      // Un tramo de seis horas es «de día» si su mitad cae en horas de luz.
      if (seisHoras.summary?.symbol_code) {
        a.cielos.push({ simbolo: seisHoras.summary.symbol_code, deDia: deDia(enMadrid(instante + 3 * 3600_000).hora) });
      }
    }
  }

  return [...porDia.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .slice(0, dias)
    .map(([fecha, a]) => {
      const cielo = cieloDelDia(a.cielos);
      return {
        fecha,
        maxima: entero(a.maxima),
        minima: entero(a.minima),
        sensacionMax: entero(a.sensacionMax),
        sensacionMin: entero(a.sensacionMin),
        humedadMax: entero(a.humedadMax),
        humedadMin: entero(a.humedadMin),
        uvMax: entero(a.uvMax),
        lluviaMm: a.conLluvia ? Math.round(a.lluvia * 10) / 10 : null,
        vientoKmh: a.viento === null ? null : Math.round(a.viento * 3.6),
        vientoDireccion: rumbo(a.vientoDe),
        vientoGrados: a.vientoDe === undefined ? null : Math.round(a.vientoDe),
        cielo: cielo.cielo,
        icono: cielo.icono,
        simbolo: 'base' in cielo ? cielo.base : null,
        gravedad: cielo.gravedad,
      };
    });
}

/**
 * Hoy, con lo que ya pasó.
 *
 * MET empieza su serie en la hora en curso: a las nueve de la noche, «hoy»
 * serían las tres horas que quedan, y la máxima del día saldría en 11 grados.
 * Por eso se guarda lo que se vio antes del mismo día y se funde: la máxima
 * es la mayor de las dos, la mínima la menor, y el cielo el más fuerte.
 */
export function fundirHoy(nuevo: ResumenDia, anterior: ResumenDia | undefined): ResumenDia {
  if (!anterior || anterior.fecha !== nuevo.fecha) return nuevo;
  const cielo = anterior.gravedad > nuevo.gravedad ? anterior : nuevo;
  const viento = (anterior.vientoKmh ?? -1) > (nuevo.vientoKmh ?? -1) ? anterior : nuevo;
  return {
    ...nuevo,
    maxima: mayor(nuevo.maxima, anterior.maxima),
    minima: menor(nuevo.minima, anterior.minima),
    sensacionMax: mayor(nuevo.sensacionMax, anterior.sensacionMax),
    sensacionMin: menor(nuevo.sensacionMin, anterior.sensacionMin),
    humedadMax: mayor(nuevo.humedadMax, anterior.humedadMax),
    humedadMin: menor(nuevo.humedadMin, anterior.humedadMin),
    uvMax: mayor(nuevo.uvMax, anterior.uvMax),
    lluviaMm: mayor(nuevo.lluviaMm, anterior.lluviaMm),
    vientoKmh: viento.vientoKmh,
    vientoDireccion: viento.vientoDireccion,
    vientoGrados: viento.vientoGrados,
    cielo: cielo.cielo,
    icono: cielo.icono,
    simbolo: cielo.simbolo,
    gravedad: cielo.gravedad,
  };
}

const sinSufijo = (codigo: string) => codigo.replace(/_(day|night|polartwilight)$/, '');
const kmh = (ms: number | null) => (ms === null ? null : Math.round(ms * 3.6));

/**
 * El tiempo de ahora: el punto de la hora en curso, que es el último que ya
 * ha empezado. Antes de que empiece la serie, el primero.
 */
export function resumirAhora(serie: PuntoMet[], ahora: number): Ahora | null {
  if (serie.length === 0) return null;
  let punto = serie[0];
  for (const p of serie) {
    if (Date.parse(p.time) > ahora) break;
    punto = p;
  }
  const d = punto.data?.instant?.details ?? {};
  const codigo = punto.data?.next_1_hours?.summary?.symbol_code ?? punto.data?.next_6_hours?.summary?.symbol_code ?? null;
  const { cielo, icono } = traducirSimbolo(codigo);
  return {
    temperatura: entero(numero(d.air_temperature)),
    sensacion: entero(numero(d.apparent_air_temperature)),
    humedad: entero(numero(d.relative_humidity)),
    vientoKmh: kmh(numero(d.wind_speed)),
    vientoGrados: entero(numero(d.wind_from_direction)),
    simbolo: codigo ? sinSufijo(codigo) : null,
    noche: (codigo ?? '').endsWith('_night'),
    cielo,
    icono,
  };
}

/**
 * Las próximas horas, de una en una desde la de ahora. Sólo mientras MET da
 * puntos horarios: donde pasa a darlos de seis en seis, se acaba, porque
 * repartir seis horas en seis puntos sería inventarse cinco.
 */
export function resumirHoras(serie: PuntoMet[], ahora: number, cuantas = 24): Hora[] {
  const desde = ahora - (ahora % 3600_000);
  const horas: Hora[] = [];
  for (const p of serie) {
    if (Date.parse(p.time) < desde) continue;
    const unaHora = p.data?.next_1_hours;
    if (!unaHora) break;
    const d = p.data?.instant?.details ?? {};
    const codigo = unaHora.summary?.symbol_code ?? null;
    const mm = numero(unaHora.details?.precipitation_amount);
    horas.push({
      hora: p.time,
      temperatura: entero(numero(d.air_temperature)),
      simbolo: codigo ? sinSufijo(codigo) : null,
      noche: (codigo ?? '').endsWith('_night'),
      lluviaMm: mm === null ? null : Math.round(mm * 10) / 10,
      vientoKmh: kmh(numero(d.wind_speed)),
      vientoGrados: entero(numero(d.wind_from_direction)),
    });
    if (horas.length === cuantas) break;
  }
  return horas;
}

/* ------------------------------------------------------------------ */
/* Cómo se pide                                                         */
/* ------------------------------------------------------------------ */

export interface PuntoDelMapa {
  codigo: string;
  nombre: string;
  lat: number;
  lon: number;
}

interface Estado {
  serie: PuntoMet[] | null;
  modificado: string | null;
  /** No se vuelve a pedir antes de este instante. */
  noAntes: number;
  actualizado: string | null;
  hoy?: ResumenDia;
}

interface Opciones {
  municipios: PuntoDelMapa[];
  /** Cómo se identifica la web ante MET: nombre y dirección. Lo exige MET. */
  agente: string;
  pedir?: typeof fetch;
  ahora?: () => number;
  /** Lo que espera una página cuando aún no hay nada guardado. */
  esperaMs?: number;
}

/**
 * La predicción de un conjunto de municipios, sin hacer esperar a nadie.
 *
 * Sólo se espera a MET cuando no hay nada que enseñar (al arrancar la web). Si
 * hay algo, aunque esté caducado, se responde con eso al momento y la
 * actualización sigue por detrás para el siguiente. Un municipio que falla se
 * queda con lo último que tuvo y no se vuelve a pedir hasta pasado un rato.
 */
export function crearPrevision({ municipios, agente, pedir = fetch, ahora = Date.now, esperaMs = 4000 }: Opciones) {
  const estados = new Map<string, Estado>(
    municipios.map((m) => [m.codigo, { serie: null, modificado: null, noAntes: 0, actualizado: null }])
  );
  let enCurso: Promise<void> | null = null;

  async function pedirUno(m: PuntoDelMapa, estado: Estado): Promise<void> {
    // MET pide como mucho cuatro decimales: más no dan más precisión y le rompen la caché.
    const url = `${API}?lat=${Number(m.lat.toFixed(4))}&lon=${Number(m.lon.toFixed(4))}`;
    const cabeceras: Record<string, string> = { 'User-Agent': agente, Accept: 'application/json' };
    if (estado.serie && estado.modificado) cabeceras['If-Modified-Since'] = estado.modificado;

    try {
      const r = await pedir(url, { headers: cabeceras, signal: AbortSignal.timeout(TOPE_MS) });
      if (r.status === 304 && estado.serie) {
        estado.noAntes = vigencia(r.headers.get('expires'));
        estado.actualizado = new Date(ahora()).toISOString();
        return;
      }
      if (!r.ok) {
        estado.noAntes = ahora() + (r.status === 429 || r.status === 403 ? DESCANSO_FRENO_MS : DESCANSO_FALLO_MS);
        console.error('[tiempo] MET respondió %d para %s', r.status, m.nombre);
        return;
      }
      const cuerpo = (await r.json()) as { properties?: { timeseries?: PuntoMet[] } };
      const serie = cuerpo?.properties?.timeseries;
      if (!Array.isArray(serie) || serie.length === 0) throw new Error('respuesta sin serie');
      estado.serie = serie;
      estado.modificado = r.headers.get('last-modified');
      estado.noAntes = vigencia(r.headers.get('expires'));
      estado.actualizado = new Date(ahora()).toISOString();
    } catch (error) {
      estado.noAntes = ahora() + DESCANSO_FALLO_MS;
      console.error('[tiempo] No se pudo consultar MET para %s: %s', m.nombre, (error as Error).message);
    }
  }

  function vigencia(expires: string | null): number {
    const marca = expires ? Date.parse(expires) : NaN;
    const minimo = ahora() + VIGENCIA_MINIMA_MS;
    return Number.isFinite(marca) ? Math.max(marca, minimo) : ahora() + VIGENCIA_SIN_CABECERA_MS;
  }

  function actualizar(): Promise<void> {
    if (enCurso) return enCurso;
    const pendientes = municipios.filter((m) => (estados.get(m.codigo)?.noAntes ?? 0) <= ahora());
    if (pendientes.length === 0) return Promise.resolve();

    enCurso = (async () => {
      const cola = [...pendientes];
      const trabajador = async () => {
        for (let m = cola.shift(); m; m = cola.shift()) await pedirUno(m, estados.get(m.codigo)!);
      };
      await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, cola.length) }, trabajador));
    })().finally(() => {
      enCurso = null;
    });
    return enCurso;
  }

  function construir(): Tiempo[] {
    const hoy = enMadrid(ahora()).dia;
    const tiempos: Tiempo[] = [];
    for (const m of municipios) {
      const estado = estados.get(m.codigo)!;
      if (!estado.serie) continue;
      const dias = resumirDias(estado.serie, hoy);
      // Una serie que ya no llega a hoy es de hace días: mejor nada que eso.
      if (dias[0]?.fecha !== hoy) continue;
      const delDia = fundirHoy(dias[0], estado.hoy);
      estado.hoy = delDia;
      const proximos: DiaTiempo[] = dias.slice(1).map((d) => ({
        fecha: d.fecha,
        maxima: d.maxima,
        minima: d.minima,
        cielo: d.cielo,
        icono: d.icono,
        lluviaMm: d.lluviaMm,
        simbolo: d.simbolo,
        vientoKmh: d.vientoKmh,
        vientoGrados: d.vientoGrados,
      }));
      tiempos.push({
        municipio: m.nombre,
        codigo: m.codigo,
        maxima: delDia.maxima,
        minima: delDia.minima,
        cielo: delDia.cielo,
        icono: delDia.icono,
        lluviaMm: delDia.lluviaMm,
        vientoKmh: delDia.vientoKmh,
        vientoDireccion: delDia.vientoDireccion,
        humedadMax: delDia.humedadMax,
        humedadMin: delDia.humedadMin,
        sensacionMax: delDia.sensacionMax,
        sensacionMin: delDia.sensacionMin,
        uvMax: delDia.uvMax,
        simbolo: delDia.simbolo,
        vientoGrados: delDia.vientoGrados,
        ahora: resumirAhora(estado.serie, ahora()),
        horas: resumirHoras(estado.serie, ahora()),
        proximos,
        actualizado: estado.actualizado ?? new Date(ahora()).toISOString(),
      });
    }
    return tiempos;
  }

  return {
    /** Los municipios con predicción, en el orden en que se dieron. */
    async predecir(): Promise<Tiempo[]> {
      const hayAlgo = [...estados.values()].some((e) => e.serie);
      const tarea = actualizar();
      // Nadie la espera si ya hay algo que enseñar: un fallo aquí no tumba la página.
      tarea.catch(() => {});
      // Y aunque no lo haya, no se espera a MET más de la cuenta: con él colgado eran 32 s (26-dic).
      if (!hayAlgo) await antesDe(tarea, esperaMs);
      return construir();
    },
    /** Espera a que acabe la actualización en curso, si la hay. */
    alTerminar(): Promise<void> {
      return enCurso ?? Promise.resolve();
    },
  };
}
