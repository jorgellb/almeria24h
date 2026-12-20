// Fase 6 del plan SEO (18-dic): título y descripción para los buscadores.
// Uso: node --test scripts/probar-seo-metadatos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-seo/metadatos.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/seo/metadatos.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { anchoDeTitulo, descripcionDeNoticia, recortarDescripcion, primerosParrafos, tituloDeNoticia, tituloDePodcast, MARCA } =
  await import(`${salida.href}?${Date.now()}`);

const AHORA = new Date('2026-12-18T12:00:00Z');
const ARCHIVO = '2026-01-10T09:00:00Z';

test('la anchura del título se mide como el motor del plan', () => {
  // Medido con Liberation Sans a 20 px (scripts/comun.py): 955 px.
  assert.equal(
    anchoDeTitulo('El avance del incendio de Los Gallardos obliga a evacuar cuatro barriadas de Bédar | Actualidad Almanzora'),
    956
  );
  assert.equal(anchoDeTitulo(''), 0);
});

test('lo que escribe la redacción en Rank Math manda siempre', () => {
  assert.equal(descripcionDeNoticia({ manual: 'Escrita a mano.', entradilla: 'Otra cosa', cuerpoHtml: '<p>x</p>' }), 'Escrita a mano.');
  assert.equal(
    tituloDeNoticia({ titular: 'ÚLTIMA HORA: algo', manual: 'Título a mano', publicada: ARCHIVO, ahora: AHORA }),
    'Título a mano'
  );
});

test('la descripción se corta por frases enteras, nunca a media palabra', () => {
  const texto =
    'El puerto de Garrucha se convirtió este domingo en el escenario de un fenómeno tan sorprendente como desconcertante. Decenas de peces comenzaron a saltar de manera inesperada sobre el asfalto del muelle.';
  assert.equal(
    recortarDescripcion(texto),
    'El puerto de Garrucha se convirtió este domingo en el escenario de un fenómeno tan sorprendente como desconcertante.'
  );
  // Una primera frase demasiado larga se corta en una palabra, con «…».
  const larga = `${'palabra '.repeat(40)}fin.`;
  const corta = recortarDescripcion(larga);
  assert.ok(corta.length <= 160 && corta.endsWith('palabra…'), corta);
  assert.ok(!/\s…$/.test(corta));
  // Un texto que ya cabe se queda entero, sin puntos suspensivos.
  assert.equal(recortarDescripcion('Anuncian movilizaciones y piden al Gobierno “que no se autorice”'), 'Anuncian movilizaciones y piden al Gobierno “que no se autorice”');
  // La comilla que cierra se queda; la que abre y no se cierra, fuera.
  const relleno = (final) => `${'Vecinos y regantes de la comarca '.repeat(5)}${final}`.slice(-159);
  const cierra = recortarDescripcion(`${relleno('la llaman la "desaladora de la vergüenza"')} y nadie lo discute ya en el pueblo`);
  assert.ok(cierra.endsWith('"desaladora de la vergüenza"…') && cierra.length === 160, cierra);
  const partida = recortarDescripcion(`${relleno('la llaman la «desalad')}ora de la vergüenza» y nadie lo discute ya en el pueblo`);
  assert.ok(partida.endsWith('regantes de la comarca la llaman…'), partida); // ni media palabra ni «la» colgando
  const coma = recortarDescripcion(`${relleno('la llaman,')} desde siempre, la desaladora de la vergüenza y nadie lo discute ya`);
  assert.ok(coma.endsWith('la llaman…'), coma);
});

test('sin firma delante, sin pies de foto ni llamadas', () => {
  assert.equal(
    descripcionDeNoticia({
      cuerpoHtml:
        '<p>PEDRO PERALES LARIOS* Gracias a títulos como ‘La faca’ podemos saber cómo vivían nuestros antepasados que se dedicaban a las faenas agrícolas.</p>',
    }),
    'Gracias a títulos como ‘La faca’ podemos saber cómo vivían nuestros antepasados que se dedicaban a las faenas agrícolas.'
  );
  assert.equal(
    primerosParrafos(
      '<p>Foto de familia de la firma de los convenios de regadío en la Diputación.</p><p>VEA NUESTRA PORTADA DE HOY</p><p>Nuestros regantes saludan los 40 millones de euros anunciados por el Gobierno.</p>'
    ),
    'Nuestros regantes saludan los 40 millones de euros anunciados por el Gobierno.'
  );
  // «Por Navidad» no es una firma: no se quita.
  assert.equal(
    recortarDescripcion('Por Navidad el Ayuntamiento organiza un mercado en la plaza. Habrá puestos de artesanía.'),
    'Por Navidad el Ayuntamiento organiza un mercado en la plaza. Habrá puestos de artesanía.'
  );
  assert.equal(recortarDescripcion('Por Juan Pérez Gómez. El pleno aprobó ayer el presupuesto.'), 'El pleno aprobó ayer el presupuesto.');
});

test('entradilla con sustancia primero; si no, el cuerpo', () => {
  const entradilla = 'Jerónimo Parra pedirá al próximo Gobierno de España celeridad con las obras pendientes en la comarca.';
  assert.equal(descripcionDeNoticia({ entradilla, cuerpoHtml: '<p>Otro texto más largo que la entradilla de la noticia.</p>' }), entradilla);
  assert.equal(
    descripcionDeNoticia({ entradilla: 'Corta', cuerpoHtml: '<p>El texto de la noticia, que sí dice lo que pasó en el pleno.</p>' }),
    'El texto de la noticia, que sí dice lo que pasó en el pleno.'
  );
  // Texto suelto, sin párrafos ni shortcodes.
  assert.equal(
    descripcionDeNoticia({ cuerpoHtml: '[aal_flipbook id="3"] El cuerpo sin párrafos también tiene algo que contar.' }),
    'El cuerpo sin párrafos también tiene algo que contar.'
  );
  assert.equal(descripcionDeNoticia({ cuerpoHtml: '' }), '');
  // Entidades del HTML decodificadas.
  assert.equal(
    descripcionDeNoticia({ cuerpoHtml: '<p>Garrucha &amp; Vera firman el convenio &laquo;del agua&raquo; esta mañana en el puerto.</p>' }),
    'Garrucha & Vera firman el convenio «del agua» esta mañana en el puerto.'
  );
});

test('una noticia de esta semana lleva su titular tal cual', () => {
  const titular = 'ÚLTIMA HORA: el avance del incendio de Los Gallardos obliga a evacuar cuatro barriadas de Bédar';
  assert.equal(tituloDeNoticia({ titular, publicada: '2026-12-15T08:00:00Z', ahora: AHORA }), `${titular} | ${MARCA}`);
  assert.equal(tituloDeNoticia({ titular, publicada: null, ahora: AHORA }), `${titular} | ${MARCA}`);
});

test('en el archivo: sin «Última hora» y con la etiqueta en tipo frase', () => {
  assert.equal(
    tituloDeNoticia({
      titular: 'ÚLTIMA HORA: el avance del incendio de Los Gallardos obliga a evacuar cuatro barriadas de Bédar',
      publicada: ARCHIVO,
      ahora: AHORA,
    }),
    `El avance del incendio de Los Gallardos obliga a evacuar cuatro barriadas de Bédar | ${MARCA}`
  );
  assert.equal(
    tituloDeNoticia({ titular: 'PROGRAMA ESPECIAL: Violenta muerte de un niño en Garrucha', publicada: ARCHIVO, ahora: AHORA }),
    `Programa especial: Violenta muerte de un niño en Garrucha | ${MARCA}`
  );
  // Una sigla no es una etiqueta.
  assert.equal(
    tituloDeNoticia({ titular: 'TSJA: los concejales de IU Turre son tránsfugas', publicada: ARCHIVO, ahora: AHORA }),
    `TSJA: los concejales de IU Turre son tránsfugas | ${MARCA}`
  );
});

test('en el archivo: quién habla y dónde, si el titular no lo dice', () => {
  assert.equal(
    tituloDeNoticia({
      titular: '“El alma existe y está en el cerebro”',
      publicada: ARCHIVO,
      ahora: AHORA,
      esEntrevista: true,
      entrevistado: 'Antonio Huete',
      secciones: ['entrevistas', 'vera'],
    }),
    '“El alma existe y está en el cerebro” | Entrevista a Antonio Huete'
  );
  assert.equal(
    tituloDeNoticia({ titular: 'El Carnaval de los abrazos de Overa', publicada: ARCHIVO, ahora: AHORA, secciones: ['huercal-overa', 'cultura'] }),
    'El Carnaval de los abrazos de Overa | Huércal-Overa'
  );
  // Si ya dice dónde, o es de varios municipios, se queda la marca.
  assert.equal(
    tituloDeNoticia({ titular: 'Hallan sin vida al hombre arrastrado por la riada en Cuevas del Almanzora', publicada: ARCHIVO, ahora: AHORA, secciones: ['cuevas-del-almanzora'] }),
    `Hallan sin vida al hombre arrastrado por la riada en Cuevas del Almanzora | ${MARCA}`
  );
  assert.equal(
    tituloDeNoticia({ titular: 'El covid bajo mínimos', publicada: ARCHIVO, ahora: AHORA, secciones: ['vera', 'garrucha'] }),
    `El covid bajo mínimos | ${MARCA}`
  );
  // Las columnas de opinión no se tocan.
  assert.equal(
    tituloDeNoticia({ titular: '"Gobernar con menos de lo que te corresponde"', publicada: ARCHIVO, ahora: AHORA, esOpinion: true, secciones: ['lubrin'] }),
    `"Gobernar con menos de lo que te corresponde" | ${MARCA}`
  );
  // Si no cabe en el resultado, se queda la marca.
  const largo = 'Una noticia con un titular larguísimo que ya ocupa todo el ancho del resultado de búsqueda de escritorio';
  assert.equal(tituloDeNoticia({ titular: largo, publicada: ARCHIVO, ahora: AHORA, secciones: ['zurgena'] }), `${largo} | ${MARCA}`);
});

test('el título del podcast lleva la fecha escrita y la emisora entera', () => {
  assert.equal(
    tituloDePodcast({ titulo: 'Informativo 17/12/2026', tipo: 'informativo', publicada: '2026-12-17T11:00:00Z' }),
    'Informativo del 17 de diciembre de 2026 | Radio Actualidad Almanzora'
  );
  assert.equal(
    tituloDePodcast({ titulo: 'Agenda Cultural 13/10/026', tipo: 'agenda', publicada: '2026-10-13T09:00:00Z' }),
    'Agenda Cultural del 13 de octubre de 2026 | Radio Actualidad Almanzora'
  );
  // Publicado al día siguiente pasada la medianoche: vale la fecha del título.
  assert.equal(
    tituloDePodcast({ titulo: 'Informativo 16/12/2026', tipo: 'informativo', publicada: '2026-12-16T23:30:00Z' }),
    'Informativo del 16 de diciembre de 2026 | Radio Actualidad Almanzora'
  );
  // Errata en el título (junio en vez de febrero): manda el día de publicación.
  assert.equal(
    tituloDePodcast({ titulo: 'Informativo 16/06/2026', tipo: 'informativo', publicada: '2026-02-16T10:00:00Z' }),
    'Informativo del 16 de febrero de 2026 | Radio Actualidad Almanzora'
  );
  // Sin fecha en el título.
  assert.equal(
    tituloDePodcast({ titulo: 'Agenda Cultural', tipo: 'agenda', publicada: '2026-07-03T09:00:00Z' }),
    'Agenda Cultural del 3 de julio de 2026 | Radio Actualidad Almanzora'
  );
  // Otra emisión: su título y la emisora.
  assert.equal(tituloDePodcast({ titulo: 'Especial Feria de Vera', tipo: 'otro', publicada: null }), 'Especial Feria de Vera | Radio Actualidad Almanzora');
});

test('la descripción de una sección sin texto propio dice qué es y lleva el último titular', async () => {
  const { descripcionDeSeccion } = await import('../src/lib/seo/descripcionSeccion.ts');
  const titular = '“Es de vergüenza”: la oposición denuncia que el Centro de Juventud de Pulpí solo abra una hora';
  assert.equal(
    descripcionDeSeccion({ nombre: 'Garrucha', municipio: true, titular }),
    `${titular} · Las noticias de Garrucha en Actualidad Almanzora, el periódico del Levante almeriense y el Almanzora, con Radio Actualidad en directo.`
  );
  // Nunca «Todas las noticias de Noticias».
  assert.equal(
    descripcionDeSeccion({ nombre: 'Noticias', municipio: false, titular: null }),
    'Las últimas noticias del Levante almeriense y el Almanzora en Actualidad Almanzora, con Radio Actualidad en directo.'
  );
  assert.equal(
    descripcionDeSeccion({ nombre: 'Sucesos', municipio: false, titular: '  ' }),
    'Sucesos en Actualidad Almanzora: lo último de la sección en el periódico del Levante almeriense y el Almanzora, con Radio Actualidad en directo.'
  );
  // Sin titular sigue pasando de los 110 caracteres: las de antes se quedaban en 51-70.
  for (const nombre of ['Opinión', 'Mancomunidad', 'Turre']) {
    assert.ok(descripcionDeSeccion({ nombre, municipio: nombre === 'Turre', titular: null }).length > 110, nombre);
  }
});

test('la descripción por defecto del Layout es la del periódico, no la de otra web', async () => {
  const { readFileSync } = await import('node:fs');
  const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(layout, /UD Almería/);
  assert.match(layout, /description = 'Últimas noticias de Almería capital, el Almanzora y la costa, y Radio Actualidad en directo\.'/);
});

/*
  El logo mide 2.008×442 (4,5:1). WhatsApp, Facebook y X recortan la vista
  previa a 1,91:1, así que al compartir la portada, una sección o un informativo
  salía el logo cortado por los dos lados. La imagen de respaldo es una tarjeta
  con la proporción que piden, con el logo entero dentro.
*/
test('al compartir una página sin foto sale una tarjeta de 1.200×630, no el logo recortado', async () => {
  const { readFileSync } = await import('node:fs');
  const { default: sharp } = await import('sharp');
  const tarjeta = await sharp(new URL('../public/img/compartir.jpg', import.meta.url).pathname).metadata();
  assert.deepEqual([tarjeta.format, tarjeta.width, tarjeta.height], ['jpeg', 1200, 630]);
  const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  assert.match(layout, /image \?\? '\/img\/compartir\.jpg'/);
  // Con sus medidas declaradas, para que la vista previa salga a la primera y no en pequeño.
  assert.match(layout, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(layout, /<meta property="og:image:height" content="630" \/>/);
});

/*
  20-dic: la sección de un pueblo se llamaba solo «Pulpí»; quien busca
  «noticias de Pulpí» no encontraba esa palabra en ninguna parte.
*/
test('la sección de un pueblo se titula «Pulpí: noticias y última hora» y se encabeza «Noticias de Pulpí»', async () => {
  const { tituloDeSeccion, encabezadoDeSeccion } = await import('../src/lib/seo/descripcionSeccion.ts');
  assert.equal(tituloDeSeccion({ nombre: 'Pulpí', municipio: true }), 'Pulpí: noticias y última hora | Actualidad Almanzora');
  assert.equal(encabezadoDeSeccion({ nombre: 'Pulpí', municipio: true }), 'Noticias de Pulpí');
  // Si con la marca no cabe en un resultado de escritorio (600 px), sin la marca.
  assert.equal(tituloDeSeccion({ nombre: 'Cuevas del Almanzora', municipio: true }), 'Cuevas del Almanzora: noticias y última hora');
  // Las páginas del archivo, cada una con su número.
  assert.equal(tituloDeSeccion({ nombre: 'Pulpí', municipio: true, pagina: 2 }), 'Noticias de Pulpí · página 2 | Actualidad Almanzora');
  // Las de tema, como estaban.
  assert.equal(tituloDeSeccion({ nombre: 'Turismo', municipio: false }), 'Turismo | Actualidad Almanzora');
  assert.equal(tituloDeSeccion({ nombre: 'Turismo', municipio: false, pagina: 3 }), 'Turismo · página 3 | Actualidad Almanzora');
  assert.equal(encabezadoDeSeccion({ nombre: 'Turismo', municipio: false }), 'Turismo');
});

test('la página de sección usa ese título y ese encabezado (lo escrito en Rank Math sigue mandando)', async () => {
  const { readFileSync } = await import('node:fs');
  const pagina = readFileSync(new URL('../src/pages/seccion/[slug].astro', import.meta.url), 'utf8');
  assert.match(pagina, /categoria\?\.metaTitulo \?\? tituloDeSeccion\(/);
  assert.match(pagina, /\{encabezadoDeSeccion\(\{ nombre: nombreSeccion, municipio: esPueblo \}\)\}/);
});

/*
  20-dic: «almeria sucesos» y «sucesos almeria» (260 impresiones, posición 8 a
  10, un clic) llegaban a una sección titulada solo «Sucesos». Y el título de
  la portada no cabía entero en el resultado (617 px) ni decía «noticias».
*/
test('Sucesos se titula «Sucesos en Almería y el Levante»; las demás de tema, como estaban', async () => {
  const { tituloDeSeccion, encabezadoDeSeccion } = await import('../src/lib/seo/descripcionSeccion.ts');
  assert.equal(tituloDeSeccion({ nombre: 'Sucesos', municipio: false, slug: 'sucesos' }), 'Sucesos en Almería y el Levante | Actualidad Almanzora');
  // El archivo y el encabezado no cambian.
  assert.equal(tituloDeSeccion({ nombre: 'Sucesos', municipio: false, slug: 'sucesos', pagina: 2 }), 'Sucesos · página 2 | Actualidad Almanzora');
  assert.equal(encabezadoDeSeccion({ nombre: 'Sucesos', municipio: false }), 'Sucesos');
  assert.equal(tituloDeSeccion({ nombre: 'Turismo', municipio: false, slug: 'turismo' }), 'Turismo | Actualidad Almanzora');
  // La página le pasa su slug.
  const { readFileSync } = await import('node:fs');
  const pagina = readFileSync(new URL('../src/pages/seccion/[slug].astro', import.meta.url), 'utf8');
  assert.match(pagina, /categoria\?\.metaTitulo \?\? tituloDeSeccion\(\{ nombre: nombreSeccion, municipio: esPueblo, slug: slugSeccion \}\)/);
});

test('el título de la portada dice «noticias del Almanzora y el Levante» y cabe entero en el resultado', async () => {
  const { readFileSync } = await import('node:fs');
  const { ANCHO_MAXIMO } = await import('../src/lib/seo/metadatos.ts');
  const portada = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  const titulo = portada.match(/^\s*title="([^"]+)"/m)?.[1];
  assert.equal(titulo, 'Actualidad Almanzora: noticias del Almanzora y el Levante');
  assert.ok(anchoDeTitulo(titulo) <= ANCHO_MAXIMO, `${Math.round(anchoDeTitulo(titulo))} px`);
});
