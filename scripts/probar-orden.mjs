// El orden de la redacción (16-dic): la web sigue el de «Entradas → Ordenar» del gestor
// (Post Types Order), como la web de siempre, y no la fecha.
// Uso: node --test scripts/probar-orden.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { porOrdenEditorial, ordenarPorRedaccion, marcarPortada, agruparPorPeriodo } from '../src/lib/ordenEditorial.ts';

const ids = (lista) => lista.map((x) => x.id);

test('manda el orden de la redacción y la fecha solo desempata, como Post Types Order', () => {
  const lista = [
    { id: 'turre', orden: 30, publishedAt: '2026-12-14T15:03:12Z' },
    { id: 'mojacar', orden: 29, publishedAt: '2026-12-13T17:27:52Z' },
    { id: 'empate-nueva', orden: 30, publishedAt: '2026-12-15T09:00:00Z' },
  ];
  assert.deepEqual(ids(ordenarPorRedaccion(lista)), ['mojacar', 'empate-nueva', 'turre']);
  // No cambia la lista de entrada.
  assert.deepEqual(ids(lista), ['turre', 'mojacar', 'empate-nueva']);
});

test('sin orden del gestor, por fecha (lo más nuevo primero)', () => {
  const lista = [
    { id: 'vieja', publishedAt: '2026-12-01T10:00:00Z' },
    { id: 'nueva', publishedAt: '2026-12-10T10:00:00Z' },
  ];
  assert.deepEqual(ids(ordenarPorRedaccion(lista)), ['nueva', 'vieja']);
  assert.ok(porOrdenEditorial(lista[1], lista[0]) < 0);
});

test('las piezas de los bloques, que llevan «fecha» y no «publishedAt», se ordenan igual', () => {
  const lista = [
    { id: 'argar', orden: 18, fecha: '2026-09-14T09:32:05Z' },
    { id: 'sotomayor', orden: 5, fecha: '2026-11-04T10:23:43Z' },
    { id: 'sin-fecha', orden: 40, fecha: null },
  ];
  assert.deepEqual(ids(ordenarPorRedaccion(lista)), ['sotomayor', 'argar', 'sin-fecha']);
});

test('la apertura automática es la primera del orden fuera de los bloques propios; el teletipo, lo último por hora', () => {
  const esDeBloque = (a) => a.category === 'mancomunidad';
  const lista = [
    { id: 'sotomayor', category: 'mancomunidad', orden: 5, publishedAt: '2026-11-04T10:23:43Z' },
    { id: 'pateras', category: 'sucesos', orden: 28, publishedAt: '2026-12-15T19:04:59Z' },
    { id: 'garrucha', category: 'noticias', orden: 29, publishedAt: '2026-12-15T14:44:41Z' },
    { id: 'mojacar', category: 'noticias', orden: 31, publishedAt: '2026-12-13T17:27:52Z' },
    { id: 'turre', category: 'noticias', orden: 32, publishedAt: '2026-12-14T15:03:12Z' },
    { id: 'huercal', category: 'noticias', orden: 33, publishedAt: '2026-12-14T15:16:40Z' },
    // Recién publicada y aún sin colocar: el plugin le da 0 y sube arriba del todo.
    { id: 'recien', category: 'noticias', orden: 0, publishedAt: '2026-12-16T08:00:00Z' },
  ];
  const portada = marcarPortada(lista, esDeBloque);
  assert.deepEqual(ids(portada), ['recien', 'sotomayor', 'pateras', 'garrucha', 'mojacar', 'turre', 'huercal']);
  assert.deepEqual(ids(portada.filter((a) => a.isLead)), ['recien']);
  // Las cinco más recientes por hora, estén donde estén en el orden.
  assert.deepEqual(ids(portada.filter((a) => a.isBreaking)).sort(), ['garrucha', 'huercal', 'pateras', 'recien', 'turre']);
});

test('por días, meses o años: del periodo más reciente al más antiguo, y dentro, el orden de la redacción', () => {
  // Ya en el orden de la redacción: la del 13 está colocada entre dos del 14.
  const lista = [
    { id: 'pateras', publishedAt: '2026-12-15T19:04:59Z' },
    { id: 'turre', publishedAt: '2026-12-14T15:03:12Z' },
    { id: 'mojacar', publishedAt: '2026-12-13T17:27:52Z' },
    { id: 'huercal', publishedAt: '2026-12-14T15:16:40Z' },
  ];
  const dias = agruparPorPeriodo(lista, (p) => p.publishedAt.slice(0, 10));
  // El 14 no se parte en dos: un solo grupo, con sus piezas en el orden de la redacción.
  assert.deepEqual(dias.map((d) => [d.clave, ids(d.piezas)]),
    [['2026-12-15', ['pateras']], ['2026-12-14', ['turre', 'huercal']], ['2026-12-13', ['mojacar']]]);
  assert.deepEqual(agruparPorPeriodo([], (p) => p.publishedAt), []);
});

test('la noticia de WordPress lleva su orden hasta la tarjeta de la portada', async () => {
  const salida = new URL('../node_modules/.cache/probar-orden/conversion.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export { aEntrada } from './src/lib/wordpress/noticias';\nexport { entradaAArticulo } from './src/lib/cms/aArticulo';",
      resolveDir: new URL('..', import.meta.url).pathname,
      loader: 'ts',
    },
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    logLevel: 'silent',
  });
  const { aEntrada, entradaAArticulo } = await import(`${salida.href}?${Date.now()}`);
  const post = {
    id: 23668, slug: 'pateras-carboneras-inmigrantes', status: 'publish', categories: [],
    date_gmt: '2026-12-15T18:04:59', modified_gmt: '2026-12-15T18:04:59',
    title: { rendered: 'Dos nuevas pateras en Carboneras' }, excerpt: { rendered: '' },
    almanzora: { entradilla: null, firma: null, entrevistado: null, relacionadas: [],
      seo: { titulo: null, descripcion: null, noindex: false }, orden: 28 },
  };
  const entrada = aEntrada(post, new Map(), true);
  assert.equal(entrada.orden, 28);
  assert.equal(entradaAArticulo(entrada).orden, 28);
  // Un gestor anterior, sin el dato: no se inventa un orden.
  const { orden: _quitado, ...sinOrden } = post.almanzora;
  assert.equal(aEntrada({ ...post, almanzora: sinOrden }, new Map(), true).orden, undefined);
});
