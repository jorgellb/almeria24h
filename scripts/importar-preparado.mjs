/**
 * Inserta en el gestor las filas que dejó preparar-importacion.ts.
 *
 * Corre DENTRO del contenedor del portal, que es el único sitio desde donde se
 * alcanza la base: el Postgres está en la red de Docker y no publica puerto.
 * Por eso este fichero no importa nada del proyecto —sólo `pg`, que el
 * contenedor ya tiene— y se puede llevar allí con dos `docker cp`.
 *
 *   # ensayo: hace TODAS las inserciones y deshace al final
 *   node importar-preparado.mjs importacion-lista.json --simular
 *
 *   # de verdad
 *   node importar-preparado.mjs importacion-lista.json
 *
 * El ensayo no imprime lo que haría: lo HACE y luego da marcha atrás. Un
 * simulacro que sólo cuenta filas no descubre una restricción violada, una
 * categoría que falta ni un slug demasiado largo; éste sí, porque la base
 * responde de verdad. Al terminar, `rollback`, y la base queda igual.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const [ruta, ...opciones] = process.argv.slice(2);
const simular = opciones.includes('--simular');

if (!ruta) {
  console.error('Uso: node importar-preparado.mjs <importacion-lista.json> [--simular]');
  process.exit(1);
}

const cadena = process.env.DATABASE_URL;
if (!cadena) {
  console.error('Falta DATABASE_URL en el entorno.');
  process.exit(1);
}

/*
  Mismo criterio que src/lib/db.ts: TLS salvo que la cadena pida no usarlo con
  sslmode=disable, que es el caso de un Postgres en la propia red de Docker.
*/
function ssl(raw) {
  try {
    if (new URL(raw).searchParams.get('sslmode') === 'disable') return false;
  } catch {
    if (/[?&]sslmode=disable\b/.test(raw)) return false;
  }
  const pem = process.env.PGSSLROOTCERT_PEM;
  if (pem) return { ca: pem, rejectUnauthorized: true };
  const path = process.env.PGSSLROOTCERT;
  if (path) return { ca: readFileSync(path, 'utf8'), rejectUnauthorized: true };
  return false;
}

const { filas } = JSON.parse(readFileSync(ruta, 'utf8'));
console.log(`${filas.length} filas preparadas.`);
console.log(simular ? 'MODO ENSAYO: al final se deshace todo.\n' : 'MODO REAL: se va a escribir.\n');

const cliente = new pg.Client({ connectionString: cadena, ssl: ssl(cadena) });
await cliente.connect();

const cuenta = { insertadas: 0, yaEstaban: 0, categorias: 0, sinCategoria: [] };

try {
  await cliente.query('begin');

  /*
    Las categorías se resuelven una vez y se guardan en memoria. Consultarlas
    por cada entrada serían 1507 idas y venidas a la base para leer 39 filas
    que no cambian.
  */
  const { rows: cats } = await cliente.query('select id, slug from categorias');
  const idPorSlug = new Map(cats.map((c) => [c.slug, c.id]));
  console.log(`Categorías en la base: ${idPorSlug.size}`);

  // Se avisa ANTES de escribir de las que faltan: mejor pararse que repartir
  // mil entradas en secciones que no existen.
  const faltan = [...new Set(filas.flatMap((f) => f.categorias))].filter((s) => !idPorSlug.has(s));
  if (faltan.length > 0) {
    throw new Error(
      `Faltan ${faltan.length} categorías en la base: ${faltan.join(', ')}.\n` +
        'Créalas primero desde el panel (o siembra el árbol) y vuelve a lanzarlo.'
    );
  }

  for (const f of filas) {
    /*
      `on conflict (slug) do nothing` es lo que hace esto repetible: si ya se
      importó, se salta en vez de duplicar. Importa porque el slug es la URL
      pública y de él dependen las redirecciones desde WordPress.
    */
    const { rows } = await cliente.query(
      `insert into entradas
         (slug, titulo, entradilla, cuerpo_html, imagen_url, imagen_pie, autor,
          estado, publicada_en, canonical, relacionadas)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'[]'::jsonb)
       on conflict (slug) do nothing
       returning id`,
      [
        f.slug,
        f.titulo,
        f.entradilla,
        f.cuerpoHtml,
        f.imagenUrl,
        f.imagenPie,
        f.autor,
        f.estado,
        f.publicadaEn,
        f.canonical,
      ]
    );

    if (rows.length === 0) {
      cuenta.yaEstaban += 1;
      continue;
    }

    const id = rows[0].id;
    cuenta.insertadas += 1;

    for (const slug of f.categorias) {
      await cliente.query(
        `insert into entrada_categoria (entrada_id, categoria_id)
         values ($1,$2) on conflict do nothing`,
        [id, idPorSlug.get(slug)]
      );
      cuenta.categorias += 1;
    }

    if (cuenta.insertadas % 200 === 0) {
      process.stdout.write(`\r  insertadas ${cuenta.insertadas}…`);
    }
  }

  console.log('');

  // Recuento leído de la propia base, no de nuestros contadores.
  const { rows: total } = await cliente.query(
    "select count(*)::int as n from entradas where estado = 'publicada'"
  );

  if (simular) {
    await cliente.query('rollback');
    console.log('\n=== ENSAYO ===');
    console.log(`  se habrían insertado:  ${cuenta.insertadas}`);
    console.log(`  ya estaban (saltadas): ${cuenta.yaEstaban}`);
    console.log(`  vínculos de categoría: ${cuenta.categorias}`);
    console.log(`  entradas publicadas que habría en total: ${total[0].n}`);
    console.log('\nDeshecho. La base está como estaba.');
  } else {
    await cliente.query('commit');
    console.log('\n=== IMPORTADO ===');
    console.log(`  insertadas:            ${cuenta.insertadas}`);
    console.log(`  ya estaban (saltadas): ${cuenta.yaEstaban}`);
    console.log(`  vínculos de categoría: ${cuenta.categorias}`);
    console.log(`  entradas publicadas en total: ${total[0].n}`);
  }
} catch (error) {
  await cliente.query('rollback').catch(() => {});
  console.error('\nFalló y se ha deshecho todo:', error.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
