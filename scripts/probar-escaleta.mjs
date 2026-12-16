// Pruebas de la escaleta de los informativos: el corte de los MP3 en trozos
// (src/lib/escaleta/mp3.ts) y lo que se hace con el texto
// (src/lib/escaleta/texto.ts). Uso: node --test scripts/probar-escaleta.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cabeceraTrama, inicioDelAudio, cortarTrozo } from '../src/lib/escaleta/mp3.ts';
import {
  limpiarSegmentos, aFrases, lineasParaElModelo, temasDelModelo, reloj, temaEn, parrafos, descripcionConTemas,
} from '../src/lib/escaleta/texto.ts';
import { hacerEscaleta, tipoDeEmision } from '../src/lib/escaleta/proceso.ts';

/* ---------- tramas de mentira, con cabeceras de verdad ---------- */

// MPEG-2 capa III, 96 kbps, 22 050 Hz, estéreo conjunto: como los informativos de la casa.
const INFORMATIVO = { b1: 0xf3, b2: (10 << 4) | (0 << 2), muestras: 576, frecuencia: 22050, largo: 313 };
// MPEG-1 capa III, 128 kbps, 44 100 Hz.
const MPEG1 = { b1: 0xfb, b2: (9 << 4) | (0 << 2), muestras: 1152, frecuencia: 44100, largo: 417 };

function trama(tipo, relleno = false) {
  const largo = tipo.largo + (relleno ? 1 : 0);
  const b = new Uint8Array(largo).fill(0x55);
  b[0] = 0xff; b[1] = tipo.b1; b[2] = tipo.b2 | (relleno ? 2 : 0); b[3] = 0x44;
  return b;
}
const juntar = (...partes) => {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
};
const tramas = (tipo, n) => juntar(...Array.from({ length: n }, (_, i) => trama(tipo, i % 3 === 2)));
function id3(tamano) {
  const b = new Uint8Array(10 + tamano);
  b.set([0x49, 0x44, 0x33, 4, 0, 0]);
  b[6] = (tamano >> 21) & 0x7f; b[7] = (tamano >> 14) & 0x7f; b[8] = (tamano >> 7) & 0x7f; b[9] = tamano & 0x7f;
  return b;
}

test('mp3: lee la cabecera de una trama de los informativos (MPEG-2, 96 kbps, 22 050 Hz)', () => {
  assert.deepEqual(cabeceraTrama(trama(INFORMATIVO), 0), { largo: 313, muestras: 576, frecuencia: 22050 });
  assert.deepEqual(cabeceraTrama(trama(INFORMATIVO, true), 0), { largo: 314, muestras: 576, frecuencia: 22050 });
  assert.deepEqual(cabeceraTrama(trama(MPEG1), 0), { largo: 417, muestras: 1152, frecuencia: 44100 });
  // Lo que no es cabecera: sincronía rota, capa reservada, tasa libre o prohibida, frecuencia reservada.
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0x03, 0xa0, 0x44]), 0), null);
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0xf1, 0xa0, 0x44]), 0), null);
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0xf3, 0x00, 0x44]), 0), null);
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0xf3, 0xf0, 0x44]), 0), null);
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0xf3, 0xac, 0x44]), 0), null);
  assert.equal(cabeceraTrama(new Uint8Array([0xff, 0xf3]), 0), null);
});

test('mp3: el audio empieza después de la etiqueta ID3 (la de los informativos ocupa 1.024 bytes)', () => {
  assert.equal(inicioDelAudio(juntar(id3(1014), tramas(INFORMATIVO, 3))), 1024);
  assert.equal(inicioDelAudio(tramas(INFORMATIVO, 3)), 0);
  // Basura antes de la primera trama: se busca la primera que va seguida de otra.
  assert.equal(inicioDelAudio(juntar(new Uint8Array([1, 2, 0xff, 0xf3, 9]), tramas(INFORMATIVO, 3))), 5);
  assert.equal(inicioDelAudio(new Uint8Array(50)), -1);
});

test('mp3: un trozo acaba en la última trama entera y cuenta sus muestras', () => {
  const audio = tramas(INFORMATIVO, 10); // 10 tramas, 3 con relleno: 3.133 bytes
  const corte = audio.subarray(0, 2000); // a mitad de la 7.ª
  const r = cortarTrozo(corte, false);
  assert.equal(r.muestras, 6 * 576);
  assert.equal(r.frecuencia, 22050);
  assert.equal(r.usados, 313 + 313 + 314 + 313 + 313 + 314);
  // El siguiente trozo empieza justo ahí y, siendo el último, llega al final.
  const resto = cortarTrozo(audio.subarray(r.usados), true);
  assert.equal(resto.muestras, 4 * 576);
  assert.equal(r.usados + resto.usados, audio.length);
});

test('mp3: el último trozo ignora una trama cortada al final y la basura entre tramas', () => {
  const audio = juntar(tramas(MPEG1, 4), new Uint8Array([0, 1, 2]), tramas(MPEG1, 2), trama(MPEG1).subarray(0, 100));
  const r = cortarTrozo(audio, true);
  assert.equal(r.muestras, 6 * 1152);
  assert.equal(r.usados, audio.length);
  assert.equal(r.frecuencia, 44100);
  // Un trozo sin ninguna trama no avanza: el que lo llama sabe que ha terminado.
  assert.deepEqual(cortarTrozo(new Uint8Array(10), true), { usados: 10, muestras: 0, frecuencia: 0 });
});

/* ---------- el texto ---------- */

const seg = (start, text, extra = {}) => ({ start, end: start + 4, text, no_speech_prob: 0.01, avg_logprob: -0.2, ...extra });

test('texto: fuera las alucinaciones de Whisper, el silencio y las repeticiones', () => {
  const limpios = limpiarSegmentos([
    seg(0, ' Buenas tardes, esto es Radio Actualidad.'),
    seg(4, ' Subtítulos realizados por la comunidad de Amara.org'),
    seg(8, ' ¡Suscríbete al canal!'),
    seg(12, ' Gracias.', { no_speech_prob: 0.92 }),
    seg(16, ' En Vera, el pleno aprueba el presupuesto.'),
    seg(20, ' En Vera, el pleno aprueba el presupuesto.'),
    seg(24, ' En Vera, el pleno aprueba el presupuesto.'),
    seg(28, ' Y en Garrucha...'),
    seg(32, '   '),
  ]);
  assert.deepEqual(limpios.map((s) => s.text), [
    'Buenas tardes, esto es Radio Actualidad.',
    'En Vera, el pleno aprueba el presupuesto.',
    'Y en Garrucha...',
  ]);
});

test('texto: las frases guardan el segundo con una décima y el modelo las ve con el segundo entero', () => {
  const frases = aFrases([seg(0.04, ' Hola.'), seg(125.67, ' Vera.')]);
  assert.deepEqual(frases, [[0, 'Hola.'], [125.7, 'Vera.']]);
  assert.equal(lineasParaElModelo(frases), '[0] Hola.\n[125] Vera.');
});

const FRASES = [[0, 'Sintonía.'], [12.5, 'Titulares.'], [95, 'En Vera, el pleno.'], [310.2, 'En Garrucha, el alcalde.'], [600, 'El tiempo.']];

test('texto: los temas del modelo se ajustan a la frase donde empiezan, en orden y sin repetir', () => {
  const respuesta = '```json\n{"temas":[{"t":311,"titulo":"  Garrucha: el alcalde, a juicio  ","resumen":"Será juzgado el 8 de febrero."},' +
    '{"t":0,"titulo":"Sintonía y titulares"},{"t":96,"titulo":"Vera aprueba el presupuesto","resumen":""},' +
    '{"t":96.4,"titulo":"Repetido"},{"t":9999,"titulo":"Fuera de la emisión"},{"t":"x","titulo":"Sin tiempo"},{"t":600,"titulo":""}]}\n```';
  assert.deepEqual(temasDelModelo(respuesta, FRASES, 700), [
    { t: 0, titulo: 'Sintonía y titulares', resumen: '' },
    { t: 95, titulo: 'Vera aprueba el presupuesto', resumen: '' },
    { t: 310.2, titulo: 'Garrucha: el alcalde, a juicio', resumen: 'Será juzgado el 8 de febrero.' },
  ]);
});

test('texto: titulares y resúmenes con tope de largo, y sin temas válidos es un error', () => {
  const largo = 'a'.repeat(400);
  const [tema] = temasDelModelo(JSON.stringify({ temas: [{ t: 0, titulo: largo, resumen: largo }] }), FRASES, 700);
  assert.ok(tema.titulo.length <= 120 && tema.titulo.endsWith('…'));
  assert.ok(tema.resumen.length <= 220 && tema.resumen.endsWith('…'));
  assert.throws(() => temasDelModelo('no es json', FRASES, 700), /temas/);
  assert.throws(() => temasDelModelo('{"temas":[]}', FRASES, 700), /temas/);
});

test('texto: reloj de emisión y tema que suena', () => {
  assert.equal(reloj(0), '0:00');
  assert.equal(reloj(65.9), '1:05');
  assert.equal(reloj(5349), '1:29:09');
  assert.equal(reloj(NaN), '0:00');
  const temas = [{ t: 0 }, { t: 95 }, { t: 310.2 }];
  assert.equal(temaEn(temas, 0), 0);
  assert.equal(temaEn(temas, 94.9), 0);
  assert.equal(temaEn(temas, 95), 1);
  assert.equal(temaEn(temas, 9999), 2);
  assert.equal(temaEn([{ t: 12 }], 3), -1);
  assert.equal(temaEn([], 3), -1);
});

test('texto: la transcripción se lee en párrafos que no cruzan de un tema a otro', () => {
  const frases = [[0, 'Uno.'], [10, 'Dos.'], [70, 'Tres.'], [80, 'Cuatro.'], [95, 'Cinco.'], [100, 'Seis.']];
  const temas = [{ t: 0 }, { t: 95 }];
  assert.deepEqual(parrafos(frases, temas, 60), [
    { tema: 0, t: 0, texto: 'Uno. Dos.' },
    { tema: 0, t: 70, texto: 'Tres. Cuatro.' },
    { tema: 1, t: 95, texto: 'Cinco. Seis.' },
  ]);
  // Sin escaleta, todo cuelga de «ningún tema».
  assert.equal(parrafos(frases, [], 60)[0].tema, -1);
});

test('texto: la descripción para buscadores enumera los primeros temas sin pasarse de largo', () => {
  const temas = [{ titulo: 'Sintonía y titulares' }, { titulo: 'Vera aprueba el presupuesto' }, { titulo: 'Garrucha: el alcalde, a juicio' }];
  assert.equal(
    descripcionConTemas('Informativo de Radio Actualidad del 15 de diciembre de 2026.', temas),
    'Informativo de Radio Actualidad del 15 de diciembre de 2026. En esta emisión: Vera aprueba el presupuesto; Garrucha: el alcalde, a juicio.'
  );
  const muchos = Array.from({ length: 30 }, (_, i) => ({ titulo: `Tema número ${i} con bastante texto` }));
  assert.ok(descripcionConTemas('Base.', muchos).length <= 300);
  assert.equal(descripcionConTemas('Base.', []), 'Base.');
});

/* ---------- el proceso entero, con herramientas de mentira ---------- */

function herramientas(fichero, { trozoBytes, segmentos = (n) => [{ start: 1, end: 3, text: ` Trozo ${n}.` }] } = {}) {
  const trozos = [];
  const llamadas = { temas: null };
  return {
    trozos, llamadas,
    h: {
      trozoBytes,
      async descargar(_url, desde, hasta) {
        return { bytes: fichero.subarray(desde, Math.min(hasta, fichero.length - 1) + 1), total: fichero.length };
      },
      async transcribir(audio, nombre) {
        trozos.push({ largo: audio.length, sincronia: audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0, nombre });
        return segmentos(trozos.length);
      },
      async temas(frases, emision) {
        llamadas.temas = { frases, emision };
        return [{ t: frases[0][0], titulo: 'Primero', resumen: '' }];
      },
    },
  };
}

test('proceso: el MP3 va por trozos cortados en una trama y los tiempos se suman a los de los trozos anteriores', async () => {
  const fichero = juntar(id3(1014), tramas(INFORMATIVO, 1000)); // 26,12 s de sonido en ~313 KB
  const { h, trozos, llamadas } = herramientas(fichero, { trozoBytes: 100_000 });
  const r = await hacerEscaleta({ id: 7, titulo: 'Informativo 15/12/2026', audio: 'https://cms/x.mp3', duracion: null, bytes: null }, h);
  assert.equal(trozos.length, 4);
  assert.ok(trozos.every((t) => t.sincronia && t.largo <= 100_000), 'cada trozo empieza en una trama y cabe');
  assert.equal(trozos.reduce((n, t) => n + t.largo, 0), fichero.length - 1024, 'entre todos llevan el sonido entero');
  assert.equal(trozos[0].nombre, 'emision-7-1.mp3');
  assert.equal(r.duracion, 26.1);
  // Cada trozo devuelve su frase en el segundo 1 de SU audio: en el episodio, 1 + lo que duraban los anteriores.
  const inicios = r.frases.map(([t]) => t);
  assert.equal(inicios[0], 1);
  const porTrozo = (bytes) => Math.floor(bytes / 313.4) * 576 / 22050;
  assert.ok(Math.abs(inicios[1] - (1 + porTrozo(trozos[0].largo))) < 0.2, `segundo trozo en ${inicios[1]}`);
  assert.ok(inicios.every((t, i) => i === 0 || t > inicios[i - 1]));
  assert.deepEqual(llamadas.temas.emision, { titulo: 'Informativo 15/12/2026', tipo: 'informativo', duracion: 26.1 });
  assert.deepEqual(r.temas, [{ t: 1, titulo: 'Primero', resumen: '' }]);
});

test('proceso: lo que Whisper inventa en el silencio no llega a las frases; sin voz, o sin MP3, es un fallo', async () => {
  const fichero = juntar(id3(1014), tramas(INFORMATIVO, 50));
  const amara = herramientas(fichero, { segmentos: () => [{ start: 0, text: 'Hola.' }, { start: 2, text: 'Subtítulos realizados por la comunidad de Amara.org' }] });
  const r = await hacerEscaleta({ id: 1, titulo: 'Agenda Cultural 15/12/2026', audio: 'x', duracion: null, bytes: null }, amara.h);
  assert.deepEqual(r.frases, [[0, 'Hola.']]);
  assert.equal(amara.llamadas.temas.emision.tipo, 'agenda');
  const mudo = herramientas(fichero, { segmentos: () => [{ start: 0, text: 'Amara.org' }] });
  await assert.rejects(hacerEscaleta({ id: 1, titulo: 'x', audio: 'x', duracion: null, bytes: null }, mudo.h), /voz/);
  const roto = herramientas(new Uint8Array(5000), {});
  await assert.rejects(hacerEscaleta({ id: 1, titulo: 'x', audio: 'x', duracion: null, bytes: null }, roto.h), /MP3/);
});

test('proceso: qué programa es cada emisión, por su título', () => {
  assert.equal(tipoDeEmision('Informativo 15/12/2026'), 'informativo');
  assert.equal(tipoDeEmision('Agenda Cultural 15/12/2026'), 'agenda');
  assert.equal(tipoDeEmision('Especial Feria de Vera'), 'otro');
});

test('trabajador: el tope de horas de audio al día se cumple y vuelve a empezar al día siguiente', async () => {
  const { crearPresupuesto } = await import('../src/lib/escaleta/presupuesto.ts');
  const p = crearPresupuesto(2); // dos horas al día
  const lunes = new Date('2026-12-14T10:00:00Z');
  assert.equal(p.cabe(lunes), true);
  p.gastar(5400, lunes);
  assert.equal(p.cabe(lunes), true);
  p.gastar(1800, lunes);
  assert.equal(p.cabe(lunes), false);
  assert.equal(p.msHastaManana(lunes), 14 * 3600_000);
  assert.equal(p.cabe(new Date('2026-12-15T00:00:01Z')), true);
  assert.equal(crearPresupuesto(Number.NaN).cabe(lunes), true, 'sin tope válido, el de por defecto');
});
