/**
 * Si una sección del menú es la de la página en la que se está.
 *
 * La portada solo en la portada. El resto, en su dirección y en lo que cuelga
 * de ella (/seccion/vera/…), pero no en otra que solo empiece igual: con
 * `startsWith` a secas, /seccion/accidentes-trenes marcaba también
 * /seccion/accidentes y salían dos secciones activas a la vez. Sin
 * dependencias, para probarlo tal cual (scripts/probar-seccion-activa.mjs).
 */
export function esSeccionActiva(ruta: string, href: string): boolean {
  if (href === '/') return ruta === '/';
  const base = href.replace(/\/+$/, '');
  return ruta === base || ruta.startsWith(`${base}/`);
}
