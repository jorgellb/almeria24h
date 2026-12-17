// Comprueba que las direcciones de la web original siguen funcionando en otra.
//
// Lee el mapa del sitio de la original (sitemap_index.xml de Rank Math), pide
// en DESTINO la misma ruta de cada dirección y sigue las redirecciones hasta
// el final. Añade las formas que no salen en el mapa pero que Google, otras
// webs o la redacción usan (fotos, /wp-admin, paginación, feeds…). Lista lo que
// no acabe en 200 y sale con código 1 si hay algo.
//
// Es para el ensayo y el día del cambio (docs/servidor-nuevo.md):
//
//   DESTINO=https://www.actualidadalmanzora.es node scripts/comprobar-direcciones.mjs
//
// Variables: DESTINO (obligatoria salvo para solo guardar), ORIGINAL (por
// defecto la web de siempre), MUESTRA (máximo por tipo; sin ella, todas) y
// PARALELO (2 por defecto: el servidor es compartido, mejor despacio).
//
// El día del cambio www ya es la web nueva y su mapa no sirve de referencia.
// Por eso la lista se guarda ANTES, con la original aún en www, y después se
// comprueba desde el fichero:
//
//   GUARDAR=direcciones-originales.tsv node scripts/comprobar-direcciones.mjs
//   LISTA=direcciones-originales.tsv DESTINO=https://www.actualidadalmanzora.es \
//     node scripts/comprobar-direcciones.mjs
//
// Con GUARDAR y sin MUESTRA se guardan todas. Con LISTA no se lee la original.
//
// Nunca pide /podcast-download/: cada petición cuenta como una escucha.
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as espera } from 'node:timers/promises';

const ORIGINAL = (process.env.ORIGINAL ?? 'https://www.actualidadalmanzora.es').replace(/\/+$/, '');
const DESTINO = (process.env.DESTINO ?? '').replace(/\/+$/, '');
const MUESTRA = Number(process.env.MUESTRA) || Infinity;
const PARALELO = Math.max(1, Math.min(4, Number(process.env.PARALELO) || 2));
const LISTA = process.env.LISTA ?? '';
const GUARDAR = process.env.GUARDAR ?? '';
const CABECERAS = { 'User-Agent': 'comprobar-direcciones/1.0 (Actualidad Almanzora)' };

if (!DESTINO && !GUARDAR) {
  console.error('Falta DESTINO, p. ej. DESTINO=https://www.actualidadalmanzora.es (o GUARDAR=fichero para solo guardar la lista)');
  process.exit(2);
}

const leer = async (u) => {
  const r = await fetch(u, { headers: CABECERAS, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
  return r.text();
};
const etiquetas = (xml, nombre) =>
  [...xml.matchAll(new RegExp(`<${nombre}>\\s*([^<\\s]+)\\s*</${nombre}>`, 'g'))].map((m) => m[1].replace(/&amp;/g, '&'));
const ruta = (u) => {
  const x = new URL(u);
  return x.pathname + x.search;
};

async function casosDelMapa() {
  // 1. Las direcciones del mapa, por tipo (post, page, podcast, category…).
  const porTipo = new Map();
  let foto = null;
  for (const mapa of etiquetas(await leer(`${ORIGINAL}/sitemap_index.xml`), 'loc')) {
    const tipo = mapa.split('/').pop().replace(/-sitemap\d*\.xml$/, '');
    const xml = await leer(mapa);
    foto ??= etiquetas(xml, 'image:loc').find((u) => u.includes('/wp-content/uploads/')) ?? null;
    porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), ...etiquetas(xml, 'loc').filter((u) => u.startsWith(ORIGINAL))]);
  }
  const casos = [];
  for (const [tipo, urls] of porTipo) {
    const elegidas = urls.length > MUESTRA ? [...urls].sort(() => Math.random() - 0.5).slice(0, MUESTRA) : urls;
    for (const u of elegidas) casos.push([tipo, ruta(u)]);
  }

  // 2. Las formas que no están en el mapa.
  const noticia = ruta(porTipo.get('post')?.[0] ?? `${ORIGINAL}/`);
  const categoria = ruta(porTipo.get('category')?.[0] ?? `${ORIGINAL}/`);
  for (const r of [
    '/feed/', '/feed/podcast', '/feed/podcast/', '/feed/podcast/actualidad-almanzora/', '/podcasts/actualidad-almanzora/',
    '/podcasts/actualidad-almanzora/feed/', '/comments/feed/', `${categoria}feed/`, `${noticia}feed/`, `${noticia}amp/`,
    '/page/2/', `${categoria}page/2/`, '/sitemap_index.xml', '/post-sitemap.xml', '/news-sitemap.xml', '/robots.txt',
    '/wp-admin/', '/wp-login.php', '/search/vera/', '/2026/12/', '/category/actualidad/',
    ...(foto ? [ruta(foto)] : []),
  ]) casos.push(['otras', r]);
  return casos;
}

const casos = LISTA
  ? readFileSync(LISTA, 'utf8').split('\n').filter((l) => l.includes('\t')).map((l) => l.split('\t', 2))
  : await casosDelMapa();
if (GUARDAR) {
  writeFileSync(GUARDAR, casos.map((c) => c.join('\t')).join('\n') + '\n');
  console.log(`${casos.length} direcciones guardadas en ${GUARDAR}`);
  if (!DESTINO) process.exit(0);
}

// 3. Cada una en DESTINO, siguiendo redirecciones (también al gestor).
const fallos = [];
const cuenta = new Map();
async function comprobar([tipo, r]) {
  if (r.includes('/podcast-download/')) return;
  let url = DESTINO + r;
  const pasos = [];
  try {
    for (let salto = 0; salto < 6; salto++) {
      const res = await fetch(url, { redirect: 'manual', headers: CABECERAS, signal: AbortSignal.timeout(30_000) });
      await res.arrayBuffer();
      pasos.push(res.status);
      const siguiente = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (!siguiente) break;
      url = new URL(siguiente, url).href;
      if (url.includes('/podcast-download/')) break;
    }
  } catch (error) {
    pasos.push(`error: ${error.message}`);
  }
  const final = pasos.at(-1);
  const clave = `${tipo} ${final === 200 ? 'bien' : 'MAL'}`;
  cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1);
  if (final !== 200) fallos.push(`${tipo}\t${r}\t${pasos.join(' → ')}\t${url}`);
}
const cola = [...casos];
await Promise.all(
  Array.from({ length: PARALELO }, async () => {
    while (cola.length) {
      await comprobar(cola.shift());
      await espera(50);
    }
  }),
);

for (const [clave, n] of [...cuenta].sort()) console.log(`${clave.padEnd(16)} ${n}`);
if (fallos.length) {
  console.log(`\n${fallos.length} direcciones que no acaban en 200 (tipo, ruta, estados, última dirección):`);
  for (const f of fallos) console.log(f);
  process.exit(1);
}
console.log(`\nLas ${casos.length} direcciones acaban en 200.`);
