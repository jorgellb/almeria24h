/**
 * Una lista larga que cambia poco, al día sin releerla entera.
 *
 * El archivo del podcast son unos 700 episodios: leerlos cuesta al gestor 1,5 s de
 * PHP en siete páginas. Por eso la web los guardaba 5 minutos en memoria, y un
 * título corregido —o el informativo recién subido, con su audio— no aparecía
 * hasta que caducaban (18-dic, Jorge: «al modificar el nombre de un podcast no se
 * cambia en la web»).
 *
 * Ahora, cada `segundos`, se pide un SELLO barato (cuántos hay y cuál se tocó el
 * último: 5 ms) y la lista solo se relee si el sello ha cambiado. Corregir un
 * título cambia su fecha de modificación; subir o retirar uno cambia la cuenta.
 *
 * Si el gestor no contesta, se sirve la lista que ya había: el archivo no se cae
 * por un fallo pasajero. Y si contesta tarde, lo mismo: con el gestor colgado, cada
 * visita a la portada esperaba 12 s al sello teniendo la lista en la mano (26-dic).
 * Solo cuando no hay nada guardado llega el error, o la espera.
 */
import { antesDe, TARDE } from '../antesDe.ts';

type Opciones = {
  /** Cada cuánto se pregunta por el sello. */
  segundos?: number;
  /** Lo que se espera al sello o a la relectura cuando ya hay una lista que servir. */
  esperaMs?: number;
  /** Para las pruebas. */
  reloj?: () => number;
};

type Turno = { valor: Promise<string>; hasta: number };
type Guardada<T> = { sello: string; datos: Promise<T>; previa: Promise<T> | null };

export function conSello<T>(
  leerSello: () => Promise<string>,
  cargar: () => Promise<T>,
  { segundos = 30, esperaMs = 2500, reloj = Date.now }: Opciones = {},
): () => Promise<T> {
  let turno: Turno | null = null;
  let guardada: Guardada<T> | null = null;
  // El turno de sello con el que falló la última relectura: no se insiste hasta el siguiente.
  let fallidaEn: Turno | null = null;
  // Lo que ya hizo esperar a alguien: los que vienen detrás no lo esperan otra vez.
  const lentas = new WeakSet<Promise<unknown>>();

  /** Lo que diga la promesa si llega a tiempo. Apunta la que no llega. */
  async function aTiempo<V>(promesa: Promise<V>): Promise<V | typeof TARDE> {
    const valor = await antesDe(promesa, lentas.has(promesa) ? 0 : esperaMs);
    if (valor === TARDE) lentas.add(promesa);
    return valor;
  }

  /** La lista guardada; si se está releyendo y tarda, la anterior. */
  async function servir({ datos, previa }: Guardada<T>): Promise<T> {
    if (!previa) return datos;
    const valor = await aTiempo(datos);
    return valor === TARDE ? previa : valor;
  }

  return async () => {
    const ahora = reloj();
    if (!turno || turno.hasta <= ahora) {
      turno = { valor: leerSello(), hasta: ahora + segundos * 1000 };
    }
    const esteTurno = turno;

    let sello: string;
    try {
      const leido = guardada ? await aTiempo(esteTurno.valor) : await esteTurno.valor;
      if (leido === TARDE) return servir(guardada!);
      sello = leido;
    } catch {
      if (guardada) return servir(guardada);
      sello = '';
    }

    if (guardada && (guardada.sello === sello || fallidaEn === esteTurno)) return servir(guardada);

    // Se relee. Quien llegue mientras tanto con el mismo sello comparte la lectura.
    const anterior = guardada;
    const nueva: Guardada<T> = { sello, datos: cargar(), previa: anterior && (anterior.previa ?? anterior.datos) };
    nueva.datos = nueva.datos.then(
      (datos) => {
        nueva.previa = null;
        return datos;
      },
      (error: unknown) => {
        const vigente = guardada === nueva;
        if (!anterior) {
          if (vigente) guardada = null;
          throw error;
        }
        if (vigente) {
          guardada = anterior;
          fallidaEn = esteTurno;
        }
        return anterior.datos;
      },
    );
    guardada = nueva;
    return servir(nueva);
  };
}
