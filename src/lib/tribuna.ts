import { esRetrato, esSilueta, leerColumna } from './opinion.ts';
import { sinFirmaEscrita } from './firma.ts';
import { dividirEnBloques } from './adPlacement.ts';

/**
 * La sección de Opinión entera: quién firma cada columna.
 *
 * Cada columna se lee como por dentro (lib/opinion.ts: la firma escrita, la
 * nota del asterisco, la pegada al título de las antiguas). Lo que solo se
 * puede saber mirando la sección entera se hace aquí:
 *
 *   · Tres columnas antiguas no llevan la firma en ningún sitio más que en la
 *     dirección («debate-presupuestario-juan-luis-perez-tornell»). Se casan
 *     con las firmas que salen en las demás.
 *   · La misma persona aparece escrita de dos formas («Clemente Flores» y
 *     «Clemente Flores Montoya»; «Jose Mª» y «Jose María Martínez de Haro»),
 *     y el índice de firmas la partía en dos.
 *   · Las columnas antiguas llevan de foto el tema, no el retrato: se les pone
 *     el retrato de su firma en otra columna.
 *
 * Antes de esto, 15 de las 43 columnas salían firmadas «Redacción» (16-dic).
 *
 * Sin dependencias de servidor, para probarlo tal cual
 * (scripts/probar-tribuna.mjs).
 */

export interface ColumnaCruda {
  slug: string;
  titulo: string;
  autor: string | null;
  cuerpoHtml: string;
  entradilla: string | null;
  imagenUrl: string | null;
  imagenAncho: number | null;
  imagenAlto: number | null;
  publicadaEn: string | null;
}

export interface DatosColumna {
  /** Quien firma, ya unificado; null si solo firma el periódico. */
  firma: string | null;
  /** El título sin la firma pegada de las antiguas. */
  titulo: string;
  /** «Alcalde de Vera», si la columna lo dice. */
  quienEs: string | null;
  /** El retrato de quien firma: el suyo o, si su foto es del tema, el de otra columna suya. */
  retrato: string | null;
  /** La entradilla sin la firma delante y sin quedarse a media frase. */
  entradilla: string | null;
}

const enSlug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * La firma que solo está al final de la dirección. La web vieja cortaba las
 * direcciones largas, así que se admite el último apellido sin sus dos
 * últimas letras («…-perez-tornel»). Un nombre en medio es el tema, no la firma.
 */
export function firmaDelSlug(slug: string, conocidas: readonly string[]): string | null {
  let mejor: { firma: string; largo: number } | null = null;
  for (const firma of conocidas) {
    const s = enSlug(firma);
    for (let recorte = 0; recorte <= 2; recorte++) {
      const parte = s.slice(0, s.length - recorte);
      if (parte.length < 8 || parte.endsWith('-')) continue;
      if (slug.endsWith('-' + parte) && (!mejor || s.length > mejor.largo)) mejor = { firma, largo: s.length };
    }
  }
  return mejor?.firma ?? null;
}

/** Las palabras de un nombre para compararlo: sin tildes, en minúscula y «Mª» como «María». */
const palabras = (nombre: string) =>
  nombre
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => (p === 'ma' ? 'maria' : p));

const tildes = (nombre: string) => [...nombre.normalize('NFD')].filter((c) => /\p{M}/u.test(c)).length;

/**
 * Cada forma de escribir una firma → la firma con la que se queda.
 *
 * Son la misma persona si se escriben igual sin tildes ni abreviaturas, o si
 * una es el principio de otra y solo hay UNA más larga posible («Clemente
 * Flores» → «Clemente Flores Montoya»; con «Juan Pérez Gómez» y «Juan Pérez
 * Ruiz» a la vez, «Juan Pérez» no se junta con ninguna). Se escribe como la
 * forma más completa: más palabras y, a igualdad, más tildes.
 */
export function unificarFirmas(nombres: readonly string[]): Map<string, string> {
  const grupos = new Map<string, { palabras: string[]; formas: Map<string, number> }>();
  for (const nombre of nombres) {
    const p = palabras(nombre);
    const clave = p.join(' ');
    const grupo = grupos.get(clave) ?? { palabras: p, formas: new Map() };
    grupo.formas.set(nombre, (grupo.formas.get(nombre) ?? 0) + 1);
    grupos.set(clave, grupo);
  }

  // Un nombre de dos o más palabras que empieza a otro, si solo hay uno así.
  const padre = new Map<string, string>();
  for (const [clave, grupo] of grupos) {
    if (grupo.palabras.length < 2) continue;
    const largos = [...grupos.entries()].filter(
      ([otra, g]) =>
        otra !== clave &&
        g.palabras.length > grupo.palabras.length &&
        grupo.palabras.every((p, i) => g.palabras[i] === p)
    );
    if (largos.length === 1) padre.set(clave, largos[0][0]);
  }
  const raiz = (clave: string) => {
    let actual = clave;
    for (let paso = 0; padre.has(actual) && paso < 10; paso++) actual = padre.get(actual)!;
    return actual;
  };

  // La forma escrita de cada raíz: la del grupo más largo, con más tildes y más usada.
  const elegida = new Map<string, string>();
  for (const clave of grupos.keys()) {
    const r = raiz(clave);
    const formas = [...grupos.get(r)!.formas.entries()];
    formas.sort((a, b) => tildes(b[0]) - tildes(a[0]) || b[1] - a[1] || b[0].length - a[0].length);
    elegida.set(r, formas[0][0]);
  }

  const mapa = new Map<string, string>();
  for (const [clave, grupo] of grupos) {
    for (const forma of grupo.formas.keys()) mapa.set(forma, elegida.get(raiz(clave)) ?? forma);
  }
  return mapa;
}

/** Una entradilla que se corta a media frase acaba en puntos suspensivos. */
export function conCierre(texto: string): string {
  const t = texto.trim().replace(/\s+…$/, '…');
  if (!t) return '';
  if (/[.!?…»"”)\]]$/.test(t)) return t;
  return t.replace(/[\s,;:–—-]+$/, '') + '…';
}

export function armarTribuna(columnas: readonly ColumnaCruda[]): Map<string, DatosColumna> {
  const leidas = columnas.map((c) => ({
    c,
    columna: leerColumna(dividirEnBloques(c.cuerpoHtml ?? ''), c.autor, c.titulo),
  }));

  const conocidas = [...new Set(leidas.map((x) => x.columna.firma).filter((f): f is string => Boolean(f)))];
  const leidasFirmas = leidas.map((x) => x.columna.firma ?? firmaDelSlug(x.c.slug, conocidas));
  const mapa = unificarFirmas(leidasFirmas.filter((f): f is string => Boolean(f)));
  const firmas = leidasFirmas.map((f) => (f ? (mapa.get(f) ?? f) : null));

  const propio = (c: ColumnaCruda) =>
    c.imagenUrl && esRetrato(c.imagenAncho, c.imagenAlto) && !esSilueta(c.imagenUrl) ? c.imagenUrl : null;

  // El retrato de cada firma: el de su columna más reciente que tenga uno.
  const recientes = leidas
    .map((x, i) => ({ i, cuando: Date.parse(x.c.publicadaEn ?? '') || 0 }))
    .sort((a, b) => b.cuando - a.cuando);
  const retratoDe = new Map<string, string>();
  for (const { i } of recientes) {
    const firma = firmas[i];
    const foto = propio(leidas[i].c);
    if (firma && foto && !retratoDe.has(firma)) retratoDe.set(firma, foto);
  }

  const datos = new Map<string, DatosColumna>();
  leidas.forEach(({ c, columna }, i) => {
    const firma = firmas[i];
    datos.set(c.slug, {
      firma,
      titulo: columna.titulo || c.titulo,
      quienEs: columna.quienEs,
      retrato: propio(c) ?? (firma ? (retratoDe.get(firma) ?? null) : null),
      entradilla: c.entradilla ? conCierre(sinFirmaEscrita(c.entradilla)) || null : null,
    });
  });
  return datos;
}

