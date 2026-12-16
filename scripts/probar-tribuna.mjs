// La sección de Opinión entera (16-dic, Jorge: «las dos cosas»): quién firma
// cada columna, sin «Redacción» de más ni la misma persona partida en dos.
// Uso: node --test scripts/probar-tribuna.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarTribuna, conCierre, firmaDelSlug, unificarFirmas } from '../src/lib/tribuna.ts';

const p = (html) => `<p>${html}</p>`;

test('la firma que solo está en la dirección se casa con las conocidas', () => {
  const conocidas = ['Juan Luis Pérez Tornell', 'Amando de Miguel', 'Clemente Flores'];
  assert.equal(firmaDelSlug('debate-presupuestario-juan-luis-perez-tornell', conocidas), 'Juan Luis Pérez Tornell');
  assert.equal(firmaDelSlug('advertencias-a-un-estudiante-de-espanol-amando-de-miguel', conocidas), 'Amando de Miguel');
  // La web vieja cortaba la dirección: «…-perez-tornel».
  assert.equal(firmaDelSlug('trasimaco-y-frankenstein-juan-luis-perez-tornel', conocidas), 'Juan Luis Pérez Tornell');
  // Un nombre en medio de la dirección no es la firma: es el tema.
  assert.equal(firmaDelSlug('clemente-flores-y-el-castillo', conocidas), null);
  assert.equal(firmaDelSlug('perro-muerto', conocidas), null);
});

test('la misma persona escrita de dos formas es una sola firma', () => {
  const mapa = unificarFirmas([
    'Clemente Flores', 'Clemente Flores Montoya', 'Clemente Flores',
    'Jose Mª Martínez de Haro', 'Jose María Martínez de Haro', 'Jose Mª Martínez de Haro',
    'Andrés Sánchez Dominguez', 'Andrés Sánchez Bonillo',
    'Lenox Napier',
  ]);
  assert.equal(mapa.get('Clemente Flores'), 'Clemente Flores Montoya');
  assert.equal(mapa.get('Clemente Flores Montoya'), 'Clemente Flores Montoya');
  assert.equal(mapa.get('Jose Mª Martínez de Haro'), 'Jose María Martínez de Haro');
  assert.equal(mapa.get('Jose María Martínez de Haro'), 'Jose María Martínez de Haro');
  // Dos segundos apellidos distintos son dos personas.
  assert.equal(mapa.get('Andrés Sánchez Dominguez'), 'Andrés Sánchez Dominguez');
  assert.equal(mapa.get('Andrés Sánchez Bonillo'), 'Andrés Sánchez Bonillo');
  assert.equal(mapa.get('Lenox Napier'), 'Lenox Napier');
});

test('un nombre corto con dos largos posibles no se junta con ninguno', () => {
  const mapa = unificarFirmas(['Juan Pérez', 'Juan Pérez Gómez', 'Juan Pérez Ruiz']);
  assert.equal(mapa.get('Juan Pérez'), 'Juan Pérez');
});

test('una entradilla cortada a media frase acaba en puntos suspensivos', () => {
  assert.equal(conCierre('…en ver el poder como un fin en'), '…en ver el poder como un fin en…');
  assert.equal(conCierre('Termina bien.'), 'Termina bien.');
  assert.equal(conCierre('¿Pregunta?'), '¿Pregunta?');
  assert.equal(conCierre('Con coma al final,'), 'Con coma al final…');
  assert.equal(conCierre('  '), '');
  // El extracto de WordPress a veces ya trae los puntos, separados.
  assert.equal(conCierre('como un fin en …'), 'como un fin en…');
});

const columna = (extra) => ({
  slug: 'una',
  titulo: 'Una columna',
  autor: 'Editor Actualidad Almanzora',
  cuerpoHtml: p('Texto.') + p('Más texto.'),
  entradilla: 'Texto.',
  imagenUrl: null,
  imagenAncho: null,
  imagenAlto: null,
  publicadaEn: '2026-01-01T10:00:00Z',
  ...extra,
});

test('la tribuna: cada columna con su firma, su título limpio y el retrato de quien firma', () => {
  const datos = armarTribuna([
    columna({
      slug: 'guia-de-perplejos',
      autor: 'Clemente Flores Montoya',
      imagenUrl: 'https://cms/clemente.png', imagenAncho: 120, imagenAlto: 120,
      publicadaEn: '2025-05-01T10:00:00Z',
    }),
    columna({
      slug: 'ensenar-mojacar',
      titulo: 'Enseñar Mojácar CLEMENTE FLORES/',
      autor: 'Actualidad Almanzora',
      imagenUrl: 'https://cms/mojacar-1959.jpg', imagenAncho: 900, imagenAlto: 777,
      entradilla: 'Los restos de la Mojácar ocupada por cristianos llegaron en pie hasta',
      publicadaEn: '2019-03-01T10:00:00Z',
    }),
    columna({ slug: 'debate-presupuestario-juan-luis-perez-tornell', autor: 'Editor Actualidad Almanzora' }),
    columna({ slug: 'la-humildad-como-soberbia', autor: 'Juan Luis Pérez Tornell' }),
    columna({ slug: 'sin-nadie', autor: 'Actualidad Almanzora' }),
  ]);

  const vieja = datos.get('ensenar-mojacar');
  assert.equal(vieja.firma, 'Clemente Flores Montoya');
  assert.equal(vieja.titulo, 'Enseñar Mojácar');
  // La foto de la columna es del tema: el retrato es el de su firma en otra columna.
  assert.equal(vieja.retrato, 'https://cms/clemente.png');
  assert.equal(vieja.entradilla, 'Los restos de la Mojácar ocupada por cristianos llegaron en pie hasta…');

  assert.equal(datos.get('debate-presupuestario-juan-luis-perez-tornell').firma, 'Juan Luis Pérez Tornell');
  assert.equal(datos.get('sin-nadie').firma, null);
  assert.equal(datos.get('sin-nadie').retrato, null);
});

test('la tribuna: la silueta de relleno no hace de retrato', () => {
  const datos = armarTribuna([
    columna({ slug: 'a', autor: 'Pedro Haro', imagenUrl: 'https://cms/uploads/anonimo.png', imagenAncho: 120, imagenAlto: 120 }),
  ]);
  assert.equal(datos.get('a').retrato, null);
});

test('la fecha de una columna es la de Madrid, también en un servidor en UTC', async () => {
  const antes = process.env.TZ;
  process.env.TZ = 'UTC';
  try {
    const { fechaDeColumna, anioDeColumna } = await import('../src/lib/fechaDeColumna.ts');
    // «Viaje al país de los sueños»: 23:03 UTC del 27 es ya el 28 en Almería.
    assert.equal(fechaDeColumna('2022-01-27T23:03:00Z'), '28 ene 2022');
    assert.equal(anioDeColumna('2025-12-31T23:30:00Z'), 2026);
    assert.equal(fechaDeColumna('2026-06-06T10:00:00Z'), '06 jun 2026');
  } finally {
    process.env.TZ = antes;
  }
});
