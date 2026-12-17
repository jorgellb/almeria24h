/**
 * Pruebas de lib/bandas.ts: cómo reparten sus piezas las bandas de Entrevistas
 * y Opinión de la portada y cómo se escribe la frase de una entrevista.
 *
 *   node --test scripts/probar-bandas.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraseDe, repartirEntrevistas, repartirOpinion, tallaDeTitular } from '../src/lib/bandas.ts';

const n = (cuantas) => Array.from({ length: cuantas }, (_, i) => i + 1);

/* La redacción, 16-dic: una abre, y dos filas de tres. */
test('Entrevistas: una abre, tres con su retrato y tres con su frase', () => {
  assert.deepEqual(repartirEntrevistas(n(8)), { abre: 1, retratos: [2, 3, 4], frases: [5, 6, 7] });
  assert.deepEqual(repartirEntrevistas(n(2)), { abre: 1, retratos: [2], frases: [] });
  assert.equal(repartirEntrevistas([]).abre, undefined);
});

/* La redacción, 16-dic: dos filas de tres columnas. */
test('Opinión: arriba la que abre y otras dos; abajo, tres', () => {
  assert.deepEqual(repartirOpinion(n(8)), { abre: 1, junto: [2, 3], debajo: [4, 5, 6] });
  assert.deepEqual(repartirOpinion(n(2)), { abre: 1, junto: [2], debajo: [] });
  assert.equal(repartirOpinion([]).abre, undefined);
});

test('una cita entera se queda sin sus comillas, sean las que sean: las pone la banda', () => {
  for (const titulo of ['“Vivir es esto”', '«Vivir es esto»', '"Vivir es esto"', ' “Vivir es esto”. ']) {
    assert.deepEqual(fraseDe(titulo), { texto: 'Vivir es esto', cita: true }, titulo);
  }
});

test('un titular que no es una cita entera se deja como está', () => {
  for (const titulo of ['Vivir es esto', '“Uno” y “dos”', '“Vivir” según Parra', 'Habla del «alma»', '“”', '']) {
    assert.deepEqual(fraseDe(titulo), { texto: titulo, cita: false }, titulo);
  }
});

test('las comillas de dentro de la cita no se tocan', () => {
  assert.deepEqual(fraseDe('“El ‘duende’ no se aprende”'), { texto: 'El ‘duende’ no se aprende', cita: true });
  assert.deepEqual(fraseDe('«El “duende” no se aprende»'), { texto: 'El “duende” no se aprende', cita: true });
});

test('el nombre delante de la cita sobra si ya se dice quién habla', () => {
  assert.deepEqual(fraseDe('Diego Ramírez: “Se emociona quien tiene corazón”', 'Diego Ramírez'), {
    texto: 'Se emociona quien tiene corazón',
    cita: true,
  });
  assert.deepEqual(fraseDe('DIEGO RAMIREZ: “Se emociona”', 'Diego Ramírez'), { texto: 'Se emociona', cita: true });
});

test('si el nombre de delante es otro, o no se sabe quién habla, se deja', () => {
  for (const nombre of ['Ana Pérez', null, undefined, '']) {
    assert.equal(fraseDe('Diego Ramírez: “Se emociona”', nombre).texto, 'Diego Ramírez: “Se emociona”', String(nombre));
  }
  // El nombre sin dos puntos es parte de la frase.
  assert.equal(fraseDe('Diego Ramírez se emociona', 'Diego Ramírez').texto, 'Diego Ramírez se emociona');
});

test('cuanto más largo el titular, más pequeña la letra', () => {
  assert.equal(tallaDeTitular('Vera no es Corinto'), 'corta');
  assert.equal(tallaDeTitular('Ni obispado ni Junta: sólo la ciudadanía'), 'media');
  assert.equal(
    tallaDeTitular('San Antonio de Padua de Cuevas del Almanzora. Elegía por un templo desaparecido'),
    'larga'
  );
});
