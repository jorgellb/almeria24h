// Fase 1 del plan SEO (18-dic): lo que la plantilla le dice a Google.
// Uso: node --test scripts/probar-seo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

const compilar = async (fuente, nombre) => {
  const salida = new URL(`../node_modules/.cache/probar-seo/${nombre}.mjs`, import.meta.url);
  await build({
    entryPoints: [new URL(`../src/${fuente}`, import.meta.url).pathname],
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}`);
};

const leer = (ruta) => readFile(new URL(`../${ruta}`, import.meta.url), 'utf8');

const { fechaLarga, anioMesDe } = await compilar('lib/format.ts', 'format');
const { leerPagina, rutaDePagina, paginasVisibles, ultimaPagina } = await compilar('lib/seo/paginacion.ts', 'paginacion');
const { elegirRelacionadas, categoriasParaRelacionadas } = await compilar('lib/seo/relacionadas.ts', 'relacionadas');
const { autorDeNoticia, datosDeNoticia, migaDePan, datosDelSitio } = await compilar('lib/seo/datosEstructurados.ts', 'datos');
const { sinBarraFinal } = await compilar('lib/seo/barraFinal.ts', 'barra');
const { esFichaDeMunicipio } = await compilar('lib/seo/mapa.ts', 'mapa');
// sanitize-html no se deja empaquetar en ESM; Node lee el .ts tal cual, como en probar-fotos.mjs.
const { sanitizeBody } = await import('../src/lib/cms/sanitize.ts');

test('la fecha de la noticia, en la hora de Almería', () => {
  // Publicada el 1-jul a las 00:29 de aquí, que en UTC aún es 30 de junio.
  assert.equal(fechaLarga('2026-06-30T22:29:00Z'), '1 de julio de 2026');
  assert.equal(fechaLarga('2026-12-13T23:30:00Z'), '14 de diciembre de 2026');
  assert.equal(fechaLarga(new Date('2026-12-17T10:00:00Z')), '17 de diciembre de 2026');
  assert.equal(fechaLarga(null), '');
  assert.equal(fechaLarga('no es una fecha'), '');
  // Agrupar por mes: lo de la última noche de noviembre ya es diciembre aquí.
  assert.equal(anioMesDe('2026-11-30T23:30:00Z'), '2026-12');
  assert.equal(anioMesDe('2026-06-15T10:00:00Z'), '2026-06');
});

test('ninguna fecha pública se escribe sin la zona horaria', async () => {
  const PUBLICOS = [
    'src/pages/entrada/[slug].astro',
    'src/lib/format.ts',
    'src/components/Buscador.tsx',
    'src/components/Header.tsx',
    'src/components/SeccionActividades.astro',
    'src/components/SeccionSerie.tsx',
    'src/components/SeccionMancomunidad.tsx',
    'src/components/SeccionCultura.tsx',
    'src/components/TresTarjetas.tsx',
    'src/components/SeccionSucesos.tsx',
    'src/components/SeccionTurismo.tsx',
    'src/components/SeccionNoticias.tsx',
    'src/components/SeccionAgricultura.tsx',
    'src/pages/podcast/index.astro',
  ];
  for (const ruta of PUBLICOS) {
    const fuente = await leer(ruta);
    const llamadas = fuente.match(/toLocaleDateString\(\s*'es-ES',\s*\{[^}]*\}/g) ?? [];
    for (const llamada of llamadas) assert.match(llamada, /timeZone:/, `${ruta}: ${llamada}`);
    assert.doesNotMatch(fuente, /\.get(?:FullYear|Month|Date)\(\)/, `${ruta}: año, mes o día en la hora del servidor`);
  }
});

test('la paginación de las secciones: ?pagina=N, y la 1 sin parámetro', () => {
  assert.deepEqual(leerPagina(null), { pagina: 1 });
  assert.deepEqual(leerPagina('2'), { pagina: 2 });
  assert.deepEqual(leerPagina('48'), { pagina: 48 });
  for (const malo of ['1', '0', '-3', 'dos', '2.5', '02', '', '99999']) {
    assert.deepEqual(leerPagina(malo), { redirigir: true }, malo);
  }
  assert.equal(rutaDePagina('/seccion/vera', 1), '/seccion/vera');
  assert.equal(rutaDePagina('/seccion/vera', 3), '/seccion/vera?pagina=3');
  assert.equal(ultimaPagina(0, 30), 1);
  assert.equal(ultimaPagina(30, 30), 1);
  assert.equal(ultimaPagina(31, 30), 2);
  assert.equal(ultimaPagina(1462, 30), 49);
  // Primera, última, las vecinas de la actual y huecos donde se salta.
  assert.deepEqual(paginasVisibles(1, 1), [1]);
  assert.deepEqual(paginasVisibles(1, 3), [1, 2, 3]);
  assert.deepEqual(paginasVisibles(1, 49), [1, 2, 3, null, 49]);
  assert.deepEqual(paginasVisibles(25, 49), [1, null, 23, 24, 25, 26, 27, null, 49]);
  assert.deepEqual(paginasVisibles(49, 49), [1, null, 47, 48, 49]);
  // Un hueco que taparía una sola página la enseña en vez de los puntos.
  assert.deepEqual(paginasVisibles(4, 8), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(paginasVisibles(5, 49), [1, 2, 3, 4, 5, 6, 7, null, 49]);
  assert.deepEqual(paginasVisibles(6, 49), [1, null, 4, 5, 6, 7, 8, null, 49]);
});

const C = (id, slug, numEntradas) => ({ id, slug, numEntradas });

test('relacionadas: de su sección más concreta, nunca de los cajones', () => {
  const suyas = [C(1, 'noticias', 1462), C(2, 'sucesos', 324), C(3, 'garrucha', 252), C(4, 'actualidad', 80)];
  assert.deepEqual(categoriasParaRelacionadas(suyas), [3, 2]);
  // Una categoría con una sola pieza (la propia) no da para relacionadas.
  assert.deepEqual(categoriasParaRelacionadas([C(5, 'marau', 1), C(3, 'garrucha', 252)]), [3]);
  assert.deepEqual(categoriasParaRelacionadas([C(1, 'noticias', 1462)]), []);
});

test('relacionadas: las anteriores más parecidas, sin la propia', () => {
  const actual = { id: 10, titulo: 'Incendio forestal en Los Gallardos obliga a evacuar Bédar', fecha: '2026-08-20T14:00:00Z', categorias: [3, 2] };
  const pieza = (id, titulo, fecha, categorias = [3]) => ({ id, slug: `p${id}`, titulo, fecha, categorias, imagen: null });
  const candidatas = [
    pieza(10, actual.titulo, actual.fecha, [3, 2]), // la propia
    pieza(11, 'Controlado el incendio forestal de Los Gallardos', '2026-08-19T10:00:00Z', [3, 2]),
    pieza(12, 'Fiestas patronales de Garrucha 2026', '2026-08-18T10:00:00Z'),
    pieza(13, 'Nuevo incendio forestal en Antas', '2026-08-10T10:00:00Z', [2]),
    pieza(14, 'El pleno aprueba los presupuestos', '2026-08-19T12:00:00Z'),
    pieza(15, 'Un incendio forestal en Los Gallardos de hace un mes', '2026-09-01T10:00:00Z', [3, 2]), // posterior
    pieza(16, 'Corte de agua en el centro', '2026-08-01T10:00:00Z'),
  ];
  const elegidas = elegirRelacionadas(actual, candidatas, 4).map((c) => c.id);
  assert.equal(elegidas.length, 4);
  assert.ok(!elegidas.includes(10), 'nunca la propia');
  assert.ok(!elegidas.includes(15), 'con anteriores de sobra, ninguna posterior');
  assert.deepEqual(elegidas.slice(0, 2), [11, 13], 'primero las que comparten tema y palabras');
  // Si no hay bastantes anteriores, se completa con las posteriores más cercanas.
  const pocas = elegirRelacionadas(actual, [candidatas[1], candidatas[5]], 4).map((c) => c.id);
  assert.deepEqual(pocas, [11, 15]);
  assert.deepEqual(elegirRelacionadas(actual, [], 4), []);
});

const BASE = 'https://www.actualidadalmanzora.es/';

test('el autor genérico de la redacción es la organización, no una persona', () => {
  assert.deepEqual(autorDeNoticia('Editor Actualidad Almanzora', BASE), {
    '@type': 'Organization', name: 'Redacción de Actualidad Almanzora', url: BASE,
  });
  assert.deepEqual(autorDeNoticia(null, BASE), {
    '@type': 'Organization', name: 'Redacción de Actualidad Almanzora', url: BASE,
  });
  assert.equal(autorDeNoticia('Redacción', BASE)['@type'], 'Organization');
  assert.deepEqual(autorDeNoticia('Pedro Perales Larios', BASE), { '@type': 'Person', name: 'Pedro Perales Larios' });
});

test('los datos de una noticia: imagen en la propia web, editor con logo y miga de pan', () => {
  const [noticia, miga] = datosDeNoticia({
    base: BASE,
    url: `${BASE}nuevo-incendio-los-gallardos/`,
    titular: 'Un nuevo incendio forestal en Los Gallardos',
    descripcion: 'Resumen.',
    imagen: 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/08/incendio.jpg',
    publicada: '2026-08-20T14:13:50.000Z',
    editada: '2026-08-20T15:00:30.000Z',
    firma: 'Editor Actualidad Almanzora',
    secciones: [{ nombre: 'Sucesos', slug: 'sucesos' }, { nombre: 'Los Gallardos', slug: 'los-gallardos' }],
  });
  assert.equal(noticia['@type'], 'NewsArticle');
  assert.equal(noticia.headline, 'Un nuevo incendio forestal en Los Gallardos');
  assert.deepEqual(noticia.image, [`${BASE}foto/1600/2026/08/incendio.jpg`]);
  assert.equal(noticia.mainEntityOfPage, `${BASE}nuevo-incendio-los-gallardos/`);
  assert.equal(noticia.url, `${BASE}nuevo-incendio-los-gallardos/`);
  assert.equal(noticia.articleSection, 'Sucesos');
  assert.equal(noticia.author['@type'], 'Organization');
  assert.equal(noticia.publisher['@type'], 'NewsMediaOrganization');
  assert.equal(noticia.publisher.logo['@type'], 'ImageObject');
  assert.match(noticia.publisher.logo.url, /^https:\/\/www\.actualidadalmanzora\.es\//);
  assert.equal(miga['@type'], 'BreadcrumbList');
  assert.deepEqual(miga.itemListElement.map((i) => [i.position, i.name, i.item]), [
    [1, 'Portada', BASE],
    [2, 'Sucesos', `${BASE}seccion/sucesos`],
    [3, 'Un nuevo incendio forestal en Los Gallardos', `${BASE}nuevo-incendio-los-gallardos/`],
  ]);
  // Sin foto no se pone el logotipo como imagen de la noticia.
  const [sinFoto] = datosDeNoticia({ base: BASE, url: `${BASE}x/`, titular: 'X', imagen: null, secciones: [] });
  assert.equal(sinFoto.image, undefined);
  assert.equal(sinFoto.articleSection, undefined);
});

test('miga de pan de una sección y datos del sitio', () => {
  assert.deepEqual(
    migaDePan([{ nombre: 'Portada', url: BASE }, { nombre: 'Vera', url: `${BASE}seccion/vera` }]).itemListElement.map((i) => i.item),
    [BASE, `${BASE}seccion/vera`],
  );
  const sitio = datosDelSitio(BASE);
  assert.equal(sitio['@type'], 'WebSite');
  assert.equal(sitio.url, BASE);
  assert.equal(sitio.inLanguage, 'es-ES');
});

test('barra final: una sola dirección por sección, episodio y página suelta', () => {
  assert.equal(sinBarraFinal('/seccion/vera/'), '/seccion/vera');
  assert.equal(sinBarraFinal('/podcast/informativo-17-12-2026/'), '/podcast/informativo-17-12-2026');
  assert.equal(sinBarraFinal('/podcast/'), '/podcast');
  assert.equal(sinBarraFinal('/agenda/'), '/agenda');
  assert.equal(sinBarraFinal('/tiempo/'), '/tiempo');
  assert.equal(sinBarraFinal('/contacto/'), '/contacto');
  assert.equal(sinBarraFinal('/marau-9-aniversario/'), '/marau-9-aniversario');
  // Lo que ya está bien, o lo que lleva la barra por diseño (noticias, legales, páginas del gestor).
  for (const ruta of ['/', '/seccion/vera', '/nuevo-incendio-los-gallardos/', '/legal/aviso-legal/', '/fiestas-celebraciones-levante-almeriense/', '/seccion/', '/seccion/a/b/']) {
    assert.equal(sinBarraFinal(ruta), null, ruta);
  }
});

test('el mapa del sitio deja fuera las fichas de municipio vacías', () => {
  for (const slug of ['mojacar', 'garrucha', 'cuevas-del-almanzora', 'los-gallardos', 'huercal-overa']) assert.equal(esFichaDeMunicipio(slug), true, slug);
  for (const slug of ['nuevo-incendio-los-gallardos', 'playas-de-vera', 'mojacar-2']) assert.equal(esFichaDeMunicipio(slug), false, slug);
});

test('la plantilla deja a Google usar fotos grandes y leer los estilos', async () => {
  const layout = await leer('src/layouts/Layout.astro');
  assert.match(layout, /max-image-preview:large/);
  const robots = await leer('public/robots.txt');
  assert.match(robots, /^Allow: \/api\/estilos\.css$/m);
});

test('un enlace del texto al propio periódico se abre en la misma pestaña', () => {
  const propio = sanitizeBody('<p><a href="https://www.actualidadalmanzora.es/playas-de-vera/">playas</a></p>');
  assert.doesNotMatch(propio, /target=/);
  assert.match(propio, /href="https:\/\/www\.actualidadalmanzora\.es\/playas-de-vera\/"/, 'el enlace no cambia');
  assert.doesNotMatch(sanitizeBody('<a href="https://actualidadalmanzora.es/x/">x</a>'), /target=/);
  const ajeno = sanitizeBody('<a href="https://www.juntadeandalucia.es/">Junta</a>');
  assert.match(ajeno, /target="_blank"/);
  assert.match(ajeno, /rel="noopener noreferrer"/);
});
