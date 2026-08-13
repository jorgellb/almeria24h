/**
 * Prepara el archivo de WordPress para importarlo al gestor.
 *
 * Transforma, no escribe: lee el volcado y deja un JSON con las filas exactas
 * que habrá que insertar. La inserción va aparte (importar-preparado.mjs).
 *
 * La división no es capricho. Transformar necesita el saneador y el mapa de
 * categorías del proyecto, que son ficheros TypeScript; insertar necesita la
 * base, que sólo es alcanzable desde dentro de la red de Docker, donde el
 * contenedor no tiene el código fuente. Separándolo, cada mitad corre donde
 * puede: esto en el portátil, con el proyecto entero delante, y la inserción en
 * el contenedor con dos ficheros y `pg`.
 *
 * El JSON intermedio tiene además la ventaja de ser legible: se puede abrir y
 * mirar exactamente qué se va a guardar antes de tocar la base.
 *
 *   node --experimental-strip-types scripts/preparar-importacion.ts \
 *     <archivo.json> <salida.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { sanitizeBody, toPlainText } from '../src/lib/cms/sanitize.ts';
import { slugify } from '../src/lib/slug.ts';
import {
  CATEGORIAS,
  WORDPRESS_A_SLUG,
  CATEGORIA_POR_DEFECTO,
  normalizarNombre,
} from '../src/data/categorias.ts';

const [origen, salida] = process.argv.slice(2);
if (!origen || !salida) {
  console.error(
    'Uso: node --experimental-strip-types scripts/preparar-importacion.ts <archivo.json> <salida.json>'
  );
  process.exit(1);
}

/** Prefijo de las subidas de WordPress, que ahora sirve el portal en /medios/. */
const SUBIDAS = /https?:\/\/(?:www\.)?actualidadalmanzora\.es\/wp-content\/uploads\//gi;
/** Cualquier otro enlace al WordPress: noticias, secciones, portada. */
const ENLACE_WP = /https?:\/\/(?:www\.)?actualidadalmanzora\.es(\/[^"'\s>]*)?/gi;

const archivo = JSON.parse(readFileSync(origen, 'utf8'));
const entradas: any[] = archivo.entradas;

const slugsSeccion = new Set(CATEGORIAS.map((c) => c.slug));

/**
 * Slug definitivo de una entrada en el portal.
 *
 * Normalmente es el que ya calculó el exportador: el de WordPress más `-aa<id>`,
 * que es lo que permite redirigir las URLs viejas. Pero hay dos entradas cuyo
 * slug en WordPress es `__trashed-2` y `__trashed-3`: la marca que pone al
 * mandar algo a la papelera, que se queda pegada si luego se recupera. Están
 * publicadas y son noticias de verdad —un desfalco en Pulpí, urbanismo en
 * Huércal Overa—, pero su URL de origen (`/__trashed-3/`) no significa nada ni
 * tiene posicionamiento que conservar, así que ahí el slug se saca del titular.
 *
 * Es la misma salida que ya tiene la ingesta en sources/wordpress.ts, que
 * recurre a `slugify(title)` cuando WordPress no da slug.
 */
function slugDefinitivo(entrada: any): string {
  if (/^__trashed/.test(entrada.slugWordPress ?? '')) {
    return `${slugify(toPlainText(entrada.titulo ?? ''))}-aa${entrada.id}`;
  }
  return entrada.slugPortal;
}

/** slug de WordPress -> slug del portal. De aquí salen los enlaces internos. */
const mapaSlugs = new Map<string, string>(
  entradas.map((e) => [e.slugWordPress, slugDefinitivo(e)])
);

const cuenta = {
  preparadas: 0,
  sinCuerpo: 0,
  subidas: 0,
  aNoticia: 0,
  aSeccion: 0,
  aPortada: 0,
  sinResolver: 0,
  youtube: 0,
  sinCategoria: 0,
};
const noResueltos = new Set<string>();

/**
 * Reescribe todo lo que apunte al WordPress que se va a apagar.
 *
 * Sin esto, el día del apagón las 1235 entradas que se enlazan entre sí quedan
 * con enlaces muertos y las fotos desaparecen. Se hace por orden: primero las
 * subidas —que son la mayoría y tienen prefijo propio— y después el resto de
 * enlaces, resolviendo cada uno contra el mapa de slugs.
 */
function reescribirEnlaces(html: string): string {
  let salida = html.replace(SUBIDAS, () => {
    cuenta.subidas += 1;
    return '/medios/';
  });

  salida = salida.replace(ENLACE_WP, (todo, camino: string | undefined) => {
    const limpio = (camino ?? '/').replace(/^\/|\/$/g, '');
    if (!limpio) {
      cuenta.aPortada += 1;
      return '/';
    }

    const primero = limpio.split('/')[0];

    const destino = mapaSlugs.get(primero);
    if (destino) {
      cuenta.aNoticia += 1;
      /*
        /entrada/ y NO /noticia/.

        Son dos rutas distintas y se parecen lo suficiente para equivocarse:
        /noticia/<slug> sirve lo que llega de la ingesta, que es una ventana de
        las últimas treinta piezas, mientras que /entrada/<slug> sirve lo que
        vive en el gestor. Lo que importamos pasa a ser contenido propio, así
        que va en la segunda. Apuntando a la primera, 588 entradas quedaban con
        enlaces que sólo funcionaban para las treinta más recientes.
      */
      return `/entrada/${destino}`;
    }

    if (slugsSeccion.has(primero)) {
      cuenta.aSeccion += 1;
      return `/seccion/${primero}`;
    }

    /*
      No se sabe a dónde iba: se deja tal cual y se anota. Son sobre todo
      enlaces a /wp-admin que alguien pegó sin darse cuenta —ya están roto hoy
      para cualquier lector— y un puñado de piezas que no están en el archivo.
      Inventarles un destino sería peor que dejarlos como están.
    */
    cuenta.sinResolver += 1;
    noResueltos.add(limpio.slice(0, 60));
    return todo;
  });

  /*
    YouTube, al dominio sin cookies. El saneador sólo admite
    youtube-nocookie.com —por eso la web no necesita banner de cookies—, así que
    los 39 vídeos incrustados como youtube.com se perderían enteros al sanear.
    Cambiando el dominio se conservan Y se cumple la política de cookies.
  */
  salida = salida.replace(
    /https?:\/\/(?:www\.)?youtube\.com\/embed\//gi,
    () => {
      cuenta.youtube += 1;
      return 'https://www.youtube-nocookie.com/embed/';
    }
  );

  return salida;
}

/** Categorías del portal que le tocan, por nombre de WordPress. */
function categoriasDe(entrada: any): string[] {
  const slugs = new Set<string>();
  for (const c of entrada.categorias ?? []) {
    const slug = WORDPRESS_A_SLUG.get(normalizarNombre(c.nombre));
    if (slug) slugs.add(slug);
  }
  if (slugs.size === 0) {
    cuenta.sinCategoria += 1;
    slugs.add(CATEGORIA_POR_DEFECTO);
  }
  return [...slugs];
}

const filas = [];

for (const entrada of entradas) {
  const cuerpoOriginal: string = entrada.cuerpoHtml ?? '';

  /*
    Sin cuerpo no se importa. Son las once fichas de municipio de marzo de 2025
    —Mojácar, Turre, Pulpí…—: tienen foto y ni una línea de texto, así que no
    son noticias sino soportes de imagen. Importarlas dejaría once páginas
    vacías publicadas.
  */
  if (!cuerpoOriginal.trim()) {
    cuenta.sinCuerpo += 1;
    continue;
  }

  const cuerpo = sanitizeBody(reescribirEnlaces(cuerpoOriginal));
  const entradilla = toPlainText(reescribirEnlaces(entrada.extracto ?? '')).slice(0, 500);

  filas.push({
    // El slug se conserva TAL CUAL salvo el caso de `__trashed`: de él dependen
    // las redirecciones 301 desde las URLs viejas de WordPress, y cambiarlo por
    // gusto es perder el posicionamiento.
    slug: slugDefinitivo(entrada),
    titulo: toPlainText(entrada.titulo ?? '').trim(),
    entradilla: entradilla || null,
    cuerpoHtml: cuerpo,
    imagenUrl: entrada.imagen ? entrada.imagen.replace(SUBIDAS, '/medios/') : null,
    imagenPie: entrada.imagenPie || null,
    autor: entrada.autor || null,
    estado: 'publicada',
    publicadaEn: entrada.publicada,
    // Sin canonical: esto pasa a ser contenido propio, no una redifusión.
    canonical: null,
    categorias: categoriasDe(entrada),
    // Para la trazabilidad, no va a la base.
    _wordpress: { id: entrada.id, slug: entrada.slugWordPress, url: entrada.urlOriginal },
  });
  cuenta.preparadas += 1;
}

writeFileSync(
  salida,
  JSON.stringify({ preparadoEn: new Date().toISOString(), origen, filas }, null, 2),
  'utf8'
);

console.log(`Preparadas ${cuenta.preparadas} de ${entradas.length} entradas.\n`);
console.log('  descartadas por no tener cuerpo:  ' + cuenta.sinCuerpo);
console.log('  sin categoría reconocida (al cajón «' + CATEGORIA_POR_DEFECTO + '»): ' + cuenta.sinCategoria);
console.log('');
console.log('Reescrituras:');
console.log('  subidas -> /medios/            ' + cuenta.subidas);
console.log('  enlaces -> /noticia/…          ' + cuenta.aNoticia);
console.log('  enlaces -> /seccion/…          ' + cuenta.aSeccion);
console.log('  enlaces -> /                   ' + cuenta.aPortada);
console.log('  youtube -> youtube-nocookie    ' + cuenta.youtube);
console.log('  sin resolver (se dejan igual)  ' + cuenta.sinResolver);
if (noResueltos.size > 0) {
  console.log('\n  destinos que no se han podido resolver:');
  [...noResueltos].slice(0, 10).forEach((u) => console.log('    /' + u));
}
console.log(`\nEscrito en ${salida}`);

/* Comprobación final: que no quede ni una referencia al dominio que se apaga. */
const restos = filas.filter(
  (f) => /actualidadalmanzora\.es/i.test(f.cuerpoHtml) || /actualidadalmanzora\.es/i.test(f.imagenUrl ?? '')
);
if (restos.length > 0) {
  console.warn(
    `\nAVISO: ${restos.length} filas siguen mencionando actualidadalmanzora.es. ` +
      'Son los enlaces sin resolver de arriba; revísalos antes de apagar el WordPress.'
  );
}
