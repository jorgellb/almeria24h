/**
 * Datos estructurados (schema.org) de las noticias, las secciones y el sitio.
 *
 * Plan SEO, 18-dic. Lo que cambia respecto a lo que había, y por qué:
 *
 *  - AUTOR. Casi todo el archivo (1.530 de 1.756 noticias) está firmado por la
 *    cuenta genérica «Editor Actualidad Almanzora», y se declaraba como una
 *    persona con ese nombre. Ahora la firma genérica es lo que es, la redacción
 *    del periódico (Organization); una firma con nombre sigue siendo Person.
 *  - IMAGEN en la propia web (`/foto/1600/…`), la misma que ya pinta la página,
 *    en vez de la dirección del gestor.
 *  - EDITOR con su logotipo, y `url`/`mainEntityOfPage` con la canónica.
 *  - MIGA DE PAN (BreadcrumbList): la que ya se ve encima del titular.
 *
 * Sin dependencias de servidor: se prueba suelto (scripts/probar-seo.mjs).
 */
import { fechaConZona, type Evento } from '../eventos';
import { fotoReducida } from '../fotos';
import { direccionDeAutor, nombreLegible } from './autores';

const NOMBRE = 'Actualidad Almanzora';
const REDACCION = 'Redacción de Actualidad Almanzora';
const LOGO = '/img/Actualidad-Almanzora_Logo2.jpg';
/** Firmas que no son de una persona: la cuenta de la redacción y sus variantes. */
const FIRMA_GENERICA = /actualidad\s+almanzora|^redacci[oó]n\b|^editor\b/i;

type Objeto = Record<string, unknown>;

/** `paginaDeAutor`: la dirección buena ya resuelta con el índice (direccionBuenaDeAutor). */
export function autorDeNoticia(firma: string | null | undefined, base: string, paginaDeAutor?: string | null): Objeto {
  const nombre = firma?.trim();
  if (!nombre || FIRMA_GENERICA.test(nombre)) return { '@type': 'Organization', name: REDACCION, url: base };
  // Con su página de autor (fase 8), si la tiene.
  const pagina = paginaDeAutor === undefined ? direccionDeAutor(nombre) : paginaDeAutor;
  const persona = { '@type': 'Person', name: nombreLegible(nombre) };
  return pagina ? { ...persona, url: new URL(pagina, base).href } : persona;
}

/** El periódico como editor, con su logotipo. */
export function editorDelMedio(base: string): Objeto {
  return {
    '@type': 'NewsMediaOrganization',
    name: NOMBRE,
    url: base,
    logo: { '@type': 'ImageObject', url: new URL(LOGO, base).href },
  };
}

/** Una foto del gestor, servida desde la web; cualquier otra, tal cual. */
export function imagenEnLaWeb(url: string, base: string): string {
  const reducida = fotoReducida(url, 1600);
  return reducida ? new URL(reducida, base).href : url;
}

export function migaDePan(pasos: Array<{ nombre: string; url: string }>): Objeto {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: pasos.map((paso, i) => ({ '@type': 'ListItem', position: i + 1, name: paso.nombre, item: paso.url })),
  };
}

/** El sitio, para la portada. */
export function datosDelSitio(base: string): Objeto {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: NOMBRE,
    url: base,
    inLanguage: 'es-ES',
    publisher: { '@type': 'NewsMediaOrganization', name: NOMBRE, url: base },
  };
}

export interface DatosDeNoticia {
  /** La raíz del sitio, con barra final. */
  base: string;
  /** La canónica de la noticia. */
  url: string;
  titular: string;
  descripcion?: string | null;
  imagen?: string | null;
  publicada?: string | null;
  editada?: string | null;
  firma?: string | null;
  /** La página buena de quien firma, ya resuelta; sin ella, la que sale de la firma. */
  paginaDeAutor?: string | null;
  /** Las secciones que se ven en la miga de pan, la principal primero. */
  secciones: Array<{ nombre: string; slug: string }>;
}

/** NewsArticle y su miga de pan. */
export function datosDeNoticia(d: DatosDeNoticia): [Objeto, Objeto] {
  const seccion = d.secciones[0];
  const noticia: Objeto = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: d.titular,
    description: d.descripcion || undefined,
    image: d.imagen ? [imagenEnLaWeb(d.imagen, d.base)] : undefined,
    datePublished: d.publicada || undefined,
    dateModified: d.editada || d.publicada || undefined,
    inLanguage: 'es-ES',
    url: d.url,
    mainEntityOfPage: d.url,
    articleSection: seccion?.nombre,
    author: autorDeNoticia(d.firma, d.base, d.paginaDeAutor),
    publisher: editorDelMedio(d.base),
  };
  const miga = migaDePan([
    { nombre: 'Portada', url: d.base },
    ...(seccion ? [{ nombre: seccion.nombre, url: new URL(`/seccion/${seccion.slug}`, d.base).href }] : []),
    { nombre: d.titular, url: d.url },
  ]);
  return [noticia, miga];
}

/**
 * Un evento de la agenda (Event). Con lo que da la fuente y la página ya enseña:
 * su resumen, su dirección, y que es presencial (todos son en un lugar de la
 * comarca). El precio llega como texto libre («10 €», «Consultar») y no se
 * convierte en una oferta: sería inventar el dato (20-dic).
 */
export function datosDeEvento(e: Evento): Objeto {
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.titulo,
    startDate: fechaConZona(e.dia, e.hora),
    endDate: e.diaFin ?? undefined,
    description: e.resumen || undefined,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    image: e.imagen ? [e.imagen] : undefined,
    url: e.url,
    location: {
      '@type': 'Place',
      name: e.lugar ?? e.municipio ?? 'Levante Almeriense',
      address: {
        '@type': 'PostalAddress',
        streetAddress: e.direccion || undefined,
        addressLocality: e.municipio ?? 'Levante Almeriense',
        addressRegion: 'Almería',
        addressCountry: 'ES',
      },
    },
  };
}
