import { isIP } from 'node:net';
import { prefijoDeOrigen } from './limitador.ts';

/*
  Oyentes a la vez: cada uno es una conexión abierta durante horas en este proceso.
  Con tope, miles de conexiones no se comen la memoria ni la salida del servidor, y
  si alguien llena la emisora se cae la radio, no el periódico.

  Para que llenarla no sea barato, cada origen tiene su cupo: una IPv4 (holgura para
  una casa, una oficina o los móviles que salen por la misma IP de su operador) y, en
  IPv6, el bloque /56 que recibe una casa y el /48 que recibe un cliente entero: con
  muchas direcciones de un mismo proveedor de servidores no se pasa de ahí.
*/
const OYENTES_MAXIMO = 600;
const CUPOS_POR_ORIGEN: Array<{ bits: 48 | 56; maximo: number }> = [
  { bits: 56, maximo: 10 },
  { bits: 48, maximo: 30 },
];
const OYENTES_POR_IPV4 = 10;
let oyentes = 0;
const porOrigen = new Map<string, number>();

/** Los grupos que cuentan para un origen, con su tope. */
function gruposDe(origen: string): Array<{ clave: string; maximo: number }> {
  if (isIP(origen) !== 6 || /^::ffff:/i.test(origen)) {
    return [{ clave: prefijoDeOrigen(origen, 64), maximo: OYENTES_POR_IPV4 }];
  }
  return CUPOS_POR_ORIGEN.map(({ bits, maximo }) => ({ clave: prefijoDeOrigen(origen, bits), maximo }));
}

export function entraOyente(origen: string): (() => void) | null {
  const grupos = gruposDe(origen);
  if (oyentes >= OYENTES_MAXIMO) return null;
  if (grupos.some(({ clave, maximo }) => (porOrigen.get(clave) ?? 0) >= maximo)) return null;
  oyentes += 1;
  for (const { clave } of grupos) porOrigen.set(clave, (porOrigen.get(clave) ?? 0) + 1);
  let fuera = false;
  return () => {
    if (fuera) return;
    fuera = true;
    oyentes -= 1;
    for (const { clave } of grupos) {
      const quedan = (porOrigen.get(clave) ?? 1) - 1;
      if (quedan > 0) porOrigen.set(clave, quedan);
      else porOrigen.delete(clave);
    }
  };
}
