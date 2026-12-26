/**
 * La conexión de cada petición, al alcance del código de la web (src/lib/alPaso.ts), para que
 * lo que va en chorro —la radio, los PDF, los audios— no se adelante a quien lo recibe.
 *
 * Va por el objeto global porque servidor.mjs y el build de Astro son paquetes distintos: un
 * módulo importado desde los dos serían dos copias, y cada una con su propio almacén.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const conexiones = new AsyncLocalStorage();
globalThis[Symbol.for('almanzora.conexion')] = conexiones;

/** Atiende una petición recordando su conexión mientras dure. */
export function conSuConexion(respuesta, atender) {
  return conexiones.run(respuesta, atender);
}
