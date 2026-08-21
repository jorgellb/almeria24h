/**
 * Huella perceptual de una imagen, para detectar la misma foto dos veces.
 *
 * El problema real de una redacción no es el fichero duplicado byte a byte
 * —eso lo caza cualquier resumen— sino la MISMA foto subida otra vez recortada,
 * recomprimida o sacada del WhatsApp del ayuntamiento. Un `sha256` las ve como
 * dos ficheros distintos; el ojo, como la misma. Con 1.775 ficheros y varias
 * personas subiendo, eso pasa constantemente.
 *
 * Se usa dHash (huella por diferencias), que compara cada píxel con el de su
 * derecha y guarda si sube o baja el brillo. Lo que describe es la ESTRUCTURA
 * de la imagen —dónde están los bordes—, no sus colores, así que sobrevive a
 * cambios de tamaño, de calidad y de brillo, que es lo que la distingue de un
 * resumen criptográfico.
 *
 * Se eligió dHash y no pHash (el de la transformada del coseno) a conciencia:
 * pHash resiste algo mejor los recortes fuertes, a cambio de bastante más
 * código y de un cálculo más caro en el móvil. Para «esta foto ya está subida»,
 * que es el caso de esta casa, dHash acierta de sobra.
 */

/** Imagen en crudo, tal y como la devuelve un canvas. */
export interface ImagenCruda {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/* 9 columnas por 8 filas: cada fila da 8 comparaciones, y 8x8 son los 64 bits. */
const COLUMNAS = 9;
const FILAS = 8;

/**
 * Reduce a 9x8 en escala de grises promediando bloques.
 *
 * Se promedia en vez de tomar un píxel de cada bloque a propósito: muestreando,
 * dos versiones de la misma foto a distinta resolución caen en píxeles
 * diferentes y salen huellas distintas, que es justo lo que había que evitar.
 */
function reducir(imagen: ImagenCruda): number[] {
  const { data, width, height } = imagen;
  const grises: number[] = [];

  for (let fila = 0; fila < FILAS; fila++) {
    for (let col = 0; col < COLUMNAS; col++) {
      const x0 = Math.floor((col * width) / COLUMNAS);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * width) / COLUMNAS));
      const y0 = Math.floor((fila * height) / FILAS);
      const y1 = Math.max(y0 + 1, Math.floor(((fila + 1) * height) / FILAS));

      let suma = 0;
      let cuenta = 0;
      for (let y = y0; y < y1 && y < height; y++) {
        for (let x = x0; x < x1 && x < width; x++) {
          const p = (y * width + x) * 4;
          /* Luminancia ponderada (Rec. 601): el ojo no ve los tres canales con
             la misma intensidad, y un promedio simple confunde un rojo vivo con
             un verde apagado. */
          suma += 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          cuenta++;
        }
      }
      grises.push(cuenta > 0 ? suma / cuenta : 0);
    }
  }

  return grises;
}

/** Huella de 64 bits en hexadecimal (16 caracteres). */
export function huellaDe(imagen: ImagenCruda): string {
  if (imagen.width < 1 || imagen.height < 1) return '';
  const grises = reducir(imagen);

  let hex = '';
  let acumulado = 0;
  let bits = 0;

  for (let fila = 0; fila < FILAS; fila++) {
    for (let col = 0; col < COLUMNAS - 1; col++) {
      const i = fila * COLUMNAS + col;
      acumulado = (acumulado << 1) | (grises[i] > grises[i + 1] ? 1 : 0);
      bits++;
      if (bits === 4) {
        hex += acumulado.toString(16);
        acumulado = 0;
        bits = 0;
      }
    }
  }

  return hex;
}

/**
 * En cuántos bits se diferencian dos huellas (distancia de Hamming).
 *
 * 0 es idéntica. Por debajo de 10 sobre 64 son, en la práctica, la misma
 * imagen: mismo encuadre con otro tamaño o calidad. Por encima de 20 no tienen
 * nada que ver. El umbral que usa el panel está en `SON_LA_MISMA`.
 */
export function distancia(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Number.MAX_SAFE_INTEGER;

  let bits = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    if (Number.isNaN(x)) return Number.MAX_SAFE_INTEGER;
    while (x) {
      bits += x & 1;
      x >>= 1;
    }
  }
  return bits;
}

/**
 * Umbral para avisar de que la foto ya está subida.
 *
 * Diez sobre sesenta y cuatro deja pasar el recorte leve y la recompresión, y
 * no marca fotos distintas de la misma escena —dos disparos seguidos del mismo
 * pleno—, que sí son material distinto y el periodista querrá tener los dos.
 */
export const SON_LA_MISMA = 10;
