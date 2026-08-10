/**
 * Slug de la sección de la Mancomunidad.
 *
 * Vive en su propio módulo, sin dependencias, porque lo necesitan a la vez las
 * páginas de Astro y los componentes de React. Sacarlo del componente de React
 * evita que una página de servidor tenga que importar React sólo para leer una
 * constante, que es lo que tumbaba /seccion y /entrada con un 500.
 */
export const SLUG_MANCOMUNIDAD = 'mancomunidad';
