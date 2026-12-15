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
  proximos?: DiaTiempo[];
  actualizado: string;
}
