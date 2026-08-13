/**
 * Copia de seguridad del archivo de Actualidad Almanzora.
 *
 * Existe porque ese WordPress se va a retirar y el portal sólo ingiere las
 * últimas 30 entradas: el resto del archivo —más de mil cuatrocientas— no está
 * en ninguna otra parte. Apagar el WordPress sin haber corrido esto antes es
 * perderlas, y eso no se deshace.
 *
 * No escribe en la base de datos ni toca nada del portal. Sólo lee la API
 * pública de WordPress y deja un JSON en disco. La importación al gestor es un
 * paso aparte, a propósito: primero se asegura el material, después se decide
 * qué se hace con él.
 *
 *   node scripts/exportar-wordpress.mjs [destino.json]
 *
 * Guarda por cada entrada todo lo que hace falta para reconstruirla: el id y el
 * slug —de los que sale la URL del portal, `<slug>-aa<id>`, y por tanto las
 * redirecciones—, la fecha, el cuerpo, el extracto, las categorías, la foto
 * destacada y la firma.
 */
import { writeFileSync } from 'node:fs';

const BASE = 'https://www.actualidadalmanzora.es/wp-json/wp/v2';
const POR_PAGINA = 100; // el máximo que admite la API de WordPress
const ESPERA_MS = 20_000;
/* Medio segundo entre páginas: son dieciséis peticiones y no hay ninguna prisa
   que justifique castigar un WordPress que además está sirviendo a lectores. */
const CORTESIA_MS = 500;

const destino = process.argv[2] ?? 'archivo-actualidadalmanzora.json';

const CAMPOS = [
  'id', 'date_gmt', 'modified_gmt', 'slug', 'link', 'status',
  'title', 'excerpt', 'content', 'categories', 'tags', 'author',
].join(',');

async function pedir(url) {
  const respuesta = await fetch(url, {
    headers: { 'User-Agent': 'Almeria24h-Exportador/1.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} en ${url}`);
  return respuesta;
}

/** Trae las taxonomías una vez, para guardar nombres y no sólo identificadores. */
async function traerTaxonomia(nombre) {
  const mapa = {};
  for (let pagina = 1; ; pagina += 1) {
    const url = `${BASE}/${nombre}?per_page=${POR_PAGINA}&page=${pagina}&_fields=id,slug,name`;
    let respuesta;
    try {
      respuesta = await pedir(url);
    } catch {
      break; // WordPress devuelve 400 al pasarse de la última página
    }
    const lote = await respuesta.json();
    if (!Array.isArray(lote) || lote.length === 0) break;
    for (const t of lote) mapa[t.id] = { slug: t.slug, nombre: t.name };
    if (lote.length < POR_PAGINA) break;
  }
  return mapa;
}

async function main() {
  console.log('Leyendo el archivo de Actualidad Almanzora…\n');

  const sonda = await pedir(`${BASE}/posts?per_page=1&_fields=id`);
  const total = Number(sonda.headers.get('x-wp-total') ?? 0);
  const paginas = Math.ceil(total / POR_PAGINA);
  console.log(`  ${total} entradas, en ${paginas} páginas de ${POR_PAGINA}\n`);

  const [categorias, etiquetas] = await Promise.all([
    traerTaxonomia('categories'),
    traerTaxonomia('tags'),
  ]);
  console.log(`  ${Object.keys(categorias).length} categorías y ${Object.keys(etiquetas).length} etiquetas\n`);

  const entradas = [];
  const vistos = new Set();

  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    /*
      Se ordena por id ascendente y no por fecha. Con el orden por defecto, una
      entrada publicada a mitad del volcado desplaza a las demás una posición y
      alguna se cuela dos veces mientras otra no sale nunca. Por id, lo que se
      publique después queda al final y no mueve lo ya leído.
    */
    const url =
      `${BASE}/posts?per_page=${POR_PAGINA}&page=${pagina}` +
      `&orderby=id&order=asc&_embed=wp:featuredmedia,author&_fields=${CAMPOS},_links,_embedded`;

    const lote = await (await pedir(url)).json();
    if (!Array.isArray(lote) || lote.length === 0) break;

    for (const post of lote) {
      if (vistos.has(post.id)) continue;
      vistos.add(post.id);

      entradas.push({
        id: post.id,
        // De estos dos sale la URL del portal y, con ella, la redirección.
        slugWordPress: post.slug,
        slugPortal: `${post.slug}-aa${post.id}`,
        urlOriginal: post.link,
        estado: post.status,
        publicada: post.date_gmt,
        editada: post.modified_gmt,
        titulo: post.title?.rendered ?? '',
        extracto: post.excerpt?.rendered ?? '',
        cuerpoHtml: post.content?.rendered ?? '',
        categorias: (post.categories ?? []).map((id) => categorias[id]).filter(Boolean),
        etiquetas: (post.tags ?? []).map((id) => etiquetas[id]).filter(Boolean),
        autor: post._embedded?.author?.[0]?.name ?? null,
        imagen: post._embedded?.['wp:featuredmedia']?.[0]?.source_url ?? null,
        imagenPie: post._embedded?.['wp:featuredmedia']?.[0]?.alt_text ?? null,
      });
    }

    process.stdout.write(`\r  leídas ${entradas.length}/${total}`);
    if (pagina < paginas) await new Promise((r) => setTimeout(r, CORTESIA_MS));
  }

  console.log('\n');

  const salida = {
    origen: 'actualidadalmanzora.es',
    exportadoEn: new Date().toISOString(),
    totalDeclarado: total,
    totalLeido: entradas.length,
    entradas,
  };

  writeFileSync(destino, JSON.stringify(salida, null, 2), 'utf8');

  const faltan = total - entradas.length;
  console.log(`Guardado en ${destino}`);
  if (faltan > 0) {
    console.warn(
      `AVISO: faltan ${faltan} entradas de las ${total} declaradas. ` +
        'Vuelve a intentarlo antes de dar el archivo por bueno.'
    );
    process.exitCode = 1;
  } else {
    console.log(`Las ${entradas.length} entradas están completas.`);
  }
}

main().catch((error) => {
  console.error('\nLa exportación falló:', error.message);
  console.error('No des el archivo por guardado: vuelve a correrlo.');
  process.exitCode = 1;
});
