// El portal del gestor (ajustes, vídeos y campañas) cuando WordPress falla.
// Revisión del 20-dic: un fallo se guardaba 30 s como si fuera la configuración
// buena y la web se quedaba sin publicidad (y Cloudflare guardaba así las páginas).
// Sin red de fuera: un WordPress falso en 127.0.0.1.
// Uso: node --test scripts/probar-portal.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';

const estado = { roto: false, pedidas: 0 };
const servidor = createServer((_req, res) => {
  estado.pedidas += 1;
  if (estado.roto) return res.writeHead(502).end();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({
    ajustes: {},
    videos: [{ titulo: 'Feria de Vera', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    anuncios: { 'izq-1': { activo: true, piezas: [{ id: 'p1', tipo: 'image', url: 'https://cms.example/a.webp', empresa: 'Comercial Vera' }] } },
  }));
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());

process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;
process.env.WORDPRESS_PORTAL = '1';

/** El módulo recién compilado: cada prueba con su memoria vacía. */
async function cargar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-portal/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: { contents: "export { ajustesWP, videosWP, anunciosWP } from './src/lib/wordpress/portal';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}

/** Adelanta el reloj que mira la memoria de respuestas. */
function adelantar(ms) {
  const real = Date.now;
  Date.now = () => real() + ms;
  return () => { Date.now = real; };
}

const avisos = console.warn;
console.warn = () => {};
after(() => { console.warn = avisos; });

test('si el gestor falla después de una lectura buena, se sigue sirviendo la última configuración', async () => {
  estado.roto = false;
  const { videosWP, anunciosWP } = await cargar('ultima-buena');
  assert.equal((await videosWP()).length, 1);
  const izquierda = (await anunciosWP()).find((s) => s.id === 'izq-1');
  assert.equal(izquierda.media.length, 1);
  estado.roto = true;
  const volver = adelantar(31_000);
  try {
    assert.equal((await videosWP()).length, 1, 'los vídeos no desaparecen por un fallo');
    assert.equal((await anunciosWP()).find((s) => s.id === 'izq-1').media.length, 1, 'la publicidad tampoco');
    // Y el reintento de fondo falla sin tirar nada.
    await new Promise((r) => setTimeout(r, 50));
    assert.equal((await anunciosWP()).find((s) => s.id === 'izq-1').media.length, 1);
  } finally {
    volver();
  }
});

test('sin ninguna lectura buena: la publicidad avisa del fallo (para no guardarla vacía) y ajustes y vídeos salen de fábrica', async () => {
  estado.roto = true;
  const { ajustesWP, videosWP, anunciosWP } = await cargar('sin-nada');
  await assert.rejects(anunciosWP(), 'la publicidad no se inventa huecos vacíos como si fueran buenos');
  assert.deepEqual(await videosWP(), []);
  const ajustes = await ajustesWP();
  assert.equal(typeof ajustes, 'object');
  assert.equal(ajustes.contactoEmail, 'redaccion@grupoactualidadalmanzora.com');
});
