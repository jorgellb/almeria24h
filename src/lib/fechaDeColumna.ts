/*
  Las fechas, en la hora de Almería. El servidor va en UTC y el navegador en
  la hora del lector: sin zona fija, una columna publicada a las 23:03 UTC
  salía con un día en el servidor y otro en el navegador, y React rehacía la
  página al no cuadrar (error #418, 16-dic).
*/
const ZONA = 'Europe/Madrid';

/** «06 jun 2026». */
export const fechaDeColumna = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: ZONA });

export const anioDeColumna = (iso: string) =>
  Number(new Intl.DateTimeFormat('es-ES', { year: 'numeric', timeZone: ZONA }).format(new Date(iso)));
