// Las entradas de Opinión por dentro (16-dic): quién firma, quién es y si la foto es su retrato.
// Uso: node --test scripts/probar-opinion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { enCapital, esLaCasa, esRetrato, leerColumna } from '../src/lib/opinion.ts';

const p = (html) => `<p class="wp-block-paragraph">${html}</p>`;

test('retrato: las fotos de firma son pequeñas y cuadradas o verticales; las de tema, apaisadas', () => {
  // Medidas reales de cms: alcalde-vera.png, DOMINGO-RAMOS.jpg, lenos-napier-foto.png, clemente-flores.png.
  for (const [ancho, alto] of [[120, 120], [268, 320], [499, 496], [320, 320]]) {
    assert.equal(esRetrato(ancho, alto), true, `${ancho}×${alto}`);
  }
  // mojacar-1959-1.jpg, una de Twitter, IMG_9258.jpg y una vertical enorme que no es una firma.
  for (const [ancho, alto] of [[640, 430], [800, 418], [1600, 1200], [1200, 1600]]) {
    assert.equal(esRetrato(ancho, alto), false, `${ancho}×${alto}`);
  }
  for (const [ancho, alto] of [[null, null], [undefined, 120], [0, 0], [NaN, 5]]) {
    assert.equal(esRetrato(ancho, alto), false, 'sin medidas no se adivina');
  }
});

test('firma: los nombres gritados pasan a capital y las partículas quedan en minúscula', () => {
  assert.equal(enCapital('JOSÉ Mª MARTÍNEZ DE HARO'), 'José Mª Martínez de Haro');
  assert.equal(enCapital('ENRIQUE FERNÁNDEZ BOLEA'), 'Enrique Fernández Bolea');
  assert.equal(enCapital('Enrique Fernández Bolea'), 'Enrique Fernández Bolea', 'lo ya escrito se respeta');
  assert.equal(esLaCasa('Editor Actualidad Almanzora'), true);
  assert.equal(esLaCasa(' actualidad almanzora '), true);
  assert.equal(esLaCasa('Alfonso Garcia Ramos'), false);
});

test('columna de hoy: el nombre del primer párrafo firma y la nota del asterisco dice quién es', () => {
  const c = leerColumna(
    [p('ALFONSO GARCÍA*'), p('Siempre he considerado el ejercicio de la política…'), p('*Alfonso García es alcalde de Vera.')],
    'Alfonso Garcia Ramos'
  );
  assert.equal(c.firma, 'Alfonso García', 'manda lo que firma en el texto, no el usuario de WordPress');
  assert.equal(c.quienEs, 'Alcalde de Vera');
  assert.equal(c.nota, 'Alfonso García es alcalde de Vera.');
  assert.deepEqual(c.bloques, [p('Siempre he considerado el ejercicio de la política…')], 'ni la firma ni la nota se repiten');
});

test('columna de hoy: asterisco delante, partido entre paréntesis y el enlace a la portada vieja fuera', () => {
  const c = leerColumna(
    [
      p('*DOMINGO RAMOS'),
      p('Quienes gobernamos un ayuntamiento pequeño…'),
      p('*Domingo Ramos (PSOE) es alcalde de Lubrín. (<a href="https://www.actualidadalmanzora.es/">VEA NUESTRA PORTADA DE HOY</a>)'),
    ],
    'Editor Actualidad Almanzora'
  );
  assert.equal(c.firma, 'Domingo Ramos');
  assert.equal(c.quienEs, 'Alcalde de Lubrín');
  assert.equal(c.nota, 'Domingo Ramos (PSOE) es alcalde de Lubrín.');
  assert.equal(c.bloques.length, 1);

  const negrita = leerColumna(
    [
      p('ENRIQUE FERNÁNDEZ BOLEA*'),
      p('Son hechos consumados.'),
      p('<strong>*Enrique Fernández Bolea es cronista oficial de Cuevas del Almanzora</strong><br>(<a href="https://www.actualidadalmanzora.es/">VEA NUESTRA PORTADA DE HOY</a>)&nbsp;'),
    ],
    null
  );
  assert.equal(negrita.firma, 'Enrique Fernández Bolea');
  assert.equal(negrita.nota, 'Enrique Fernández Bolea es cronista oficial de Cuevas del Almanzora.');
  assert.equal(negrita.quienEs, 'Cronista oficial de Cuevas del Almanzora');
});

test('columna de hoy: la nota con el nombre gritado se escribe en capital; si es muy larga no va arriba', () => {
  const c = leerColumna(
    [
      p('JOSÉ IGNACIO DOMÍNGUEZ*'),
      p('El 17 de enero de 1966…'),
      p('*JOSÉ IGNACIO DOMÍNGUEZ es teniente coronel del Ejército del Aire en la reserva y abogado de Ecologistas en Acción en el caso Palomares.'),
    ],
    null
  );
  assert.equal(c.nota, 'José Ignacio Domínguez es teniente coronel del Ejército del Aire en la reserva y abogado de Ecologistas en Acción en el caso Palomares.');
  assert.equal(c.quienEs, null, 'arriba solo cabe una línea');
});

test('sin el nombre arriba, firma la nota; y si tampoco, el autor salvo que sea el periódico', () => {
  const soloNota = leerColumna(
    [p('Cuevas del Almanzora, privilegiada por un patrimonio de siglos…'), p('*Enrique Fernández Bolea es Cronista Oficial de Cuevas del Almanzora')],
    'Editor Actualidad Almanzora'
  );
  assert.equal(soloNota.firma, 'Enrique Fernández Bolea');
  assert.equal(soloNota.bloques.length, 1);

  const antigua = leerColumna([p('EL ESCRIVA DE AL-MANSUR'), p('La propaganda…')], 'CLEMENTE FLORES');
  assert.equal(antigua.firma, 'Clemente Flores');
  assert.equal(antigua.bloques.length, 2, 'un rótulo en mayúsculas sin asterisco no es una firma');
  assert.equal(antigua.nota, null);

  const pie = leerColumna([p('Fotografía* Mojácar en 1959 / Blog Almería antigua.'), p('Los años sesenta…')], 'Clemente Flores');
  assert.equal(pie.bloques.length, 2, 'un pie de foto con asterisco tampoco');

  assert.equal(leerColumna([p('Texto.')], 'Editor Actualidad Almanzora').firma, null);
  assert.equal(leerColumna([p('Texto.')], null).firma, null);
});

test('lo que no es un párrafo no se toca, y una columna que solo es la firma no se queda vacía', () => {
  const figura = '<figure class="wp-block-image"><img src="x.jpg" alt=""></figure>';
  assert.deepEqual(leerColumna([figura, p('Texto.')], 'Ana').bloques, [figura, p('Texto.')]);
  assert.deepEqual(leerColumna([p('ANA LÓPEZ*')], null).bloques, [p('ANA LÓPEZ*')]);
});

test('la entrada de WordPress trae las medidas de su foto destacada, para saber si es un retrato', async () => {
  const salida = new URL('../node_modules/.cache/probar-opinion/noticias.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export { aEntrada } from './src/lib/wordpress/noticias';",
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
  const { aEntrada } = await import(`${salida.href}?${Date.now()}`);
  const post = {
    id: 18866, slug: 'vera-no-es-corinto', status: 'publish', categories: [4],
    date_gmt: '2026-06-06T08:00:00', modified_gmt: '2026-06-06T08:00:00',
    title: { rendered: 'Vera no es Corinto' }, excerpt: { rendered: '' },
    _embedded: { 'wp:featuredmedia': [{ source_url: 'https://cms.example/alcalde-vera.png', media_details: { width: 120, height: 120 } }] },
  };
  const entrada = aEntrada(post, new Map(), false);
  assert.equal(entrada.imagenAncho, 120);
  assert.equal(entrada.imagenAlto, 120);
  assert.equal(esRetrato(entrada.imagenAncho, entrada.imagenAlto), true);
  const sinMedidas = aEntrada({ ...post, _embedded: { 'wp:featuredmedia': [{ source_url: 'https://cms.example/x.jpg' }] } }, new Map(), false);
  assert.equal(sinMedidas.imagenAncho, null);
});

test('la firma escrita al principio («NOMBRE*» o «*NOMBRE») se quita del resumen', async () => {
  const { sinFirmaEscrita } = await import('../src/lib/firma.ts');
  assert.equal(sinFirmaEscrita('ALFONSO GARCÍA* Siempre he considerado'), 'Siempre he considerado');
  assert.equal(sinFirmaEscrita('*DOMINGO RAMOS Quienes gobernamos un ayuntamiento'), 'Quienes gobernamos un ayuntamiento');
  assert.equal(sinFirmaEscrita('JOSÉ Mª MARTÍNEZ DE HARO* El otro día'), 'El otro día');
  assert.equal(sinFirmaEscrita(' *ANA LÓPEZ-RUIZ Hoy'), 'Hoy');
  // Sin asterisco, o en minúsculas, o una sola palabra: no es una firma.
  assert.equal(sinFirmaEscrita('EN ESE RASTRO que otros llaman'), 'EN ESE RASTRO que otros llaman');
  assert.equal(sinFirmaEscrita('Fotografía* Mojácar en 1959'), 'Fotografía* Mojácar en 1959');
  assert.equal(sinFirmaEscrita('PSOE* pide explicaciones'), 'PSOE* pide explicaciones');
  // Si no queda nada detrás, se deja como estaba.
  assert.equal(sinFirmaEscrita('ANA LÓPEZ*'), 'ANA LÓPEZ*');
  assert.equal(sinFirmaEscrita(''), '');
});

test('la entradilla de las tarjetas pierde la firma escrita aunque no coincida con el usuario de WordPress', async () => {
  const salida = new URL('../node_modules/.cache/probar-opinion/bloques.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export { sinFirmaDuplicada } from './src/components/BloquesDestacados';",
      resolveDir: new URL('..', import.meta.url).pathname,
      loader: 'ts',
    },
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    jsx: 'automatic',
    logLevel: 'silent',
  });
  const { sinFirmaDuplicada } = await import(`${salida.href}?${Date.now()}`);
  assert.equal(sinFirmaDuplicada('ALFONSO GARCÍA* Siempre he considerado', 'Alfonso Garcia Ramos'), 'Siempre he considerado');
  assert.equal(sinFirmaDuplicada('*DOMINGO RAMOS Quienes gobernamos', 'Editor Actualidad Almanzora'), 'Quienes gobernamos');
  assert.equal(sinFirmaDuplicada('*DOMINGO RAMOS Quienes gobernamos', null), 'Quienes gobernamos');
  // Lo que ya hacía: la firma que coincide con el autor.
  assert.equal(sinFirmaDuplicada('Clemente Flores. Mojácar en 1959', 'Clemente Flores'), 'Mojácar en 1959');
  assert.equal(sinFirmaDuplicada('Un texto cualquiera', 'Clemente Flores'), 'Un texto cualquiera');
  assert.equal(sinFirmaDuplicada(null, 'Clemente Flores'), null);
});

/*
  Las columnas antiguas (16-dic, sección de Opinión): la web vieja pegaba la
  firma al final del título con una barra («Nazionalismos JOSÉ Mª MARTÍNEZ DE
  HARO/») y a veces repetía el nombre solo en un párrafo. Catorce de las 43
  salían firmadas «Redacción».
*/
test('columna antigua: la firma pegada al título con barra firma, y el título queda limpio', () => {
  const c = leerColumna([p('La izquierda española…'), p('Esto es parte de la realidad.')], 'Actualidad Almanzora', 'Nazionalismos JOSÉ Mª MARTÍNEZ DE HARO/');
  assert.equal(c.firma, 'José Mª Martínez de Haro');
  assert.equal(c.titulo, 'Nazionalismos');
  const s = leerColumna([p('Y dijo Jesús…'), p('No quiero oír más quejas.')], 'Actualidad Almanzora', 'Del silencio de los corderos SAVONAROLA/');
  assert.equal(s.firma, 'Savonarola');
  assert.equal(s.titulo, 'Del silencio de los corderos');
  // Una barra dentro del título no es una firma.
  const a = leerColumna([p('No tardará mucho…'), p('Otra cosa.')], 'Actualidad Almanzora', '¿Animalistas o animatontas/os/es? PEPE BALLESTA/');
  assert.equal(a.titulo, '¿Animalistas o animatontas/os/es?');
  assert.equal(a.firma, 'Pepe Ballesta');
});

test('columna antigua: un título normal se queda como está', () => {
  for (const titulo of ['Vera no es Corinto', 'Inteligencia Artificial, ¿qué nos cabe esperar?', 'El 1/2 de la cuestión', 'Viaje a la ONU']) {
    assert.equal(leerColumna([p('Uno.'), p('Dos.')], 'Alfonso García', titulo).titulo, titulo);
  }
});

test('columna antigua: el párrafo que solo repite el nombre se quita del cuerpo', () => {
  const c = leerColumna(
    [p('Su historia fue inventada…'), p('JUAN LUIS PÉREZ TORNELL'), p('EL VÉRTIGO INFORMATIVO…'), p('– JUAN LUIS PÉREZ TORNELL/')],
    'Actualidad Almanzora',
    'San Dominguito del Val JUAN LUIS PÉREZ TORNELL/'
  );
  assert.equal(c.firma, 'Juan Luis Pérez Tornell');
  assert.deepEqual(c.bloques, [p('Su historia fue inventada…'), p('EL VÉRTIGO INFORMATIVO…')]);
});

test('columna antigua: los párrafos vacíos del final no tapan la nota del asterisco', () => {
  const c = leerColumna(
    [p('Cuevas del Almanzora, privilegiada…'), p('*Enrique Fernández Bolea es Cronista Oficial de Cuevas del Almanzora'), p(''), p('&nbsp;')],
    'Editor Actualidad Almanzora'
  );
  assert.equal(c.firma, 'Enrique Fernández Bolea');
  assert.equal(c.quienEs, 'Cronista Oficial de Cuevas del Almanzora');
  assert.deepEqual(c.bloques, [p('Cuevas del Almanzora, privilegiada…')]);
});

test('la silueta de relleno no es un retrato: mejor las iniciales', async () => {
  const { esSilueta } = await import('../src/lib/opinion.ts');
  assert.equal(esSilueta('https://cms.actualidadalmanzora.es/wp-content/uploads/2025/03/anonimo.png'), true);
  assert.equal(esSilueta('https://cms/wp-content/uploads/2024/01/avatar-1.jpg'), true);
  assert.equal(esSilueta('https://cms/wp-content/uploads/2026/02/juan-luis-perez-tornel.png'), false);
  assert.equal(esSilueta('https://cms/wp-content/uploads/2026/02/alcalde-vera.png'), false);
  assert.equal(esSilueta(null), false);
});
