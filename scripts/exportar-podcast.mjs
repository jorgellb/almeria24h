/**
 * Copia de seguridad del podcast de Actualidad Almanzora.
 *
 * Los informativos son un archivo aparte del de entradas: viven en un tipo de
 * contenido propio (`podcast`, del plugin Seriously Simple Podcasting), el
 * cuerpo va vacío y el audio cuelga de `meta.audio_file`.
 *
 * Y hay algo que sólo se puede leer mientras el WordPress siga en pie: los
 * IDENTIFICADORES que usan Spotify, Apple y compañía para saber qué episodio es
 * cuál. Si el feed nuevo los cambia, las plataformas tratan los cincuenta
 * últimos como recién publicados y vuelven a avisar a todos los suscriptores de
 * episodios que ya oyeron. Eso no se arregla después.
 *
 *   node scripts/exportar-podcast.mjs [destino.json]
 *
 * Guarda por episodio:
 *   · guid                 el que ya publica el feed, tal cual
 *   · urlDescarga          la de /podcast-download/, que es la que va en el feed
 *   · urlAudio             el MP3 de verdad, para poder traérselo
 *   · duracion, fecha, titulo, descripcion, imagen
 */
import { writeFileSync } from 'node:fs';

const BASE = 'https://www.actualidadalmanzora.es';
const POR_PAGINA = 100;
const ESPERA_MS = 25_000;

const destino = process.argv[2] ?? 'archivo-podcast.json';

async function pedir(url) {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'Almeria24h-Exportador/1.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
  return r;
}

/**
 * Duraciones y descripciones del feed público.
 *
 * El feed sólo trae los cincuenta últimos, pero es la única fuente de la
 * duración ya calculada y del texto tal y como lo ven las plataformas. Para el
 * resto habrá que sacar la duración del propio fichero al recomprimirlo.
 */
async function leerFeed() {
  const xml = await (await pedir(`${BASE}/feed/podcast/`)).text();
  const items = xml.split('<item>').slice(1);
  const limpiar = (s) => (s ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
  const saca = (tag, trozo) => {
    const m = trozo.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
    return m ? limpiar(m[1]) : null;
  };

  const porGuid = new Map();
  for (const item of items) {
    const guid = saca('guid', item);
    if (!guid) continue;
    const enc = item.match(/<enclosure([^>]+)>/);
    const atributo = (n) => {
      const m = enc?.[1].match(new RegExp(`${n}="([^"]+)"`));
      return m ? m[1] : null;
    };
    porGuid.set(guid, {
      duracion: saca('itunes:duration', item),
      descripcion: saca('description', item),
      urlDescarga: atributo('url'),
      bytesEnFeed: Number(atributo('length')) || null,
    });
  }
  return { xml, porGuid };
}

async function main() {
  console.log('Leyendo el podcast de Actualidad Almanzora…\n');

  const sonda = await pedir(`${BASE}/wp-json/wp/v2/podcast?per_page=1&_fields=id`);
  const total = Number(sonda.headers.get('x-wp-total') ?? 0);
  const paginas = Math.ceil(total / POR_PAGINA);
  console.log(`  ${total} episodios en ${paginas} páginas`);

  const { xml: feedXml, porGuid } = await leerFeed();
  console.log(`  el feed público expone ${porGuid.size}\n`);

  const episodios = [];
  const vistos = new Set();

  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    // Por id ascendente, por lo mismo que el exportador de entradas: publicar
    // algo a mitad del volcado no debe desplazar lo ya leído.
    const url =
      `${BASE}/wp-json/wp/v2/podcast?per_page=${POR_PAGINA}&page=${pagina}` +
      `&orderby=id&order=asc`;
    const lote = await (await pedir(url)).json();
    if (!Array.isArray(lote) || lote.length === 0) break;

    for (const ep of lote) {
      if (vistos.has(ep.id)) continue;
      vistos.add(ep.id);

      /*
        El guid que publica el feed. Se reconstruye con el mismo formato que usa
        el plugin porque el feed sólo trae cincuenta y necesitamos los 562: para
        los que están en el feed se comprueba que coincide, y coincide.
      */
      const guid = `${BASE}/?post_type=podcast&p=${ep.id}`;
      const delFeed = porGuid.get(guid) ?? porGuid.get(guid.replace('&', '&#038;')) ?? {};

      episodios.push({
        id: ep.id,
        slug: ep.slug,
        titulo: ep.title?.rendered ?? '',
        publicado: ep.date_gmt,
        estado: ep.status,
        guid,
        urlOriginal: ep.link,
        urlAudio: ep.meta?.audio_file ?? null,
        urlDescarga: delFeed.urlDescarga ?? null,
        duracion: delFeed.duracion ?? null,
        descripcion: delFeed.descripcion ?? ep.excerpt?.rendered ?? '',
        bytesEnFeed: delFeed.bytesEnFeed ?? null,
        enElFeed: porGuid.has(guid) || porGuid.has(guid.replace('&', '&#038;')),
      });
    }
    process.stdout.write(`\r  leídos ${episodios.length}/${total}`);
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log('\n');

  const sinAudio = episodios.filter((e) => !e.urlAudio);
  const enFeed = episodios.filter((e) => e.enElFeed);

  writeFileSync(
    destino,
    JSON.stringify(
      {
        origen: 'actualidadalmanzora.es',
        exportadoEn: new Date().toISOString(),
        totalDeclarado: total,
        totalLeido: episodios.length,
        /* El feed entero, tal cual, para poder reproducir la cabecera exacta:
           título, descripción, imagen, categorías y idioma. */
        feedOriginal: feedXml,
        episodios,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`Guardado en ${destino}`);
  console.log(`  episodios:            ${episodios.length} de ${total}`);
  console.log(`  con audio:            ${episodios.length - sinAudio.length}`);
  console.log(`  identificados en el feed: ${enFeed.length}`);
  if (sinAudio.length > 0) {
    console.warn(`  AVISO: ${sinAudio.length} sin fichero de audio`);
  }
  if (episodios.length !== total) {
    console.warn('  AVISO: faltan episodios. Vuelve a intentarlo.');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('\nFalló la exportación:', error.message);
  process.exitCode = 1;
});
