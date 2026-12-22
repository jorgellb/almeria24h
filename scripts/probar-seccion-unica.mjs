/**
 * Una sola sección por noticia (el director, 21-dic: «que no salgan en Cultura noticias que no
 * son de Cultura», y lo mismo con Agricultura y Turismo). La redacción marcaba varias casillas
 * —las hermandades de Pulpí iban en Cultura y en Turismo; dos de Lucía, en Cultura y en
 * Sucesos— y la noticia salía en todos esos bloques de la portada.
 *
 *   - El gestor: un desplegable «¿En qué sección va?» en el editor (seccion.js) y las cinco
 *     casillas fuera de la lista de categorías del editor (inc/seccion.php).
 *   - La web: un bloque de sección solo coge noticias que estén en UNA de las cinco; la que
 *     está en varias sigue en «Noticias», por fecha, pero no en ningún bloque de sección.
 *
 * Uso: node --test scripts/probar-seccion-unica.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test, after } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/* ---------------- El gestor: el filtro de la lista de casillas, en PHP ---------------- */

const FICHEROS_PHP = ['scripts/probar-seccion-unica.php', 'wordpress/almanzora-astro/inc/seccion.php'];
const hay = (orden, args) => spawnSync(orden, args, { stdio: 'ignore' }).status === 0;

test('el filtro de las casillas del editor pasa sus pruebas en PHP', (t) => {
  let salida;
  try {
    if (hay('php', ['-v'])) {
      salida = execFileSync('php', [FICHEROS_PHP[0]], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } else if (hay('docker', ['image', 'inspect', 'php:8-cli'])) {
      const paquete = execFileSync('tar', ['-c', ...FICHEROS_PHP], { cwd: RAIZ });
      salida = execFileSync('docker', ['run', '-i', '--rm', '--network', 'none', 'php:8-cli', 'sh', '-c',
        `mkdir /app && cd /app && tar -x && php ${FICHEROS_PHP[0]}`], { input: paquete, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    } else {
      t.skip('ni php ni la imagen php:8-cli');
      return;
    }
  } catch (error) {
    assert.fail(`${error.stdout ?? ''}${error.stderr ?? ''}`);
  }
  const hechas = /^(\d+) pruebas, 0 fallos$/m.exec(salida);
  assert.ok(hechas && Number(hechas[1]) >= 14, salida);
});

test('el plugin carga la sección única: el filtro de la lista y el desplegable, solo en el editor de noticias', () => {
  assert.match(leer('wordpress/almanzora-astro/almanzora-astro.php'), /require_once __DIR__ \. '\/inc\/seccion\.php';/);
  const carga = leer('wordpress/almanzora-astro/inc/seccion.php');
  assert.match(carga, /add_filter\('rest_category_query'/, 'quita las casillas de la lista del editor');
  assert.match(carga, /enqueue_block_editor_assets/);
  assert.match(carga, /post_type !== 'post'/, 'solo en las noticias');
  assert.match(carga, /seccion\.js/);
  for (const dependencia of ['wp-plugins', 'wp-editor', 'wp-components', 'wp-data', 'wp-element']) {
    assert.match(carga, new RegExp(`'${dependencia}'`), `depende de ${dependencia}`);
  }
  assert.match(carga, /almanzoraSecciones/, 'le pasa al editor las cinco secciones y la categoría por defecto');
});

test('el desplegable del gestor tiene las mismas secciones que los bloques de la portada', async () => {
  const { CATEGORIAS } = await import('../src/data/categorias.ts');
  const { SLUGS_BANDAS } = await import('../src/lib/destacados.ts');
  const deLaWeb = CATEGORIAS.filter((c) => c.enMenu && !c.general && !SLUGS_BANDAS.has(c.slug)).map((c) => `${c.slug}-cat`);
  const delGestor = [...leer('wordpress/almanzora-astro/inc/seccion.php').matchAll(/'([a-z-]+-cat)'/g)].map((m) => m[1]);
  assert.deepEqual([...delGestor].sort(), [...deLaWeb].sort());
});

/* ---------------- El gestor: el desplegable, con un editor de mentira ---------------- */

const SECCIONES = [
  { id: 9, nombre: 'Agricultura' },
  { id: 26, nombre: 'Turismo' },
  { id: 27, nombre: 'Sucesos' },
  { id: 13, nombre: 'Cultura' },
  { id: 29, nombre: 'Actividades' },
];
const NOTICIAS = 25;

function editorDeMentira({ tipo = 'post', categorias = [NOTICIAS], conPanel = true, datos = true } = {}) {
  const estado = { tipo, categorias };
  const ediciones = [];
  const registrados = [];
  const crear = (tipoElemento, props, ...hijos) => ({ tipoElemento, props: props ?? {}, hijos });
  const SelectControl = function SelectControl() {};
  const Panel = function PluginDocumentSettingPanel() {};
  const select = (almacen) => {
    assert.equal(almacen, 'core/editor');
    return {
      getCurrentPostType: () => estado.tipo,
      getEditedPostAttribute: (campo) => (campo === 'categories' ? estado.categorias : undefined),
    };
  };
  const wp = {
    element: { createElement: crear },
    components: { SelectControl },
    editor: conPanel ? { PluginDocumentSettingPanel: Panel } : {},
    plugins: { registerPlugin: (nombre, opciones) => registrados.push({ nombre, opciones }) },
    data: {
      useSelect: (f) => f(select),
      useDispatch: (almacen) => {
        assert.equal(almacen, 'core/editor');
        return { editPost: (cambios) => ediciones.push(cambios) };
      },
    },
  };
  const contexto = vm.createContext({ wp });
  contexto.window = contexto;
  if (datos) contexto.almanzoraSecciones = { secciones: SECCIONES, porDefecto: NOTICIAS };
  vm.runInContext(leer('wordpress/almanzora-astro/seccion.js'), contexto);
  const pintar = () => {
    const raiz = registrados[0].opciones.render();
    if (!raiz) return null;
    assert.equal(raiz.tipoElemento, Panel);
    const desplegable = raiz.hijos.flat().find((h) => h && h.tipoElemento === SelectControl);
    return { raiz, desplegable };
  };
  return { estado, ediciones, registrados, contexto, pintar };
}

test('las cuentas del desplegable: qué sección tiene la noticia y qué categorías le quedan', () => {
  const { seccionActual, categoriasCon } = editorDeMentira().contexto.almanzoraSeccion;
  assert.equal(seccionActual([NOTICIAS], SECCIONES), 0, 'ninguna: Solo Noticias');
  assert.equal(seccionActual([NOTICIAS, 13, 38], SECCIONES), 13, 'una');
  assert.deepEqual([...seccionActual([NOTICIAS, 13, 27], SECCIONES)], [13, 27], 'varias');
  assert.deepEqual([...categoriasCon([NOTICIAS, 13, 27, 38], 27, SECCIONES, NOTICIAS)], [NOTICIAS, 38, 27], 'quita las otras secciones y deja pueblos y demás');
  assert.deepEqual([...categoriasCon([NOTICIAS, 38], 26, SECCIONES, NOTICIAS)], [NOTICIAS, 38, 26]);
  assert.deepEqual([...categoriasCon([13], 0, SECCIONES, NOTICIAS)], [NOTICIAS], 'sin ninguna categoría, la de por defecto');
  assert.deepEqual([...categoriasCon([NOTICIAS, 13], 0, SECCIONES, NOTICIAS)], [NOTICIAS], 'Solo Noticias');
  assert.deepEqual([...categoriasCon([38], 99, SECCIONES, NOTICIAS)], [38], 'una sección que no es de las cinco no se añade');
});

test('el panel «¿En qué sección va?» enseña la sección de la noticia', () => {
  const ed = editorDeMentira({ categorias: [NOTICIAS, 13, 38] });
  assert.equal(ed.registrados.length, 1);
  const { raiz, desplegable } = ed.pintar();
  assert.equal(raiz.props.title, '¿En qué sección va?');
  assert.equal(desplegable.props.value, '13');
  // Array.from y no .map: las opciones salen del contexto del editor (vm) y la comparación estricta mira de qué contexto es la lista.
  assert.deepEqual(Array.from(desplegable.props.options, (o) => o.label), ['Solo Noticias', 'Agricultura', 'Turismo', 'Sucesos', 'Cultura', 'Actividades']);
  assert.match(desplegable.props.help, /una sola/i);
});

test('una noticia sin sección sale como «Solo Noticias»', () => {
  const { desplegable } = editorDeMentira({ categorias: [NOTICIAS] }).pintar();
  assert.equal(desplegable.props.value, '0');
});

test('una noticia en varias secciones lo dice y pide elegir una', () => {
  const { desplegable } = editorDeMentira({ categorias: [NOTICIAS, 13, 27] }).pintar();
  assert.equal(desplegable.props.value, '__varias');
  const varias = desplegable.props.options[0];
  assert.equal(varias.value, '__varias');
  assert.equal(varias.disabled, true);
  assert.match(varias.label, /Sucesos y Cultura|Cultura y Sucesos/);
  assert.match(desplegable.props.help, /ningún bloque/);
});

test('elegir una sección cambia las categorías de la noticia: quita las otras cuatro', () => {
  const ed = editorDeMentira({ categorias: [NOTICIAS, 13, 27, 38] });
  ed.pintar().desplegable.props.onChange('27');
  assert.deepEqual(JSON.parse(JSON.stringify(ed.ediciones)), [{ categories: [NOTICIAS, 38, 27] }]);
  ed.estado.categorias = [13];
  ed.pintar().desplegable.props.onChange('0');
  assert.deepEqual(JSON.parse(JSON.stringify(ed.ediciones[1])), { categories: [NOTICIAS] });
});

test('fuera de las noticias (páginas, informativos) no hay panel', () => {
  assert.equal(editorDeMentira({ tipo: 'page' }).pintar(), null);
});

test('sin el panel del editor o sin las secciones no se registra nada ni falla', () => {
  assert.equal(editorDeMentira({ conPanel: false }).registrados.length, 0);
  assert.equal(editorDeMentira({ datos: false }).registrados.length, 0);
});

/* ---------------- La web: los bloques de sección con un WordPress falso ---------------- */

const CATEGORIAS_WP = [
  { id: 25, name: 'Noticias', slug: 'noticias-cat', parent: 0, count: 9 },
  { id: 9, name: 'Agricultura', slug: 'agricultura-cat', parent: 0, count: 1 },
  { id: 26, name: 'Turismo', slug: 'turismo-cat', parent: 0, count: 2 },
  { id: 27, name: 'Sucesos', slug: 'sucesos-cat', parent: 0, count: 3 },
  { id: 13, name: 'Cultura', slug: 'cultura-cat', parent: 0, count: 4 },
  { id: 29, name: 'Actividades', slug: 'actividades-cat', parent: 0, count: 0 },
  { id: 28, name: 'Mancomunidad', slug: 'mancomunidad-cat', parent: 0, count: 1 },
  { id: 37, name: 'Pulpí', slug: 'pulpi', parent: 34, count: 1 },
  { id: 34, name: 'Pueblos', slug: 'pueblos-cat', parent: 0, count: 1 },
];
const entrada = (id, slug, categories, dia) => ({
  id, slug, status: 'publish', categories, date_gmt: `2026-12-${dia}T10:00:00`, modified_gmt: `2026-12-${dia}T10:00:00`,
  title: { rendered: slug }, excerpt: { rendered: '' }, almanzora_foto: null, menu_order: 0,
});
const ENTRADAS = [
  entrada(1, 'quinta-batida-lucia', [25, 13, 27], 20),
  entrada(2, 'hermandades-pulpi', [25, 13, 26, 37], 19),
  entrada(3, 'cica-antas', [25, 13], 18),
  entrada(4, 'dolmen-turre', [13, 28], 17),
  entrada(5, 'pateras-carboneras', [27], 16),
  entrada(6, 'bulevar-mojacar', [25, 26], 15),
  entrada(7, 'regantes', [9], 14),
];
const servidor = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('content-type', 'application/json');
  res.setHeader('x-wp-totalpages', '1');
  if (url.pathname.endsWith('/categories')) return res.end(JSON.stringify(CATEGORIAS_WP));
  if (url.pathname.endsWith('/posts')) {
    const pedidas = (url.searchParams.get('categories') ?? '').split(',').filter(Boolean).map(Number);
    return res.end(JSON.stringify(ENTRADAS.filter((e) => pedidas.length === 0 || e.categories.some((c) => pedidas.includes(c)))));
  }
  res.statusCode = 404;
  res.end('[]');
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;

async function bloquesDePortada() {
  const salida = new URL('../node_modules/.cache/probar-seccion-unica/bloques.mjs', import.meta.url);
  await build({
    stdin: { contents: "export { piezasDeBloquesDePortada } from './src/lib/cms/bloquesDePortada';", resolveDir: RAIZ, loader: 'ts' },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return (await import(`${salida.href}?${Date.now()}`)).piezasDeBloquesDePortada;
}

test('en la portada, una noticia en varias secciones no entra en ningún bloque de sección', async () => {
  const piezasDeBloquesDePortada = await bloquesDePortada();
  const bloques = await piezasDeBloquesDePortada(['agricultura', 'turismo', 'sucesos', 'cultura', 'actividades'], 10);
  const slugs = (seccion) => (bloques[seccion] ?? []).map((p) => p.slug);
  // Las de Lucía (Cultura y Sucesos) y las hermandades (Cultura y Turismo) se quedan en «Noticias».
  assert.deepEqual(slugs('cultura'), ['cica-antas'], 'el dolmen sigue en su banda de Mancomunidad, no aquí');
  assert.deepEqual(slugs('sucesos'), ['pateras-carboneras']);
  assert.deepEqual(slugs('turismo'), ['bulevar-mojacar']);
  assert.deepEqual(slugs('agricultura'), ['regantes']);
  assert.deepEqual(slugs('actividades'), []);
});
