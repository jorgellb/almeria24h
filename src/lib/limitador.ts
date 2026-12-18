/**
 * Limitador de peticiones por origen.
 *
 * Cuenta en memoria del proceso. Conviene saber lo que eso implica: en una
 * plataforma sin servidor hay varias instancias vivas a la vez, así que quien
 * reparta su tráfico entre ellas consigue un múltiplo del límite. No es un
 * cortafuegos.
 *
 * Aun así vale la pena: frena a quien apunta un script contra un endpoint
 * —que es el caso realista— sin añadir una dependencia externa ni coste. Para
 * un límite estricto de verdad haría falta un almacén compartido, y eso ya es
 * infraestructura y factura aparte.
 */

import { isIP } from 'node:net';
import { esDeCloudflare } from './cloudflare.ts';

interface Ventana {
  hasta: number;
  cuenta: number;
}

const registros = new Map<string, Ventana>();

/*
  El mapa se poda cuando crece: sin esto, una avalancha de orígenes distintos
  lo haría engordar sin tope hasta agotar la memoria de la instancia, que es
  convertir la defensa en el propio ataque.
*/
const MAXIMO_CLAVES = 10_000;

function podar(ahora: number): void {
  for (const [clave, ventana] of registros) {
    if (ventana.hasta <= ahora) registros.delete(clave);
  }
  /*
    Si tras podar lo caducado sigue desbordado, se van las más antiguas (el mapa
    guarda el orden en que entraron) hasta dejar sitio. Antes se vaciaba entero, y
    eso era un botón para borrar los límites de todos: bastaba con llegar desde
    diez mil direcciones (auditoría del 18-dic, hallazgo 12).
  */
  for (const clave of registros.keys()) {
    if (registros.size <= MAXIMO_CLAVES * 0.9) break;
    registros.delete(clave);
  }
}

/*
  Con IPv6, cada conexión de casa o del móvil recibe un bloque /64 entero
  (2^64 direcciones): contar por dirección exacta era dar cupo infinito a quien
  cambiara la suya en cada intento. Se cuenta por el bloque. Una IPv4 dentro de
  IPv6 (`::ffff:1.2.3.4`) cuenta como la IPv4.
*/
export function grupoDeOrigen(origen: string): string {
  return prefijoDeOrigen(origen, 64);
}

/**
 * El bloque IPv6 de `bits` (múltiplo de 8, hasta 64) al que pertenece el origen. Una
 * IPv4 —también dentro de IPv6— y lo que no es una dirección se devuelven tal cual.
 */
export function prefijoDeOrigen(origen: string, bits: 32 | 40 | 48 | 56 | 64): string {
  if (isIP(origen) !== 6) return origen;
  const incrustada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(origen);
  if (incrustada) return incrustada[1];
  const sinZona = origen.toLowerCase().split('%')[0];
  const [cabeza, cola = ''] = sinZona.split('::');
  const delante = cabeza ? cabeza.split(':') : [];
  const detras = cola ? cola.split(':') : [];
  const ceros = sinZona.includes('::') ? Array(Math.max(0, 8 - delante.length - detras.length)).fill('0') : [];
  const hex = [...delante, ...ceros, ...detras].map((g) => g.padStart(4, '0')).join('');
  const corte = hex.slice(0, bits / 4).padEnd(Math.ceil(bits / 16) * 4, '0');
  const grupos = corte.match(/.{4}/g) ?? [];
  return grupos.map((g) => g.replace(/^0+(?=.)/, '')).join(':') + `::/${bits}`;
}

/** `tipo:origen`: el origen se cuenta por su grupo. Las demás claves quedan igual. */
function claveDeCuenta(clave: string): string {
  const dos = clave.indexOf(':');
  if (dos < 0) return clave;
  return clave.slice(0, dos + 1) + grupoDeOrigen(clave.slice(dos + 1));
}

export interface Limite {
  /** Peticiones permitidas dentro de la ventana. */
  maximo: number;
  /** Duración de la ventana, en segundos. */
  ventanaS: number;
}

export interface Resultado {
  permitido: boolean;
  restantes: number;
  /** Segundos hasta que se libere, para la cabecera Retry-After. */
  esperaS: number;
}

/** Identifica el origen sin guardarlo: sólo vive en memoria y caduca. */
export function origenDe(cabeceras: Headers): string {
  const reenviada = cabeceras.get('x-forwarded-for');
  if (reenviada) {
    /*
      La ÚLTIMA de la cadena, no la primera.

      El proxy añade la IP real al final de lo que ya viniera en la cabecera,
      sin comprobarlo: quien manda `X-Forwarded-For: 1.2.3.4` llega aquí como
      `1.2.3.4, <su IP de verdad>`. Leyendo la primera se estaba leyendo lo que
      escribe el visitante, así que bastaba cambiarla en cada intento para
      tener cupo nuevo. Medido contra el login: diez intentos agotaban el
      límite y el undécimo, con otra IP inventada delante, volvía a pasar.

      La última es la que pone el proxy, y el visitante no la controla.
    */
    const cadena = reenviada.split(',');
    const delProxy = cadena[cadena.length - 1].trim();
    if (delProxy) return trasCloudflare(delProxy, cabeceras);
  }
  const real = cabeceras.get('x-real-ip');
  return real ? trasCloudflare(real, cabeceras) : 'desconocido';
}

/*
  Con Cloudflare delante, el salto que pone el proxy es un servidor de
  Cloudflare: todos los lectores parecerían unos pocos y el límite de un lector
  lo agotarían entre todos. Cloudflare dice quién es el lector en
  `CF-Connecting-IP`, y solo se le cree cuando el salto es suyo: si la cabecera
  llega por otro camino, la pudo escribir el propio visitante.
*/
function trasCloudflare(salto: string, cabeceras: Headers): string {
  if (!esDeCloudflare(salto)) return salto;
  const lector = cabeceras.get('cf-connecting-ip')?.trim() ?? '';
  return isIP(lector) ? lector : salto;
}

export function consumir(claveDada: string, limite: Limite): Resultado {
  const ahora = Date.now();
  const clave = claveDeCuenta(claveDada);

  if (registros.size > MAXIMO_CLAVES) podar(ahora);

  const actual = registros.get(clave);

  if (!actual || actual.hasta <= ahora) {
    registros.set(clave, { hasta: ahora + limite.ventanaS * 1000, cuenta: 1 });
    return { permitido: true, restantes: limite.maximo - 1, esperaS: 0 };
  }

  actual.cuenta += 1;

  if (actual.cuenta > limite.maximo) {
    return {
      permitido: false,
      restantes: 0,
      esperaS: Math.max(1, Math.ceil((actual.hasta - ahora) / 1000)),
    };
  }

  return { permitido: true, restantes: limite.maximo - actual.cuenta, esperaS: 0 };
}
