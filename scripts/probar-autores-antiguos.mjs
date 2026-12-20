// Las direcciones de autor de la web de WordPress (/autor/<usuario>) llevan a la página de la
// persona. Revisión del 20-dic: Cloudflare daba 404 a /autor/enriquefernandezbolea y
// /autor/joseignaciodom aunque esas personas tienen página: el índice de autores sabía
// redirigir los usuarios antiguos, pero nadie le pasaba la lista. La API pública no da
// nombres de usuario (seguridad.php): la lista sale de una ruta del gestor solo con la clave.
// Sin red de fuera: un WordPress falso en 127.0.0.1.
// Uso: node --test scripts/probar-autores-antiguos.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';

const estado = { antiguosRoto: false, claves: [], lecturasDePosts: 0 };
const servidor = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  res.setHeader('content-type', 'application/json');
  if (pathname === '/wp-json/almanzora/v1/autores-antiguos') {
    estado.claves.push(req.headers['x-almanzora-clave']);
    if (estado.antiguosRoto) return res.writeHead(502).end();
    return res.end(JSON.stringify([
      ['joseignaciodom', 'JOSÉ IGNACIO DOMÍNGUEZ'],
      ['editoractualidad', 'Editor Actualidad Almanzora'],
      ['alfonso', 'Alfonso Garcia Ramos'],
    ]));
  }
  if (pathname === '/wp-json/wp/v2/posts') {
    estado.lecturasDePosts++;
    res.setHeader('x-wp-totalpages', '1');
    return res.end(JSON.stringify([
      { slug: 'una-noticia', title: { rendered: 'Una noticia' }, date_gmt: '2026-12-01T10:00:00', status: 'publish',
        excerpt: { protected: false }, categories: [1], authors: [{ display_name: 'Editor Actualidad Almanzora' }],
        almanzora: { firma: 'José Ignacio Domínguez' } },
    ]));
  }
  res.end('[]');
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;
process.env.ALMANZORA_CLAVE = 'clave-de-prueba-con-32-caracteres-o-mas';

async function cargar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-autores-antiguos/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: {
      contents: "export { autoresDelPeriodico, indiceDeAutoresSinEsperar } from './src/lib/cms/autores'; export { resolverAutor, direccionBuenaDeAutor } from './src/lib/seo/autores';",
      resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts',
    },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}
const avisos = console.warn;
console.warn = () => {};
after(() => { console.warn = avisos; });

test('el usuario antiguo de una persona con página lleva a su página; las cuentas de la casa, no', async () => {
  estado.antiguosRoto = false;
  const { autoresDelPeriodico, resolverAutor } = await cargar('bien');
  const indice = await autoresDelPeriodico();
  assert.ok(indice.autores.has('jose-ignacio-dominguez'));
  assert.deepEqual(resolverAutor(indice, 'joseignaciodom'), { redirigir: '/autor/jose-ignacio-dominguez' });
  assert.equal(resolverAutor(indice, 'editoractualidad'), null, 'la redacción no tiene página');
  assert.equal(resolverAutor(indice, 'alfonso'), null, 'sin nada firmado con su nombre, sin página');
  assert.equal(estado.claves.at(-1), process.env.ALMANZORA_CLAVE, 'la lista se pide con la clave de la web');
});

test('sin la lista de usuarios antiguos, las páginas de autor siguen saliendo', async () => {
  estado.antiguosRoto = true;
  try {
    const { autoresDelPeriodico, resolverAutor } = await cargar('roto');
    const indice = await autoresDelPeriodico();
    assert.ok(indice.autores.has('jose-ignacio-dominguez'));
    assert.equal(resolverAutor(indice, 'joseignaciodom'), null);
  } finally {
    estado.antiguosRoto = false;
  }
});

test('la noticia no espera al índice de autores: la primera vez lo pide y enlaza como siempre; después, a la página buena', async () => {
  const { autoresDelPeriodico, indiceDeAutoresSinEsperar, direccionBuenaDeAutor } = await cargar('sin-esperar');
  const antes = estado.lecturasDePosts;
  assert.equal(indiceDeAutoresSinEsperar(), null, 'recién arrancada no hay índice y no se espera');
  // Otra visita en el mismo minuto no vuelve a pedirlo.
  assert.equal(indiceDeAutoresSinEsperar(), null);
  await autoresDelPeriodico();
  assert.equal(estado.lecturasDePosts - antes, 1, 'una sola lectura de todas las noticias');
  const indice = indiceDeAutoresSinEsperar();
  assert.ok(indice?.autores.has('jose-ignacio-dominguez'));
  assert.equal(direccionBuenaDeAutor(indice, 'JOSÉ IGNACIO DOMÍNGUEZ'), '/autor/jose-ignacio-dominguez');
});
