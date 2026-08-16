/**
 * Los tipos de la predicción.
 *
 * Este fichero tenía cuatrocientas líneas: era el cliente de AEMET, con su cola
 * a cuentagotas, sus tiempos de descanso por tipo de fallo y su caché por
 * municipio. Toda esa maquinaria existía para sortear un límite de dieciséis
 * peticiones por minuto, y aun así el mapa llegó a producción con UNO de los
 * catorce municipios y el registro lleno de «AEMET respondió 429».
 *
 * La predicción la sirve ahora `tiempoLevante.ts`, que trae los catorce en una
 * sola petición a Open-Meteo. Sin clave, sin cupo y sin nada que encolar. Aquí
 * se quedan sólo los tipos, que es lo que comparten el mapa, la cabecera y la
 * ficha de municipio.
 *
 * Si algún día hiciera falta la predicción OFICIAL —AEMET es el servicio
 * meteorológico del Estado y lo suyo es lo que vale para un aviso por
 * temporal—, hay que volver a escribir ese cliente. Pero de otra manera: una
 * consulta de fondo cada mucho rato, no catorce seguidas mientras alguien mira
 * el mapa. El historial de este fichero guarda cómo estaba hecho.
 */

export type IconoTiempo = 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';

export interface DiaTiempo {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: IconoTiempo;
  lluvia: number | null;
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
  lluvia?: number | null;
  vientoKmh?: number | null;
  vientoDireccion?: string | null;
  humedadMax?: number | null;
  humedadMin?: number | null;
  sensacionMax?: number | null;
  sensacionMin?: number | null;
  uvMax?: number | null;
  proximos?: DiaTiempo[];
  actualizado: string;
}

/**
 * Por qué no hay predicción.
 *
 * Se devuelve al cliente porque «vacío» puede significar cosas muy distintas
 * —falta la clave, AEMET la rechaza, AEMET no responde— y desde fuera no había
 * manera de distinguirlas: las tres daban exactamente la misma respuesta.
 * No lleva nada secreto: ni la clave ni la URL, sólo el código de estado.
 */
