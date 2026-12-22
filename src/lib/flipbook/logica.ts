/**
 * Cuentas del visor de los libros de las ferias, sin tocar la página: qué
 * páginas se ven y se preparan, el zoom y su encuadre, y los rótulos.
 */

/** Posición y tamaño del libro dentro de su marco. */
export interface Vista { zoom: number; x: number; y: number }

/** Dónde está el libro: cerrado por delante, abierto, cerrado por detrás o de una en una (móvil). */
export type Lugar = 'portada' | 'abierto' | 'contraportada' | 'suelta';

export const ESCALONES = [1, 1.5, 2, 3, 4, 6];
export const ZOOM_MAXIMO = ESCALONES[ESCALONES.length - 1];

/** Las páginas (desde 0) que se ven con `actual` a la izquierda. La portada va sola, como en papel. */
export function paginasVisibles(actual: number, total: number, vertical: boolean): number[] {
  if (total <= 0) return [];
  if (vertical || actual <= 0 || actual >= total - 1) return [actual];
  return [actual, actual + 1];
}

/**
 * Lo que hay que tener dibujado, por orden de prisa: lo que se ve, la hoja
 * siguiente y la anterior. Las demás no: un cuadernillo de 84 páginas entero se
 * come la memoria de un móvil y los megas de quien solo mira la portada.
 */
export function paginasAPreparar(actual: number, total: number, vertical: boolean): number[] {
  const visibles = paginasVisibles(actual, total, vertical);
  if (!visibles.length) return [];
  const siguiente = visibles[visibles.length - 1] + 1;
  const previa = vertical ? actual - 1 : Math.max(0, actual - 2);
  return [
    ...visibles,
    ...(siguiente < total ? paginasVisibles(siguiente, total, vertical) : []),
    ...(actual > 0 ? paginasVisibles(previa, total, vertical) : []),
  ];
}

/** La última posición a la que se puede avanzar: la contraportada, o la última pareja si no la hay. */
export function ultimaPosicion(total: number, vertical: boolean): number {
  if (vertical || total % 2 === 0) return Math.max(0, total - 1);
  return Math.max(0, total - 2);
}

export function lugarDelLibro(actual: number, total: number, vertical: boolean): Lugar {
  if (vertical) return 'suelta';
  if (actual <= 0) return 'portada';
  return paginasVisibles(actual, total, false).length === 1 ? 'contraportada' : 'abierto';
}

/** Los píxeles de canto que asoman a cada lado: las hojas ya leídas y las que quedan. */
export function grosorHojas(actual: number, total: number): { izquierda: number; derecha: number } {
  if (total <= 1) return { izquierda: 0, derecha: 0 };
  const canto = Math.min(10, Math.max(2, Math.round(total / 6)));
  const izquierda = Math.round((canto * Math.max(0, actual)) / (total - 1));
  return { izquierda, derecha: canto - izquierda };
}

export function rotuloPaginas(visibles: number[], total: number): { corto: string; largo: string } {
  const n = visibles.map((i) => i + 1);
  const corto = `${n.join('–')} / ${total}`;
  if (n.length > 1) return { corto, largo: `Páginas ${n.join(' y ')} de ${total}` };
  if (n[0] === 1) return { corto, largo: `Portada, página 1 de ${total}` };
  if (n[0] === total) return { corto, largo: `Contraportada, página ${total} de ${total}` };
  return { corto, largo: `Página ${n[0]} de ${total}` };
}

export function siguienteZoom(zoom: number, sentido: 1 | -1): number {
  return sentido > 0
    ? ESCALONES.find((e) => e > zoom + 0.01) ?? ZOOM_MAXIMO
    : ESCALONES.findLast((e) => e < zoom - 0.01) ?? 1;
}

/** Cambia el zoom dejando quieto el punto señalado (medido desde la esquina del libro sin mover). */
export function acercarEn(vista: Vista, zoom: number, punto: { x: number; y: number }): Vista {
  const nuevo = Math.min(ZOOM_MAXIMO, Math.max(1, zoom));
  const k = nuevo / vista.zoom;
  return { zoom: nuevo, x: punto.x - (punto.x - vista.x) * k, y: punto.y - (punto.y - vista.y) * k };
}

/**
 * Un eje del encuadre: si lo ampliado cabe en el marco, centrado; si no, se
 * puede mover, pero sin que sus bordes entren más allá del margen.
 */
export function encuadrar(
  posicion: number,
  zoom: number,
  { marco, origen, desde, hasta, margen }: { marco: number; origen: number; desde: number; hasta: number; margen: number },
): number {
  const tamano = (hasta - desde) * zoom;
  const inicio = origen + desde * zoom;
  if (tamano <= marco - 2 * margen) return (marco - tamano) / 2 - inicio;
  return Math.min(margen - inicio, Math.max(marco - margen - tamano - inicio, posicion));
}

/** Píxeles de lienzo por píxel de página: la nitidez del zoom, hasta donde deja la memoria. */
export function escalaDeDibujo(
  { ancho, alto, dpr, zoom, maxPixeles }: { ancho: number; alto: number; dpr: number; zoom: number; maxPixeles: number },
): number {
  return Math.min(dpr * zoom, Math.sqrt(maxPixeles / (ancho * alto)));
}

/**
 * El texto de una página para el lector de pantalla. En los anuncios hechos con
 * plantillas el PDF trae las letras sueltas: leerlas una a una es peor que nada.
 */
export function textoLegible(trozos: string[]): string {
  const texto = trozos.join(' ').replace(/\s+/g, ' ').trim();
  const palabras = texto.split(' ').filter(Boolean);
  const sueltas = palabras.filter((p) => /^\p{L}$/u.test(p) && !/^[aeouy]$/i.test(p)).length;
  return palabras.length && sueltas / palabras.length < 0.2 ? texto : '';
}

/** Los enlaces para compartir la página del libro, con el texto del plugin. */
export function enlacesCompartir(url: string, titulo: string): { facebook: string; x: string; whatsapp: string } {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(titulo + ' — ¡No te lo pierdas!');
  return {
    facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + u,
    x: 'https://twitter.com/intent/tweet?url=' + u + '&text=' + t,
    whatsapp: 'https://wa.me/?text=' + t + '%20' + u,
  };
}

/**
 * Lo que pone el botón de pantalla completa, su nombre accesible y su globo. El
 * nombre empieza por lo que se ve («Ampliar…», «Salir…»): quien maneja la web con
 * la voz dice lo que lee (revisión de accesibilidad, 20-dic; antes, «Entrar en
 * pantalla completa» con el rótulo «Ampliar»).
 */
export function rotulosAmpliar(activa: boolean): { texto: string; nombre: string; titulo: string } {
  return activa
    ? { texto: 'Salir', nombre: 'Salir de pantalla completa', titulo: 'Salir de pantalla completa' }
    : { texto: 'Ampliar', nombre: 'Ampliar a pantalla completa', titulo: 'Pantalla completa' };
}
