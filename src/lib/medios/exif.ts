/**
 * Lectura de EXIF, para poder enseñarlo y para poder quitarlo.
 *
 * Existe por lo segundo. Una foto hecha con el móvil lleva dentro las
 * coordenadas GPS del sitio donde se disparó, con precisión de metros, y el
 * número de serie de la cámara. Publicar eso tal cual es decir desde dónde
 * llamó una fuente, o dónde vive quien mandó la foto. WordPress lo publica sin
 * avisar; aquí se enseña al periodista ANTES de subir y se puede quitar.
 *
 * Quitarlo no lo hace este fichero: al reprocesar la imagen por un canvas, los
 * metadatos se pierden solos porque el canvas sólo conserva píxeles. Esto sirve
 * para SABER qué había, que es lo que permite avisar de que había algo.
 *
 * Se lee a mano en vez de con una biblioteca. Son doscientas líneas contra una
 * dependencia que arrastra el estándar entero —cientos de etiquetas, IPTC, XMP—
 * de la que aquí se usarían seis campos. Y esto se ejecuta sobre ficheros que
 * llegan de fuera, así que cuanto menos código corra sobre esos bytes, mejor.
 */

export interface DatosExif {
  /** Marca y modelo, tal y como los escribe la cámara. */
  camara: string | null;
  /** Cuándo se disparó, en el texto original de la cámara. */
  tomadaEn: string | null;
  /** Coordenadas en grados decimales, si la foto las lleva. */
  gps: { latitud: number; longitud: number } | null;
  /** Giro que la cámara pide aplicar (1 a 8). Ver el comentario de `procesar`. */
  orientacion: number | null;
  /** Cuántas etiquetas se han encontrado en total, incluidas las que no se leen. */
  etiquetas: number;
}

export const EXIF_VACIO: DatosExif = {
  camara: null,
  tomadaEn: null,
  gps: null,
  orientacion: null,
  etiquetas: 0,
};

/** ¿Lleva algo que convenga no publicar? Es lo que dispara el aviso en el panel. */
export function tieneDatosSensibles(exif: DatosExif): boolean {
  return exif.gps !== null || exif.camara !== null;
}

/* Tamaño de cada tipo de dato de TIFF, en bytes, indexado por su código. */
const BYTES_POR_TIPO: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL (dos LONG: numerador y denominador)
  7: 1, // UNDEFINED
  9: 4, // SLONG
  10: 8, // SRATIONAL
};

interface Entrada {
  tipo: number;
  cuenta: number;
  /** Dónde empiezan los datos: dentro de la propia entrada o en otro sitio. */
  desplazamiento: number;
}

/**
 * Recorre un directorio de etiquetas (IFD) y devuelve lo que hay en él.
 *
 * `base` es el origen del bloque TIFF: todos los desplazamientos del EXIF se
 * cuentan desde ahí y no desde el principio del fichero, que es el error
 * clásico al leer esto a mano.
 */
function leerIFD(vista: DataView, base: number, desde: number, little: boolean): Map<number, Entrada> {
  const entradas = new Map<number, Entrada>();

  // Fuera del fichero: EXIF malformado, se abandona sin romper nada.
  if (desde + 2 > vista.byteLength) return entradas;

  const cuantas = vista.getUint16(desde, little);

  for (let i = 0; i < cuantas; i++) {
    const p = desde + 2 + i * 12;
    if (p + 12 > vista.byteLength) break;

    const tag = vista.getUint16(p, little);
    const tipo = vista.getUint16(p + 2, little);
    const cuenta = vista.getUint32(p + 4, little);

    const ancho = BYTES_POR_TIPO[tipo];
    if (!ancho) continue; // tipo desconocido: se ignora la entrada

    /*
      Si el valor cabe en cuatro bytes va escrito ahí mismo; si no, esos cuatro
      bytes son un desplazamiento a donde está de verdad.
    */
    const total = ancho * cuenta;
    const desplazamiento = total <= 4 ? p + 8 : base + vista.getUint32(p + 8, little);

    entradas.set(tag, { tipo, cuenta, desplazamiento });
  }

  return entradas;
}

function leerTexto(vista: DataView, entrada: Entrada): string | null {
  if (entrada.tipo !== 2) return null;
  const fin = entrada.desplazamiento + entrada.cuenta;
  if (fin > vista.byteLength) return null;

  let texto = '';
  for (let i = 0; i < entrada.cuenta; i++) {
    const codigo = vista.getUint8(entrada.desplazamiento + i);
    if (codigo === 0) break; // las cadenas van terminadas en nulo
    texto += String.fromCharCode(codigo);
  }
  return texto.trim() || null;
}

function leerEntero(vista: DataView, entrada: Entrada, little: boolean): number | null {
  if (entrada.desplazamiento + 2 > vista.byteLength) return null;
  if (entrada.tipo === 3) return vista.getUint16(entrada.desplazamiento, little);
  if (entrada.tipo === 4) return vista.getUint32(entrada.desplazamiento, little);
  return null;
}

/**
 * Las coordenadas van como tres fracciones: grados, minutos y segundos.
 * `41 24' 12.2"` se guarda como 41/1, 24/1, 122/10.
 */
function leerGrados(vista: DataView, entrada: Entrada, little: boolean): number | null {
  if (entrada.tipo !== 5 || entrada.cuenta < 3) return null;
  if (entrada.desplazamiento + 24 > vista.byteLength) return null;

  let grados = 0;
  for (let i = 0; i < 3; i++) {
    const p = entrada.desplazamiento + i * 8;
    const numerador = vista.getUint32(p, little);
    const denominador = vista.getUint32(p + 4, little);
    if (denominador === 0) return null;
    grados += numerador / denominador / 60 ** i;
  }
  return grados;
}

/**
 * Encuentra el bloque EXIF dentro de un JPEG.
 *
 * Un JPEG es una sucesión de segmentos que empiezan por 0xFF. Se recorren
 * saltando por su longitud declarada hasta dar con APP1, que es el que lleva
 * el EXIF, o hasta llegar a los datos comprimidos (SOS), donde ya no hay nada
 * que buscar.
 */
function buscarApp1(vista: DataView): number | null {
  if (vista.byteLength < 4) return null;
  if (vista.getUint16(0) !== 0xffd8) return null; // no es un JPEG

  let p = 2;
  while (p + 4 <= vista.byteLength) {
    if (vista.getUint8(p) !== 0xff) return null; // desalineado: se abandona

    const marca = vista.getUint8(p + 1);
    if (marca === 0xda || marca === 0xd9) return null; // empiezan los datos

    const largo = vista.getUint16(p + 2);
    if (largo < 2) return null;

    if (marca === 0xe1) {
      // APP1: comprobar que es «Exif\0\0» y no otra cosa (XMP usa el mismo).
      const cabecera = p + 4;
      if (cabecera + 6 <= vista.byteLength && vista.getUint32(cabecera) === 0x45786966) {
        return cabecera + 6;
      }
    }

    p += 2 + largo;
  }
  return null;
}

/** Lo que interesa de una foto, o `EXIF_VACIO` si no lleva nada legible. */
export function leerExif(datos: ArrayBuffer): DatosExif {
  const vista = new DataView(datos);

  const base = buscarApp1(vista);
  if (base === null) return EXIF_VACIO;
  if (base + 8 > vista.byteLength) return EXIF_VACIO;

  /* El orden de bytes lo declara el propio bloque: «II» es Intel (pequeño
     primero) y «MM» Motorola. Leerlo al revés da números disparatados. */
  const orden = vista.getUint16(base);
  if (orden !== 0x4949 && orden !== 0x4d4d) return EXIF_VACIO;
  const little = orden === 0x4949;

  if (vista.getUint16(base + 2, little) !== 42) return EXIF_VACIO; // marca de TIFF

  const ifd0 = leerIFD(vista, base, base + vista.getUint32(base + 4, little), little);

  const marca = ifd0.get(0x010f);
  const modelo = ifd0.get(0x0110);
  const partes = [marca && leerTexto(vista, marca), modelo && leerTexto(vista, modelo)];
  const camara = partes.filter(Boolean).join(' ').trim() || null;

  const giro = ifd0.get(0x0112);
  const orientacion = giro ? leerEntero(vista, giro, little) : null;

  /* La fecha de disparo vive en el sub-directorio de EXIF, al que IFD0 apunta. */
  let tomadaEn: string | null = null;
  const punteroExif = ifd0.get(0x8769);
  let etiquetasExif = 0;
  if (punteroExif) {
    const sub = leerIFD(vista, base, base + vista.getUint32(punteroExif.desplazamiento, little), little);
    etiquetasExif = sub.size;
    const fecha = sub.get(0x9003) ?? sub.get(0x9004);
    if (fecha) tomadaEn = leerTexto(vista, fecha);
  }

  /* Y las coordenadas, en otro sub-directorio aparte. */
  let gps: DatosExif['gps'] = null;
  const punteroGps = ifd0.get(0x8825);
  let etiquetasGps = 0;
  if (punteroGps) {
    const sub = leerIFD(vista, base, base + vista.getUint32(punteroGps.desplazamiento, little), little);
    etiquetasGps = sub.size;

    const lat = sub.get(0x0002);
    const lon = sub.get(0x0004);
    const refLat = sub.get(0x0001);
    const refLon = sub.get(0x0003);

    if (lat && lon) {
      const latitud = leerGrados(vista, lat, little);
      const longitud = leerGrados(vista, lon, little);

      if (latitud !== null && longitud !== null) {
        /* El hemisferio va aparte, en una letra. Sin aplicarla, media España
           sale en el hemisferio equivocado. */
        const sur = refLat && leerTexto(vista, refLat)?.toUpperCase().startsWith('S');
        const oeste = refLon && leerTexto(vista, refLon)?.toUpperCase().startsWith('W');
        gps = {
          latitud: sur ? -latitud : latitud,
          longitud: oeste ? -longitud : longitud,
        };
      }
    }
  }

  return {
    camara,
    tomadaEn,
    gps,
    orientacion,
    etiquetas: ifd0.size + etiquetasExif + etiquetasGps,
  };
}
