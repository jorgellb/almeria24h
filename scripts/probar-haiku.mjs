// El redactor de guardia con Claude Haiku 5.5 (23-dic): qué se le manda a Anthropic,
// cuándo contesta la reserva gratuita y cuándo es mejor no contestar. Contra un
// Anthropic y un OpenRouter de mentira, sin red ni claves de verdad.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { build } from 'esbuild';

let servidor;
let base;
let aHaiku = [];
let aReserva = 0;
/** Qué contesta Anthropic: { estado, cuerpo } */
let plan;

const mensaje = (texto, fin = 'end_turn') => ({
  estado: 200,
  cuerpo: {
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: fin, stop_sequence: null,
    content: texto === null ? [] : [{ type: 'text', text: texto }],
    usage: { input_tokens: 900, output_tokens: 80 },
  },
});
const fallo = (estado, tipo) => ({ estado, cuerpo: { type: 'error', error: { type: tipo, message: `fallo ${estado}` } } });

const CLAVES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'OPENROUTER_API_KEY', 'OPENROUTER_URL'];
const antes = Object.fromEntries(CLAVES.map((c) => [c, process.env[c]]));

before(async () => {
  servidor = createServer(async (req, res) => {
    let cuerpo = '';
    for await (const trozo of req) cuerpo += trozo;
    res.setHeader('content-type', 'application/json');
    if (req.url.startsWith('/v1/messages')) {
      aHaiku.push({ peticion: JSON.parse(cuerpo), clave: req.headers.authorization });
      res.writeHead(plan.estado);
      return res.end(JSON.stringify(plan.cuerpo));
    }
    aReserva += 1;
    return res.end(JSON.stringify({ choices: [{ message: { content: 'respuesta de la reserva' } }] }));
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  for (const c of CLAVES) {
    if (antes[c] === undefined) delete process.env[c];
    else process.env[c] = antes[c];
  }
});

beforeEach(() => {
  aHaiku = [];
  aReserva = 0;
  plan = mensaje('Contestado por Haiku.');
  process.env.ANTHROPIC_API_KEY = 'clave-de-anthropic';
  process.env.ANTHROPIC_BASE_URL = base;
  process.env.OPENROUTER_API_KEY = 'clave-de-openrouter';
  process.env.OPENROUTER_URL = `${base}/openrouter`;
});

/** Recién cargado en cada prueba: ni el cupo ni los modelos apartados pasan de una a otra. */
async function redactor() {
  const salida = new URL('../node_modules/.cache/probar-haiku/redactor.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export * from './src/lib/asistente/redactor'; export { CUPO_LECTORES, CupoAgotadoError, SinClaveError } from './src/lib/asistente/openrouter';",
      resolveDir: new URL('..', import.meta.url).pathname,
      loader: 'ts',
    },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}

const PREGUNTA = { sistema: 'Eres el asistente.', usuario: 'Resume esto.', maximoTokens: 400, temperatura: 0.2 };

test('pregunta a Haiku 5.5, sin pensar y sin temperatura, que ese modelo la rechaza', async () => {
  const { preguntarAlRedactor } = await redactor();
  assert.equal(await preguntarAlRedactor(PREGUNTA), 'Contestado por Haiku.');
  assert.equal(aHaiku.length, 1);
  const { peticion, clave } = aHaiku[0];
  assert.equal(clave, 'Bearer clave-de-anthropic');
  assert.equal(peticion.model, 'claude-haiku-5-5');
  assert.equal(peticion.system, 'Eres el asistente.');
  assert.deepEqual(peticion.messages, [{ role: 'user', content: 'Resume esto.' }]);
  assert.deepEqual(peticion.thinking, { type: 'disabled' });
  assert.deepEqual(peticion.output_config, { effort: 'low' });
  for (const p of ['temperature', 'top_p', 'top_k']) assert.equal(p in peticion, false, `${p} da un 400`);
  // La noticia más larga publicada (19.000 caracteres) tiene que caber traducida.
  assert.ok(peticion.max_tokens >= 7000, `solo ${peticion.max_tokens} tokens: una noticia larga saldría cortada`);
  assert.equal(aReserva, 0);
});

test('sin clave de Anthropic contesta la reserva, como hasta ahora', async () => {
  const { preguntarAlRedactor, hayRedactor } = await redactor();
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(hayRedactor(), true);
  assert.equal(await preguntarAlRedactor(PREGUNTA), 'respuesta de la reserva');
  assert.equal(aHaiku.length, 0);
});

test('con la clave de Anthropic basta: no hace falta la de OpenRouter', async () => {
  const { preguntarAlRedactor, hayRedactor, SinClaveError } = await redactor();
  delete process.env.OPENROUTER_API_KEY;
  assert.equal(hayRedactor(), true);
  assert.equal(await preguntarAlRedactor(PREGUNTA), 'Contestado por Haiku.');
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(hayRedactor(), false);
  await assert.rejects(preguntarAlRedactor(PREGUNTA), SinClaveError);
});

test('si Haiku falla (sin saldo, clave mala, saturado), se niega o no dice nada, contesta la reserva', async () => {
  const { preguntarAlRedactor } = await redactor();
  const casos = [
    fallo(400, 'invalid_request_error'), fallo(401, 'authentication_error'), fallo(429, 'rate_limit_error'),
    fallo(529, 'overloaded_error'), mensaje('A medias', 'refusal'), mensaje(null), mensaje('   '),
  ];
  for (const caso of casos) {
    plan = caso;
    assert.equal(await preguntarAlRedactor(PREGUNTA), 'respuesta de la reserva', JSON.stringify(caso.cuerpo).slice(0, 120));
  }
  assert.equal(aReserva, casos.length);
});

test('una respuesta cortada por el tope no se da por buena ni pasa a la reserva, que la cortaría antes', async () => {
  const { preguntarAlRedactor } = await redactor();
  plan = mensaje('The Junta has announced that the', 'max_tokens');
  await assert.rejects(preguntarAlRedactor(PREGUNTA), /cortad/);
  assert.equal(aReserva, 0);
});

test('gasta del cupo de lectores, el mismo que el agente comercial', async () => {
  const { preguntarAlRedactor, CUPO_LECTORES, CupoAgotadoError } = await redactor();
  for (let i = 0; i < CUPO_LECTORES.porMinuto; i++) await preguntarAlRedactor(PREGUNTA);
  await assert.rejects(preguntarAlRedactor(PREGUNTA), CupoAgotadoError);
  assert.equal(aHaiku.length, CUPO_LECTORES.porMinuto);
});

/*
  Sin esta regla, Haiku redondeaba: en la versión fácil, los 3,2 km de un bulevar salieron
  «tres kilómetros y medio» y 11 de 25 respuestas cambiaban alguna cifra; con ella, ninguna (23-dic).
*/
test('las cuatro instrucciones mandan copiar las cifras sin redondear', async () => {
  const { outputFiles } = await build({ entryPoints: ['src/lib/asistente/prompts.ts'], bundle: true, format: 'esm', write: false });
  const p = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
  const todas = [p.explicarFacil('T', 'x'), p.traducir('T', 'x', 'en'), p.responderConArchivo('p', 'x'), p.responderPregunta('T', 'x', 'p')];
  for (const { sistema } of todas) assert.match(sistema, /cifras[^.]*exactamente como están[^.]*sin redondear/);
});
