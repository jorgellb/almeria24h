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
  // Si tras podar lo caducado sigue desbordado, se vacía entero.
  if (registros.size > MAXIMO_CLAVES) registros.clear();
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
    if (delProxy) return delProxy;
  }
  return cabeceras.get('x-real-ip') ?? 'desconocido';
}

export function consumir(clave: string, limite: Limite): Resultado {
  const ahora = Date.now();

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
