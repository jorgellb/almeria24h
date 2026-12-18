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
 * por un fallo pasajero. Solo cuando no hay nada guardado llega el error.
 */
type Opciones = {
  /** Cada cuánto se pregunta por el sello. */
  segundos?: number;
  /** Para las pruebas. */
  reloj?: () => number;
};

type Turno = { valor: Promise<string>; hasta: number };

export function conSello<T>(
  leerSello: () => Promise<string>,
  cargar: () => Promise<T>,
  { segundos = 30, reloj = Date.now }: Opciones = {},
): () => Promise<T> {
  let turno: Turno | null = null;
  let guardada: { sello: string; datos: Promise<T> } | null = null;
  // El turno de sello con el que falló la última relectura: no se insiste hasta el siguiente.
  let fallidaEn: Turno | null = null;

  return async () => {
    const ahora = reloj();
    if (!turno || turno.hasta <= ahora) {
      turno = { valor: leerSello(), hasta: ahora + segundos * 1000 };
    }
    const esteTurno = turno;

    let sello: string;
    try {
      sello = await esteTurno.valor;
    } catch {
      if (guardada) return guardada.datos;
      sello = '';
    }

    if (guardada && (guardada.sello === sello || fallidaEn === esteTurno)) return guardada.datos;

    // Se relee. Quien llegue mientras tanto con el mismo sello comparte la lectura.
    const previa = guardada;
    const datos: Promise<T> = cargar().catch((error: unknown) => {
      const vigente = guardada?.datos === datos;
      if (!previa) {
        if (vigente) guardada = null;
        throw error;
      }
      if (vigente) {
        guardada = previa;
        fallidaEn = esteTurno;
      }
      return previa.datos;
    });
    guardada = { sello, datos };
    return datos;
  };
}
