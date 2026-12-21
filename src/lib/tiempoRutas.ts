/**
 * La dirección de la página del tiempo de cada pueblo (/tiempo/<pueblo>, 21-dic).
 *
 * Sin importaciones: la usa también la isla del mapa (MapaTiempo), que no debe cargar
 * con las secciones ni con las cuentas de los títulos.
 */

/** «Huércal-Overa» → «huercal-overa»: sin tildes, en minúsculas y con guiones. */
export function slugDelPueblo(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** La página del tiempo de un pueblo, por su nombre. */
export function rutaDelTiempo(nombre: string): string {
  return `/tiempo/${slugDelPueblo(nombre)}`;
}
