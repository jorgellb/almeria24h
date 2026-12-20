// La tanda de «mostrar más» de una sección (src/pages/api/seccion/[slug].json.ts)
// cuando el gestor no contesta. Revisión del 20-dic: el fallo se tragaba y la
// sección, que existe, respondía 404 «no encontrada».
// Sin red de fuera: un WordPress falso en 127.0.0.1.
// Uso: node --test scripts/probar-api-seccion.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';

const estado = { roto: false };
const servidor = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (estado.roto) return res.writeHead(502).end();
  res.setHeader('content-type', 'application/json');
  if (pathname.endsWith('/categories')) return res.end(JSON.stringify([{ id: 7, name: 'Sucesos', slug: 'sucesos', parent: 0, count: 3 }]));
  res.setHeader('x-wp-totalpages', '1');
  res.end('[]');
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;

async function cargar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-api-seccion/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: { contents: "export { GET } from './src/pages/api/seccion/[slug].json.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}
const pedir = (GET, slug) => GET({ params: { slug }, url: new URL(`https://www.actualidadalmanzora.es/api/seccion/${slug}.json?desde=30`) });
const errores = console.error;
console.error = () => {};
after(() => { console.error = errores; });

test('con el gestor caído, la tanda responde 503 sin caché (vuelve a intentar), no 404', async () => {
  estado.roto = true;
  const { GET } = await cargar('caido');
  const respuesta = await pedir(GET, 'sucesos');
  assert.equal(respuesta.status, 503);
  assert.equal(respuesta.headers.get('cache-control'), 'no-store');
  assert.ok(respuesta.headers.get('retry-after'));
});

test('con el gestor bien, una sección que no existe sí es 404', async () => {
  estado.roto = false;
  const { GET } = await cargar('bien');
  assert.equal((await pedir(GET, 'no-existe')).status, 404);
  assert.equal((await pedir(GET, 'sucesos')).status, 200);
});
