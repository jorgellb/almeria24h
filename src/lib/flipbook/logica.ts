/**
 * Cuentas del visor de los libros de las ferias, sin tocar la página: qué
 * páginas preparar, hasta dónde avanza la flecha y los enlaces de compartir.
 * Son las del visor del plugin «Actualidad Almanzora Flipbook», que es el que
 * se diseñó para estos cuadernillos.
 */

/**
 * La página visible (dos en el ordenador, donde se ve el libro abierto) y las
 * `radio` de cada lado, en orden. Las demás no se dibujan: un cuadernillo de 40
 * páginas dibujado entero se come la memoria de un móvil.
 */
export function paginasCercanas(actual: number, total: number, vertical: boolean, radio: number): number[] {
  if (total <= 0) return [];
  const ultima = total - 1;
  const visibles = vertical ? [actual] : [actual, Math.min(actual + 1, ultima)];
  const cerca = new Set<number>();
  for (const base of visibles) {
    for (let d = -radio; d <= radio; d++) {
      const i = base + d;
      if (i >= 0 && i <= ultima) cerca.add(i);
    }
  }
  return [...cerca].sort((a, b) => a - b);
}

/**
 * La última posición a la que se puede avanzar. Con el libro abierto se pasa de
 * dos en dos y la posición es la página de la izquierda: con un número par de
 * páginas la última pareja empieza en la penúltima.
 */
export function ultimaPosicion(total: number, vertical: boolean): number {
  if (vertical || total % 2 === 1) return Math.max(0, total - 1);
  return Math.max(0, total - 2);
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
