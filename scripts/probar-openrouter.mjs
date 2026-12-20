// La puerta a OpenRouter con modelos gratis: a cuál se pregunta, con qué
// ajustes y a cuál se salta cuando uno falla. Contra un OpenRouter de mentira
// (OPENROUTER_URL), sin red ni clave de verdad.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { build } from 'esbuild';

let servidor;
let llamadas = [];
/** Qué contesta cada modelo: { estado, contenido } o una función. */
let guion = {};

before(async () => {
  servidor = createServer(async (req, res) => {
    let cuerpo = '';
    for await (const trozo of req) cuerpo += trozo;
    const peticion = JSON.parse(cuerpo);
    llamadas.push({ peticion, autorizacion: req.headers.authorization });
    const plan = guion[peticion.model] ?? { estado: 200, contenido: `respuesta de ${peticion.model}` };
    res.writeHead(plan.estado, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify(
        plan.estado === 200
          ? { model: peticion.model, choices: [{ message: { content: plan.contenido }, finish_reason: plan.fin ?? 'stop' }] }
          : { error: { message: `fallo ${plan.estado}`, code: plan.estado, ...(plan.tipo ? { metadata: { error_type: plan.tipo } } : {}) } }
      )
    );
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  process.env.OPENROUTER_API_KEY = 'clave-de-prueba';
  process.env.OPENROUTER_URL = `http://127.0.0.1:${servidor.address().port}/api/v1/chat/completions`;
});

after(() => servidor.close());

/** Cada prueba con el módulo recién cargado: los modelos apartados no pasan de una a otra. */
async function puertaNueva() {
  const salida = new URL('../node_modules/.cache/probar-openrouter/puerta.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export { preguntarAlModelo } from './src/lib/asistente/openrouter';",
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
  llamadas = [];
  guion = {};
  delete process.env.OPENROUTER_MODELO;
  return (await import(`${salida.href}?${Date.now()}-${Math.random()}`)).preguntarAlModelo;
}

const PREGUNTA = { sistema: 'Eres el asistente.', usuario: 'Resume esto.', maximoTokens: 400 };

test('el texto va primero a GLM 5.3, gratis, pensando lo justo y con margen para ese pensar', async () => {
  const preguntar = await puertaNueva();
  assert.equal(await preguntar(PREGUNTA), 'respuesta de z-ai/glm-5.3:free');
  assert.equal(llamadas.length, 1);
  const { peticion, autorizacion } = llamadas[0];
  assert.equal(peticion.model, 'z-ai/glm-5.3:free');
  assert.deepEqual(peticion.reasoning, { effort: 'low', exclude: true });
  assert.ok(peticion.max_tokens > 400, 'sin margen, lo que piensa se come la respuesta');
  assert.equal(autorizacion, 'Bearer clave-de-prueba');
  assert.equal(peticion.models, undefined, 'la cadena la lleva el servidor, no OpenRouter');
});

test('si un modelo está saturado se pasa al siguiente, y se le aparta en la petición de después', async () => {
  const preguntar = await puertaNueva();
  guion['z-ai/glm-5.3:free'] = { estado: 429 };
  assert.equal(await preguntar(PREGUNTA), 'respuesta de nvidia/nemotron-3-ultra-550b-a55b:free');
  assert.deepEqual(llamadas.map((l) => l.peticion.model), ['z-ai/glm-5.3:free', 'nvidia/nemotron-3-ultra-550b-a55b:free']);
  // A los Nemotron hay que apagarles el pensar: si no, se les va el margen y la respuesta llega vacía.
  assert.deepEqual(llamadas[1].peticion.reasoning, { enabled: false });
  assert.equal(llamadas[1].peticion.max_tokens, 400);

  llamadas = [];
  await preguntar(PREGUNTA);
  assert.deepEqual(llamadas.map((l) => l.peticion.model), ['nvidia/nemotron-3-ultra-550b-a55b:free']);
});

test('una respuesta vacía, o un modelo que ya no existe, cuentan como fallo y se prueba el siguiente', async () => {
  const preguntar = await puertaNueva();
  guion['z-ai/glm-5.3:free'] = { estado: 200, contenido: '', fin: 'length' };
  guion['nvidia/nemotron-3-ultra-550b-a55b:free'] = { estado: 404 };
  assert.equal(await preguntar(PREGUNTA), 'respuesta de google/gemma-4-31b-it:free');
});

test('si fallan todos, el error dice el último motivo', async () => {
  const preguntar = await puertaNueva();
  for (const m of ['z-ai/glm-5.3:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free']) {
    guion[m] = { estado: 503 };
  }
  await assert.rejects(preguntar(PREGUNTA), /503/);
  assert.equal(llamadas.length, 4);
});

test('con la clave mal o sin saldo no se prueba otro modelo: el problema es la cuenta', async () => {
  const preguntar = await puertaNueva();
  guion['z-ai/glm-5.3:free'] = { estado: 401 };
  await assert.rejects(preguntar(PREGUNTA), /401/);
  assert.equal(llamadas.length, 1);
});

test('un 403 porque el filtro de un modelo bloqueó el texto (una noticia de sucesos) no es la cuenta: se prueba el siguiente', async () => {
  const preguntar = await puertaNueva();
  guion['z-ai/glm-5.3:free'] = { estado: 403, tipo: 'content_policy_violation' };
  guion['nvidia/nemotron-3-ultra-550b-a55b:free'] = { estado: 403, tipo: 'refusal' };
  assert.equal(await preguntar(PREGUNTA), 'respuesta de google/gemma-4-31b-it:free');
});

test('un 403 de permisos de la clave sí es la cuenta: no se prueba otro modelo', async () => {
  const preguntar = await puertaNueva();
  guion['z-ai/glm-5.3:free'] = { estado: 403 };
  await assert.rejects(preguntar(PREGUNTA), /403/);
  assert.equal(llamadas.length, 1);
});

test('las fotos van por los modelos que ven, empezando por Nemotron 3.5 Super VL', async () => {
  const preguntar = await puertaNueva();
  guion['nvidia/nemotron-3.5-super-vl:free'] = { estado: 429 };
  const alt = await preguntar({ ...PREGUNTA, imagen: 'data:image/jpeg;base64,AAAA', maximoTokens: 120 });
  assert.equal(alt, 'respuesta de nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free');
  assert.deepEqual(llamadas.map((l) => l.peticion.model), [
    'nvidia/nemotron-3.5-super-vl:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  ]);
  assert.equal(llamadas[1].peticion.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
});

test('OPENROUTER_MODELO se pone delante de la cadena, sin tocarle el pensar', async () => {
  const preguntar = await puertaNueva();
  process.env.OPENROUTER_MODELO = 'google/gemini-2.5-flash';
  guion['google/gemini-2.5-flash'] = { estado: 502 };
  assert.equal(await preguntar(PREGUNTA), 'respuesta de z-ai/glm-5.3:free');
  assert.equal(llamadas[0].peticion.model, 'google/gemini-2.5-flash');
  assert.equal(llamadas[0].peticion.reasoning, undefined);
  delete process.env.OPENROUTER_MODELO;
});
