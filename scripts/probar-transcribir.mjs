// La transcripción de audios de Medios (16-dic): solo con OpenRouter, sin Groq.
// Uso: node --test scripts/probar-transcribir.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

let mod;
const fetchDeVerdad = globalThis.fetch;
const claveDeVerdad = process.env.OPENROUTER_API_KEY;

before(async () => {
  const salida = new URL('../node_modules/.cache/probar-transcribir/transcribir.mjs', import.meta.url);
  await build({
    entryPoints: [new URL('../src/lib/medios/transcribir.ts', import.meta.url).pathname],
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    logLevel: 'silent',
  });
  mod = await import(`${salida.href}?${Date.now()}`);
});

after(() => {
  globalThis.fetch = fetchDeVerdad;
  if (claveDeVerdad === undefined) delete process.env.OPENROUTER_API_KEY;
  else process.env.OPENROUTER_API_KEY = claveDeVerdad;
});

test('el formato sale de la extensión, y solo los que admite el servicio', () => {
  assert.equal(mod.formatoDeAudio('rueda-de-prensa.mp3'), 'mp3');
  assert.equal(mod.formatoDeAudio('Pleno Vera.M4A'), 'm4a');
  assert.equal(mod.formatoDeAudio('/ruta/con.puntos/corte.ogg'), 'ogg');
  for (const malo of ['x.php', 'x.mp3.php', 'sin-extension', '', 'x.mp4']) {
    assert.equal(mod.formatoDeAudio(malo), null, malo);
  }
});

test('la petición va en JSON, en español, con Whisper y sin pasar por Groq', () => {
  delete process.env.TRANSCRIPCION_MODELO;
  const cuerpo = mod.peticionDeTranscripcion(new Uint8Array([1, 2, 3, 250]), 'mp3');
  assert.deepEqual(cuerpo, {
    model: 'openai/whisper-large-v3',
    input_audio: { data: Buffer.from([1, 2, 3, 250]).toString('base64'), format: 'mp3' },
    language: 'es',
    temperature: 0,
    provider: { ignore: ['groq'] },
  });
  process.env.TRANSCRIPCION_MODELO = 'openai/whisper-large-v3-turbo';
  assert.equal(mod.peticionDeTranscripcion(new Uint8Array(1), 'wav').model, 'openai/whisper-large-v3-turbo');
  delete process.env.TRANSCRIPCION_MODELO;
});

test('el tope cabe en una petición: el audio en base64 no pasa de 25 MB', () => {
  assert.ok(Math.ceil(mod.MAXIMO_BYTES_AUDIO / 3) * 4 <= 25 * 1024 * 1024);
  assert.ok(mod.MAXIMO_BYTES_AUDIO >= 18 * 1000 * 1000, 'una entrevista de media hora tiene que caber');
});

test('transcribe con la clave de OpenRouter y devuelve el texto', async () => {
  process.env.OPENROUTER_API_KEY = 'prueba';
  let visto;
  globalThis.fetch = async (url, init) => {
    visto = { url: String(url), init };
    return new Response(JSON.stringify({ text: '  Hola desde el pleno ', usage: { seconds: 12.4 } }), { status: 200 });
  };
  const r = await mod.transcribirAudio(new Uint8Array([9, 9, 9]), 'mp3');
  assert.deepEqual(r, { texto: 'Hola desde el pleno', duracion: 12 });
  assert.equal(visto.url, 'https://openrouter.ai/api/v1/audio/transcriptions');
  assert.equal(visto.init.method, 'POST');
  assert.equal(visto.init.headers.Authorization, 'Bearer prueba');
  assert.equal(JSON.parse(visto.init.body).input_audio.format, 'mp3');
  assert.ok(!/groq\.com/i.test(visto.url));
});

test('sin clave no se llama a nadie; una respuesta mala o vacía es un error', async () => {
  delete process.env.OPENROUTER_API_KEY;
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas++;
    return new Response('{}', { status: 200 });
  };
  await assert.rejects(mod.transcribirAudio(new Uint8Array(1), 'mp3'), (e) => e.name === 'SinClaveError');
  assert.equal(llamadas, 0);

  process.env.OPENROUTER_API_KEY = 'prueba';
  globalThis.fetch = async () => new Response('{"error":{"message":"saturado"}}', { status: 429 });
  await assert.rejects(mod.transcribirAudio(new Uint8Array(1), 'mp3'), /429/);
  // Sin saldo para audio (OpenRouter pide 0,50 $ como mínimo) reintentar no sirve: error propio.
  globalThis.fetch = async () => new Response('{"error":{"message":"requires at least $0.50"}}', { status: 402 });
  await assert.rejects(mod.transcribirAudio(new Uint8Array(1), 'mp3'), (e) => e.name === 'SinSaldoError');
  globalThis.fetch = async () => new Response('{"text":"   "}', { status: 200 });
  await assert.rejects(mod.transcribirAudio(new Uint8Array(1), 'mp3'), /no devolvió texto/);
  await assert.rejects(mod.transcribirAudio(new Uint8Array(mod.MAXIMO_BYTES_AUDIO + 1), 'mp3'), /pesa/);
});

test('solo se baja audio de la carpeta de subidas del propio cms', () => {
  const cms = 'https://cms.actualidadalmanzora.es';
  assert.equal(mod.audioDelGestor('https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/pleno.mp3', cms), true);
  assert.equal(mod.audioDelGestor('https://cms.actualidadalmanzora.es/wp-content/uploads/2025/04/Entrevista%20Lunes.M4A', cms + '/'), true);
  for (const mala of [
    'http://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/x.mp3',
    'https://otro.example/wp-content/uploads/2026/12/x.mp3',
    'https://cms.actualidadalmanzora.es@otro.example/wp-content/uploads/x.mp3',
    'https://cms.actualidadalmanzora.es:8443/wp-content/uploads/x.mp3',
    'https://cms.actualidadalmanzora.es/wp-content/uploads/../../wp-config.php',
    'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/x.php',
    'https://cms.actualidadalmanzora.es/wp-json/almanzora/v1/x.mp3',
    'no es una dirección',
    '',
  ]) assert.equal(mod.audioDelGestor(mala, cms), false, mala);
  assert.equal(mod.audioDelGestor('https://cms.actualidadalmanzora.es/wp-content/uploads/x.mp3', ''), false, 'sin gestor, nada');
});
