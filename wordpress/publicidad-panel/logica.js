// Lógica de la pantalla de publicidad, sin React: se prueba tal cual
// (scripts/probar-publicidad-panel.mjs) y la usan los componentes.

export const TEXTOS_ESTADO = {
  marcha: 'En marcha',
  pronto: 'Acaba en 7 días o menos',
  parada: 'Parada o caducada',
  libre: 'Libre',
};

/**
 * Cómo pasan las imágenes de un hueco central. Todos los huecos centrales cruzan
 * el carril de lado a lado: el formato se elige dentro de cada uno.
 */
export const TEXTOS_FORMATO = {
  ancho: 'Grandes con fundido',
  pequeno: 'Pequeñas en carrusel',
};

/** Las empresas distintas de un hueco, en el orden de sus imágenes. */
export function empresasDe(campana) {
  return [...new Set((campana?.piezas ?? []).map((pieza) => (pieza.empresa ?? '').trim()).filter(Boolean))];
}

/**
 * Lo que se lee en el hueco del mapa: su empresa, «N empresas» o el nombre del
 * código de red. Con código de red manda el código, que es lo que enseña la web.
 */
export function resumenEmpresas(campana) {
  if (!campana) return '';
  if ((campana.html ?? '').trim()) return (campana.anunciante ?? '').trim() || 'Código de red';
  const empresas = empresasDe(campana);
  if (empresas.length === 1) return empresas[0];
  if (empresas.length > 1) return `${empresas.length} empresas`;
  return '';
}

/**
 * Un hueco libre sin imágenes ni código no tiene nada que guardar: el gestor no
 * guarda huecos vacíos. Vaciar uno ocupado sí se guarda, porque lo deja libre.
 */
export function puedeGuardar(borrador, libre) {
  return !(libre && !(borrador.piezas ?? []).length && !(borrador.html ?? '').trim());
}

const numeroDe = (id) => Number(id.split('-')[1]);

/** Los huecos repartidos como en la web: izquierda, centro y derecha, por número. */
export function disposicion(huecos) {
  const de = (grupo) => huecos.filter((hueco) => hueco.grupo === grupo).sort((a, b) => numeroDe(a.id) - numeroDe(b.id));
  return { izq: de('izq'), centro: de('centro'), der: de('der') };
}

const esHttp = (valor) => {
  try {
    const url = new URL(valor);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname !== '';
  } catch {
    return false;
  }
};

/** Una página de este periódico («/marau-9-aniversario»); «//» y «/\» llevan a otro sitio. */
const esDeLaCasa = (valor) => /^\/(?![/\\])[\p{L}\p{N}\-._~!$&()*+,;=:@%/?#]*$/u.test(valor);

/**
 * Los avisos que bloquean el guardado de una ficha: las mismas reglas, el mismo
 * orden y los mismos mensajes que validar_hueco() en el gestor.
 */
export function validarPieza(pieza) {
  const avisos = [];
  const youtube = pieza.tipo === 'youtube';
  if (!(pieza.empresa ?? '').trim()) avisos.push({ campo: 'empresa', mensaje: 'Falta el nombre de la empresa.' });
  if (!esHttp((pieza.url ?? '').trim())) avisos.push({ campo: 'url', mensaje: 'La dirección de la imagen no es válida.' });
  if (!youtube && !pieza.sinEnlace) {
    const destino = (pieza.destino ?? '').trim();
    if (!destino) {
      avisos.push({ campo: 'destino', mensaje: 'Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».' });
    } else if (!esHttp(destino) && !esDeLaCasa(destino)) {
      avisos.push({ campo: 'destino', mensaje: 'El enlace tiene que empezar por https://, http:// o por / si es una página de este periódico.' });
    }
  }
  const movil = pieza.tipo === 'image' ? (pieza.urlMovil ?? '').trim() : '';
  if (movil && !esHttp(movil)) avisos.push({ campo: 'urlMovil', mensaje: 'La dirección de la imagen de móvil no es válida.' });
  if (pieza.inicio && pieza.fin && pieza.fin < pieza.inicio) {
    avisos.push({ campo: 'fechas', mensaje: 'La fecha final es anterior a la inicial.' });
  }
  return avisos;
}

/** El tamaño del hueco en la web: lateral 300×600, central ancho 970×330, central pequeño 300×250. */
export function medidasHueco(grupo, formato) {
  if (grupo !== 'centro') return { ancho: 300, alto: 600 };
  return formato === 'ancho' ? { ancho: 970, alto: 330 } : { ancho: 300, alto: 250 };
}

/** Si la imagen tiene la forma del hueco (un 15 % de margen); si no, se verá con bandas. */
export function proporcionEncaja(ancho, alto, grupo, formato) {
  const hueco = medidasHueco(grupo, formato);
  return Math.abs(ancho / alto / (hueco.ancho / hueco.alto) - 1) <= 0.15;
}

/** Días de $hoy a $fecha (Y-m-d), o null sin fecha. */
export function diasHasta(fecha, hoy) {
  if (!fecha) return null;
  return Math.round((Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
}

/** Una copia de la lista con el elemento $desde movido a $hasta. */
export function moverPieza(lista, desde, hasta) {
  const copia = [...lista];
  const [pieza] = copia.splice(desde, 1);
  copia.splice(hasta, 0, pieza);
  return copia;
}

/** Como tipo_de_medio() del gestor: YouTube, vídeo por la extensión o imagen. */
export function tipoDeMedio(url) {
  let direccion;
  try {
    direccion = new URL(url);
  } catch {
    return 'image';
  }
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(direccion.hostname)) return 'youtube';
  return /\.(mp4|webm|mov)$/i.test(direccion.pathname) ? 'video' : 'image';
}

/** Una ficha nueva, con un id que no cambia aunque se reordene. */
export function piezaNueva({ tipo, url }) {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const id = 'p' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { id, tipo, url, empresa: '', destino: '', sinEnlace: false, apertura: 'auto', inicio: '', fin: '', activa: true };
}

/**
 * Sube los ficheros uno a uno con `subirUno(fichero)`, que devuelve el medio de
 * WordPress, y junta todos los motivos de rechazo para enseñarlos juntos (antes
 * cada aviso pisaba el anterior y solo se veía el último). `alProgreso(i, total)`
 * dice por cuál va. Devuelve `{ piezas, avisos }`.
 */
export async function subirFicheros(ficheros, subirUno, alProgreso = () => {}) {
  const lista = [...ficheros];
  const validos = lista.filter((f) => /^(image|video)\//.test(f.type));
  const avisos = validos.length < lista.length ? ['Solo se pueden añadir imágenes y vídeos.'] : [];
  const piezas = [];
  for (const [i, fichero] of validos.entries()) {
    alProgreso(i + 1, validos.length);
    try {
      const medio = await subirUno(fichero);
      piezas.push(piezaNueva({ tipo: (medio.mime_type ?? '').startsWith('video/') ? 'video' : 'image', url: medio.source_url }));
    } catch (fallo) {
      avisos.push(`${fichero.name}: ${fallo?.message || 'no se pudo subir.'}`);
    }
  }
  return { piezas, avisos };
}

export function hayCambios(a, b) {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** Lo que el hueco enseña hoy: hueco activo, pieza activa y dentro de sus fechas. */
export function piezasQueSeVen(campana, hoy) {
  if (!campana || campana.activo === false) return [];
  return (campana.piezas ?? []).filter(
    (pieza) => pieza.activa && (!pieza.inicio || pieza.inicio <= hoy) && (!pieza.fin || pieza.fin >= hoy),
  );
}

/*
  Publicidad por aparato (19-dic). Las mismas reglas que el gestor (publicidad.php)
  y la web (src/data/ads.ts): esta pantalla no importa nada de la web.
*/

/** Cuántas imágenes del carrusel pequeño se ven a la vez en cada aparato. */
export const VISIBLES_DE_FABRICA = { escritorio: 3, tableta: 3, movil: 1 };
export const VISIBLES_MAXIMO = { escritorio: 5, tableta: 4, movil: 3 };

/** Acotadas de 1 al máximo de cada aparato; lo que falte o no sea un número, el de fábrica. */
export function visiblesDe(v) {
  const fuente = v && typeof v === 'object' ? v : {};
  const uno = (aparato) => {
    const valor = fuente[aparato];
    const numero = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : NaN;
    if (!Number.isFinite(numero)) return VISIBLES_DE_FABRICA[aparato];
    return Math.min(VISIBLES_MAXIMO[aparato], Math.max(1, Math.trunc(numero)));
  };
  return { escritorio: uno('escritorio'), tableta: uno('tableta'), movil: uno('movil') };
}

/** Los aparatos de la vista previa: id, rótulo y ancho de la columna central en la web. */
export const APARATOS = [
  ['escritorio', 'Escritorio', 970],
  ['tableta', 'Tableta', 736],
  ['movil', 'Móvil', 358],
];

/**
 * En un hueco ancho, cuántas de las piezas que se ven hoy (imágenes, vídeos y
 * YouTube) no tienen imagen de móvil y cuántas hay: `{ sin, total }`. `null` si
 * ninguna la tiene (entonces en el móvil sale el banner de siempre y no hay nada
 * que avisar).
 */
export function piezasSinMovil(campana, hoy) {
  // Todas cuentan: en un hueco que cambia de forma en el móvil, un vídeo o un YouTube
  // (que no llevan imagen de móvil) también salen con bandas.
  const piezas = piezasQueSeVen(campana, hoy);
  const con = piezas.filter((pieza) => pieza.tipo === 'image' && (pieza.urlMovil ?? '').trim() !== '').length;
  if (con === 0) return null;
  return { sin: piezas.length - con, total: piezas.length };
}
