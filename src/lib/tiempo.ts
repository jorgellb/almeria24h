/**
 * Los tipos de la predicción.
 *
 * Este fichero tenía cuatrocientas líneas: era el cliente de AEMET, con su cola
 * a cuentagotas para sortear un límite de dieciséis peticiones por minuto. En
 * agosto se pasó a Open-Meteo, y en diciembre a MET Norway, porque el cupo de
 * Open-Meteo es por servidor y otra aplicación de galeon lo agotaba: ver
 * `tiempoMet.ts`, que es quien la trae, y `tiempoLevante.ts`, quien la sirve.
 * Aquí se quedan sólo los tipos, que es lo que comparten el mapa, la cabecera
 * y la ficha de municipio.
 *
 * Si algún día hiciera falta la predicción OFICIAL —AEMET es el servicio
 * meteorológico del Estado y lo suyo es lo que vale para un aviso por
 * temporal—, hay que volver a escribir ese cliente con una consulta de fondo
 * cada mucho rato. El historial de este fichero guarda cómo estaba hecho.
 */

export type IconoTiempo = 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';

export interface DiaTiempo {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: IconoTiempo;
  /** Litros por metro cuadrado previstos en el día. */
  lluviaMm: number | null;
  /** El símbolo de MET sin «_day»/«_night» («fair», «lightrain»…): afina el dibujo del cielo. */
  simbolo?: string | null;
  /** El viento más fuerte del día y de dónde viene, en grados. */
  vientoKmh?: number | null;
  vientoGrados?: number | null;
}

/** El tiempo de la hora en curso. */
export interface Ahora {
  temperatura: number | null;
  sensacion: number | null;
  humedad: number | null;
  vientoKmh: number | null;
  /** De dónde viene el viento, en grados: 0 el norte, 90 el este. */
  vientoGrados: number | null;
  simbolo: string | null;
  /** MET marca de noche los símbolos de cuando el sol está bajo el horizonte. */
  noche: boolean;
  cielo: string | null;
  icono: IconoTiempo;
}

/** Una de las próximas horas. */
export interface Hora {
  /** Instante en UTC, como lo da MET. */
  hora: string;
  temperatura: number | null;
  simbolo: string | null;
  noche: boolean;
  lluviaMm: number | null;
  vientoKmh: number | null;
  vientoGrados: number | null;
}

export interface Tiempo {
  municipio: string;
  /** Código INE. Hace falta para cruzar con el mapa del Levante. */
  codigo?: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  /** Clave simplificada para elegir icono. */
  icono: IconoTiempo;
  /* Lo de abajo sólo lo usa la ficha del municipio; la cabecera se queda
     con la máxima, la mínima y el icono. */
  /** Litros por metro cuadrado previstos en lo que queda de hoy y lo ya visto. */
  lluviaMm?: number | null;
  vientoKmh?: number | null;
  vientoDireccion?: string | null;
  humedadMax?: number | null;
  humedadMin?: number | null;
  sensacionMax?: number | null;
  sensacionMin?: number | null;
  /** Índice ultravioleta máximo con el cielo despejado, que es el que da MET. */
  uvMax?: number | null;
  simbolo?: string | null;
  vientoGrados?: number | null;
  /** La hora en curso y las veinticuatro siguientes: la página del tiempo. */
  ahora?: Ahora | null;
  horas?: Hora[];
  proximos?: DiaTiempo[];
  actualizado: string;
}
