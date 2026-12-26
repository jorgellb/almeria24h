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

const { fechaLarga, anioMesDe, diaDe } = await compilar('lib/format.ts', 'format');
const { leerPagina, rutaDePagina, paginasVisibles, ultimaPagina } = await compilar('lib/seo/paginacion.ts', 'paginacion');
const { elegirRelacionadas, categoriasParaRelacionadas } = await compilar('lib/seo/relacionadas.ts', 'relacionadas');
const { autorDeNoticia, datosDeNoticia, datosDeEvento, migaDePan, datosDelSitio, ordenDeLaMiga, seccionDelArticulo, pueblosDe } = await compilar('lib/seo/datosEstructurados.ts', 'datos');
const { sinBarraFinal } = await compilar('lib/seo/barraFinal.ts', 'barra');
const { esFichaDeMunicipio } = await compilar('lib/seo/mapa.ts', 'mapa');
const { redireccionSeo, COPIAS } = await compilar('lib/seo/redirecciones.ts', 'redirecciones');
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
  // El día también: el de Nochevieja a las 23:30 de UTC aquí ya es Año Nuevo.
  assert.equal(diaDe('2026-12-31T23:30:00Z'), '2027-01-01');
  assert.equal(diaDe('2026-06-30T22:29:00Z'), '2026-07-01');
  assert.equal(diaDe('2026-12-31T22:30:00Z'), '2026-12-31');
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
  // Una firma con nombre lleva a su página de autor (fase 8); una cuenta de una palabra, no.
  assert.deepEqual(autorDeNoticia('Pedro Perales Larios', BASE), {
    '@type': 'Person', name: 'Pedro Perales Larios', url: new URL('/autor/pedro-perales-larios', BASE).href,
  });
  assert.deepEqual(autorDeNoticia('ramon', BASE), { '@type': 'Person', name: 'ramon' });
  // Con la página buena ya resuelta (la forma corta del nombre redirige), esa.
  assert.deepEqual(autorDeNoticia('Alfonso García', BASE, '/autor/alfonso-garcia-ramos'), {
    '@type': 'Person', name: 'Alfonso García', url: new URL('/autor/alfonso-garcia-ramos', BASE).href,
  });
  // Y datosDeNoticia la pasa.
  const [noticia] = datosDeNoticia({ base: BASE, url: `${BASE}vera-no-es-corinto/`, titular: 'Vera no es Corinto', firma: 'Alfonso García', paginaDeAutor: '/autor/alfonso-garcia-ramos', secciones: [] });
  assert.equal(noticia.author.url, new URL('/autor/alfonso-garcia-ramos', BASE).href);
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

// Fase 2 del plan SEO (18-dic): copias, fichas de municipio y enlaces del cuerpo.
test('los enlaces del módulo SEO del gestor llegan a la página tal cual', () => {
  // El gestor los añade relativos (inc/seo-capa.php): misma pestaña y sin rel.
  for (const destino of ['/seccion/vera', '/la-licencia-de-obras-para-el-puerto-seco-de-pulpi-podra-solicitarse-en-octubre/']) {
    const html = `<p>El pleno de <a href="${destino}">Vera</a> aprobó ayer el presupuesto.</p>`;
    assert.equal(sanitizeBody(html), html);
  }
});

test('cada noticia publicada dos veces lleva a la copia que se queda', () => {
  const zamora = 'pedro-zamora-no-es-el-alcalde-idoneo-para-garrucha';
  assert.equal(redireccionSeo(`/${zamora}/`), `/${zamora}-2/`, 'se queda la corregida');
  assert.equal(redireccionSeo(`/${zamora}`), `/${zamora}-2/`, 'también sin la barra');
  assert.equal(redireccionSeo(`/${zamora}-2/`), null, 'la que se queda no redirige');
  const sotomayor = 'la-tradicion-que-forzo-a-alvarez-de-sotomayor-a-exiliarse-desde-cuevas-a-vera';
  assert.equal(redireccionSeo(`/${sotomayor}-2/`), `/${sotomayor}/`, 'idénticas: se queda la primera');
  assert.equal(COPIAS.size, 4);
  for (const [retirada, queda] of COPIAS) {
    assert.notEqual(retirada, queda);
    assert.equal(COPIAS.has(queda), false, `sin cadenas: ${queda}`);
  }
});

test('las fichas de municipio llevan a la sección del municipio', () => {
  assert.equal(redireccionSeo('/mojacar/'), '/seccion/mojacar');
  assert.equal(redireccionSeo('/vera'), '/seccion/vera');
  assert.equal(redireccionSeo('/cuevas-del-almanzora/'), '/seccion/cuevas-del-almanzora');
  for (const ruta of ['/', '/mojacar-2/', '/vera-2/', '/seccion/mojacar', '/agenda', '/podcast/vera', '/mojacar/amp/']) {
    assert.equal(redireccionSeo(ruta), null, ruta);
  }
});

test('un enlace vacío del cuerpo desaparece sin tocar el texto', () => {
  const limpio = sanitizeBody('<p>Antes<a href="http://www.gruposedesa.com/" target="_blank" rel="noreferrer noopener"></a> después</p>');
  assert.doesNotMatch(limpio, /gruposedesa|<a\b/);
  assert.match(limpio, /Antes después/);
  assert.doesNotMatch(sanitizeBody('<p>x<a href="https://otro.example/"> &nbsp; </a>y</p>'), /<a\b/);
  // Con algo dentro, el enlace se queda, aunque la foto vaya envuelta en otra etiqueta.
  const conFoto = sanitizeBody('<p><a href="https://otro.example/"><span><img src="https://cms.actualidadalmanzora.es/wp-content/uploads/a.jpg" alt=""></span></a></p>');
  assert.match(conFoto, /href="https:\/\/otro\.example\/"/);
  assert.match(conFoto, /<img/);
  assert.match(sanitizeBody('<p><a href="https://otro.example/">texto</a></p>'), /href="https:\/\/otro\.example\/"/);
  assert.match(sanitizeBody('<p>Ver<a href="#nota">1</a></p>'), /<a href="#nota">1<\/a>/, 'un enlace con texto se queda, aunque sea corto');
});

test('un enlace copiado del escritorio de WordPress lleva a la noticia', () => {
  const desdeWww = sanitizeBody('<a href="https://www.actualidadalmanzora.es/wp-admin/post.php?post=5055&amp;action=edit">Mojácar</a>');
  assert.match(desdeWww, /href="\/\?p=5055"/);
  assert.doesNotMatch(desdeWww, /wp-admin|target=/);
  assert.match(sanitizeBody('<a href="https://cms.actualidadalmanzora.es/wp-admin/post.php?action=edit&amp;post=12">x</a>'), /href="\/\?p=12"/);
  // Lo demás del escritorio no se toca.
  assert.match(sanitizeBody('<a href="https://www.actualidadalmanzora.es/wp-admin/">x</a>'), /href="https:\/\/www\.actualidadalmanzora\.es\/wp-admin\/"/);
});

test('un evento de la agenda lleva su resumen, su dirección y que es presencial; nada que la fuente no diga (20-dic)', () => {
  const base = { id: '1', titulo: 'Teatro de otoño', url: 'https://fuente.example/evento/teatro', imagen: 'https://fuente.example/f.jpg', copias: [],
    dia: '2026-12-18', hora: '20:30', diaFin: '2026-12-20', todoElDia: false, municipio: 'Huércal-Overa', lugar: 'Teatro Villa',
    direccion: 'Calle Mayor 1', coste: '10 €', resumen: 'Tres funciones de la compañía local.' };
  const e = datosDeEvento(base);
  assert.equal(e['@type'], 'Event');
  assert.equal(e.name, 'Teatro de otoño');
  assert.equal(e.startDate, '2026-12-18T20:30:00+01:00');
  assert.equal(e.endDate, '2026-12-20');
  assert.equal(e.description, 'Tres funciones de la compañía local.');
  assert.equal(e.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
  assert.equal(e.eventStatus, 'https://schema.org/EventScheduled');
  assert.deepEqual(e.location, { '@type': 'Place', name: 'Teatro Villa',
    address: { '@type': 'PostalAddress', streetAddress: 'Calle Mayor 1', addressLocality: 'Huércal-Overa', addressRegion: 'Almería', addressCountry: 'ES' } });
  assert.deepEqual(e.image, ['https://fuente.example/f.jpg']);
  // El precio llega como texto libre («10 €», «Consultar»…): no se convierte en una oferta inventada.
  assert.equal(e.offers, undefined);

  const pelado = JSON.parse(JSON.stringify(datosDeEvento({ ...base, hora: null, diaFin: null, lugar: null, direccion: null, resumen: null, imagen: null })));
  assert.equal(pelado.startDate, '2026-12-18');
  assert.equal('endDate' in pelado || 'description' in pelado || 'image' in pelado, false);
  assert.equal(pelado.location.name, 'Huércal-Overa');
  assert.equal('streetAddress' in pelado.location.address, false);
});

/*
  20-dic: Google enseñaba noticias sueltas o la portada para «noticias vera»
  (14,1), «noticias mojacar» (37,6)… y ninguna sección de pueblo. La miga de la
  noticia llevaba a «Noticias», el cajón: ahora lleva al pueblo.
*/
const S = (slug, nombre) => ({ slug, nombre });

test('la miga de una noticia va primero a su pueblo, luego al tema y al final a los cajones', () => {
  const orden = ordenDeLaMiga([S('noticias', 'Noticias'), S('pulpi', 'Pulpí'), S('sociedad', 'Sociedad')], 'El Centro de Juventud de Pulpí');
  assert.deepEqual(orden.map((s) => s.slug), ['pulpi', 'sociedad', 'noticias']);
  assert.deepEqual(ordenDeLaMiga([S('sucesos', 'Sucesos'), S('los-gallardos', 'Los Gallardos')], 'Un incendio').map((s) => s.slug), ['los-gallardos', 'sucesos']);
  // Sin pueblo, el tema antes que el cajón.
  assert.deepEqual(ordenDeLaMiga([S('noticias', 'Noticias'), S('comarca', 'Comarca'), S('cultura', 'Cultura')], 'X').map((s) => s.slug), ['cultura', 'noticias', 'comarca']);
  // Solo cajones: como venían.
  assert.deepEqual(ordenDeLaMiga([S('noticias', 'Noticias'), S('actualidad', 'Actualidad')], 'X').map((s) => s.slug), ['noticias', 'actualidad']);
  assert.deepEqual(ordenDeLaMiga([], 'X'), []);
});

test('con dos pueblos, primero el que nombra el titular, con o sin tildes', () => {
  const dos = [S('garrucha', 'Garrucha'), S('vera', 'Vera')];
  assert.deepEqual(ordenDeLaMiga(dos, 'El cuartel de la Guardia Civil de Vera').map((s) => s.slug), ['vera', 'garrucha']);
  assert.deepEqual(ordenDeLaMiga([S('vera', 'Vera'), S('huercal-overa', 'Huércal Overa')], 'Incendio en HUERCAL-OVERA').map((s) => s.slug), ['huercal-overa', 'vera']);
  // «Vera» dentro de «Veraplayazul» no cuenta como nombrarla.
  assert.deepEqual(ordenDeLaMiga(dos, 'Veraplayazul abre').map((s) => s.slug), ['garrucha', 'vera']);
  // Si no nombra ninguno, el orden del gestor.
  assert.deepEqual(ordenDeLaMiga(dos, 'Obras en la comarca').map((s) => s.slug), ['garrucha', 'vera']);
});

test('Opinión, Entrevistas y Fiestas siguen delante del pueblo: son su casa en el periódico', () => {
  for (const casa of ['opinion', 'entrevistas', 'fiestas', 'mancomunidad']) {
    assert.equal(ordenDeLaMiga([S('vera', 'Vera'), S(casa, casa)], 'Vera').at(0).slug, casa);
  }
});

test('la sección del artículo (articleSection) es el tema; el pueblo solo si no hay tema', () => {
  assert.equal(seccionDelArticulo([S('los-gallardos', 'Los Gallardos'), S('sucesos', 'Sucesos')])?.nombre, 'Sucesos');
  assert.equal(seccionDelArticulo([S('pulpi', 'Pulpí'), S('noticias', 'Noticias')])?.nombre, 'Pulpí');
  assert.equal(seccionDelArticulo([S('noticias', 'Noticias')])?.nombre, 'Noticias');
  assert.equal(seccionDelArticulo([]), undefined);
  const [noticia, miga] = datosDeNoticia({
    base: BASE, url: `${BASE}x/`, titular: 'Un incendio en Los Gallardos',
    secciones: [S('los-gallardos', 'Los Gallardos'), S('sucesos', 'Sucesos')],
  });
  assert.equal(noticia.articleSection, 'Sucesos');
  assert.equal(miga.itemListElement[1].item, `${BASE}seccion/los-gallardos`);
});

test('la página de la noticia ordena la miga visible y la de Google igual', async () => {
  const pagina = await leer('src/pages/entrada/[slug].astro');
  assert.match(pagina, /const enLaMiga = ordenDeLaMiga\(aLaVista, tituloVisible\)/);
  assert.match(pagina, /\{enLaMiga\.map\(\(c\) =>/);
  assert.match(pagina, /secciones: enLaMiga,/);
  assert.match(pagina, /seccionDelArticulo\(enLaMiga\)/);
});

test('la lista de pueblos del pie y del menú: los catorce municipios, por orden alfabético', async () => {
  const { PUEBLOS, SLUGS_MUNICIPIO } = await compilar('data/categorias.ts', 'categorias');
  assert.equal(PUEBLOS.length, 14);
  assert.deepEqual(new Set(PUEBLOS.map((p) => p.slug)), SLUGS_MUNICIPIO);
  const nombres = PUEBLOS.map((p) => p.nombre);
  assert.deepEqual(nombres, [...nombres].sort((a, b) => a.localeCompare(b, 'es')));
  assert.deepEqual(PUEBLOS[0], { slug: 'antas', nombre: 'Antas' });
});

/*
  20-dic: al final de cada noticia, «Más noticias de Pulpí», con las palabras
  que se buscan («noticias de…»), hacia la sección de su pueblo.
*/
test('«Más noticias de…»: los pueblos de la noticia, en el orden de la miga; ninguno en una de la Mancomunidad', async () => {
  const s = (slug, nombre) => ({ slug, nombre });
  assert.deepEqual(pueblosDe([s('pulpi', 'Pulpí'), s('sociedad', 'Sociedad'), s('noticias', 'Noticias')]).map((p) => p.slug), ['pulpi']);
  assert.deepEqual(pueblosDe([s('vera', 'Vera'), s('garrucha', 'Garrucha'), s('sucesos', 'Sucesos')]).map((p) => p.slug), ['vera', 'garrucha']);
  assert.deepEqual(pueblosDe([s('cultura', 'Cultura'), s('noticias', 'Noticias')]), []);
  assert.deepEqual(pueblosDe([]), []);

  const pagina = await leer('src/pages/entrada/[slug].astro');
  assert.match(pagina, /const susPueblos = pueblosDe\(enLaMiga\)/);
  assert.match(pagina, /aria-label="Más noticias de su pueblo"/);
  assert.match(pagina, /Más noticias de \{p\.nombre\}/);
  // Las etiquetas del pie, con la misma regla que la miga: una de la Mancomunidad solo dice «Mancomunidad» (Jorge, 17-dic).
  assert.doesNotMatch(pagina, /\{suyas\.map\(/);
  assert.match(pagina, /\{enLaMiga\.length > 0 && \(\s*<footer/);
});
