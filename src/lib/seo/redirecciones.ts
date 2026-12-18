/**
 * Redirecciones de la fase 2 del plan SEO (18-dic): direcciones de esta web
 * que no deben servir su página, sino llevar con un 301 a otra.
 *
 * - COPIAS: cuatro noticias publicadas dos veces. Se queda la versión más
 *   completa (la corregida, con su entradilla y sus «También le puede
 *   interesar»); si las dos son idénticas, la primera. La que se retira pasa a
 *   borrador en el gestor (nunca se borra) y su dirección lleva a la buena.
 *   Revertir: quitar la línea y volver a publicar la retirada.
 *
 * - Fichas de municipio (/mojacar/, /vera/…): son entradas casi vacías que la
 *   sección Actividades usa como destinos, con su foto. No se borran ni se
 *   tocan; solo su dirección pública lleva a la sección del municipio, que es
 *   donde están sus noticias. Sus tarjetas ya enlazan ahí directamente
 *   (rutaDeEntrada en lib/cms/aArticulo.ts).
 */
import { esFichaDeMunicipio } from './mapa';

/** Noticia retirada → noticia que se queda (slugs de WordPress). */
export const COPIAS: ReadonlyMap<string, string> = new Map([
  // Iguales salvo erratas corregidas, la entradilla y una cita destacada: se queda la «-2».
  ['pedro-zamora-no-es-el-alcalde-idoneo-para-garrucha', 'pedro-zamora-no-es-el-alcalde-idoneo-para-garrucha-2'],
  // Idénticas: se queda la primera.
  [
    'la-tradicion-que-forzo-a-alvarez-de-sotomayor-a-exiliarse-desde-cuevas-a-vera-2',
    'la-tradicion-que-forzo-a-alvarez-de-sotomayor-a-exiliarse-desde-cuevas-a-vera',
  ],
  // La «-2» corrige dos erratas y añade sus «También le puede interesar».
  [
    'el-gobierno-ayuda-con-alimentos-solo-a-1-de-cada-18-necesitados-de-la-comarca',
    'el-gobierno-ayuda-con-alimentos-solo-a-1-de-cada-18-necesitados-de-la-comarca-2',
  ],
  // La del 15 de mayo añade sus «También le puede interesar».
  [
    'vecinos-de-terreros-contrarios-a-la-ampliacion-del-paseo-maritimo-porque-atenta-contra-la-riqueza-ambiental',
    'vecinos-de-terreros-contrarios-a-la-ampliacion-del-paseo-por-atentar-contra-la-riqueza-ambiental',
  ],
]);

/** Las direcciones de noticia de esta web: /<slug>/, con o sin la barra final. */
const DE_NOTICIA = /^\/([a-z0-9-]+)\/?$/;

/** Adónde lleva `ruta` con un 301, o null si se sirve tal cual. */
export function redireccionSeo(ruta: string): string | null {
  const slug = DE_NOTICIA.exec(ruta)?.[1];
  if (!slug) return null;
  const queda = COPIAS.get(slug);
  if (queda) return `/${queda}/`;
  if (esFichaDeMunicipio(slug)) return `/seccion/${slug}`;
  return null;
}
