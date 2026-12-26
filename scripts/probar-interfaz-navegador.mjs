// La web en un navegador de verdad con un archivo de noticias de mentira (174 piezas):
// lo que se oye, lo que se busca y lo que cuentan las secciones (auditoría del 26-dic).
// Como probar-navegador.mjs, nada sale de la máquina: el gestor es simulado y la radio,
// YouTube y Cloudflare van cortados o de mentira.
// Uso: npm run build && node --test scripts/probar-interfaz-navegador.mjs
//      DIST=/ruta/a/entry.mjs prueba otro build (p. ej. el de antes, para verlo fallar).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((r) => r && existsSync(r));
const ENTRADA = process.env.DIST ?? fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const falta = !CHROME ? 'no hay Chrome ni Chromium (CHROME=/ruta)' : !existsSync(ENTRADA) ? 'falta el build (npm run build)' : '';
const prueba = (nombre, fn) => test(nombre, { skip: falta || false, timeout: 60_000 }, fn);

/** Silencio en WAV: ocho segundos, para que siga sonando mientras se mira. */
function audioDePrueba(segundos = 8, muestreo = 8000) {
  const n = segundos * muestreo * 2;
  const wav = Buffer.alloc(44 + n);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + n, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(muestreo, 24);
  wav.writeUInt32LE(muestreo * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(n, 40);
  return wav;
}
const AUDIO = audioDePrueba();

const SECCIONES = ['Noticias', 'Agricultura', 'Turismo', 'Sucesos', 'Cultura', 'Vera'].map((name, i) => ({
  id: 10 + i, name, slug: name.toLowerCase(), parent: 0, count: 174,
}));
const ARTICULO = {
  id: 900,
  slug: 'articulo',
  title: { rendered: 'Artículo de prueba' },
  excerpt: { rendered: '<p>Entradilla.</p>' },
  content: {
    rendered: `<p>La subvención asciende a 4.500 euros y el acto empieza a las 19.30 horas en la plaza.</p>
<blockquote class="wp-block-quote"><p>Cita literal del alcalde del municipio.</p></blockquote>
<ul><li><p>Punto con párrafo dentro.</p></li><li>Punto padre<ul><li>Punto hijo</li></ul></li></ul>
<figure class="wp-block-audio"><audio controls src="@@/audio/uno.wav"></audio></figure>
<p>Entre audios.</p>
<figure class="wp-block-audio"><audio controls src="@@/audio/dos.wav"></audio></figure>`,
  },
  status: 'publish', date_gmt: '2026-12-20T09:00:00', modified_gmt: '2026-12-20T09:00:00', categories: [10],
};
/* 174 piezas cada seis horas hacia atrás desde el 19 de diciembre: 76 en diciembre y 98 en noviembre. */
const PIEZAS = Array.from({ length: 174 }, (_, i) => {
  const fecha = new Date(Date.UTC(2026, 11, 19, 22, 30) - i * 6 * 3600e3).toISOString().slice(0, 19);
  return {
    id: 1000 + i, slug: `pieza-${i}`, title: { rendered: `Pieza ${i}` }, excerpt: { rendered: '<p>Entradilla de la pieza.</p>' },
    content: { rendered: '<p>Texto.</p>' }, status: 'publish', date_gmt: fecha, modified_gmt: fecha, categories: SECCIONES.map((s) => s.id),
  };
});
const NOTICIAS = [ARTICULO, ...PIEZAS];

let gestor;
let origen;
let web;
let base;
let navegador;

async function puertoDe(servidor) {
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  return servidor.address().port;
}

before(async () => {
  if (falta) return;
  gestor = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const enviar = (datos, total = 0, paginas = 1) => {
      res.writeHead(200, { 'content-type': 'application/json', 'x-wp-total': String(total), 'x-wp-totalpages': String(paginas) });
      res.end(JSON.stringify(datos).replaceAll('@@', origen));
    };
    if (u.pathname.startsWith('/audio/')) {
      res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': String(AUDIO.length), 'access-control-allow-origin': '*' });
      return res.end(AUDIO);
    }
    if (u.pathname === '/wp-json/almanzora/v1/portal') return enviar({});
    if (u.pathname === '/wp-json/wp/v2/categories') return enviar(SECCIONES, SECCIONES.length);
    if (u.pathname !== '/wp-json/wp/v2/posts') return enviar([]);
    const pedida = u.searchParams.get('slug');
    if (pedida) return enviar(NOTICIAS.filter((n) => n.slug === pedida), 1);
    const secciones = u.searchParams.get('categories')?.split(',').map(Number);
    const ids = u.searchParams.get('include')?.split(',').map(Number);
    const lista = NOTICIAS.filter((n) => (!secciones || n.categories.some((c) => secciones.includes(c))) && (!ids || ids.includes(n.id)));
    const cuantas = Number(u.searchParams.get('per_page') || 10);
    const desde = Number(u.searchParams.get('offset') ?? (Number(u.searchParams.get('page') || 1) - 1) * cuantas);
    enviar(lista.slice(desde, desde + cuantas), lista.length, Math.ceil(lista.length / cuantas));
  });
  origen = `http://127.0.0.1:${await puertoDe(gestor)}`;
  const libre = createServer();
  const puerto = await puertoDe(libre);
  libre.close();
  web = spawn(process.execPath, ['--import', fileURLToPath(new URL('./lib/sin-red.mjs', import.meta.url)), ENTRADA], {
    env: { ...process.env, WORDPRESS_URL: origen, WORDPRESS_PORTAL: '1', ALMANZORA_CLAVE: '', HOST: '127.0.0.1', PORT: String(puerto) },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  base = `http://127.0.0.1:${puerto}`;
  let arrancada = false;
  for (let i = 0; i < 100 && !arrancada; i++) {
    arrancada = await fetch(`${base}/podcast`).then((r) => r.ok, () => false);
    if (!arrancada) await new Promise((r) => setTimeout(r, 200));
  }
  if (!arrancada) throw new Error('la web no arrancó en 20 s');
  navegador = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
});

after(async () => {
  await navegador?.close();
  web?.kill();
  gestor?.close();
});

/** Una página con todo lo de fuera cortado y una voz de mentira que apunta lo que lee. */
async function abrir(ruta, { ancho = 1280, alto = 900 } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto } });
  const pagina = await contexto.newPage();
  await pagina.route((u) => !u.href.startsWith(base) && !u.href.startsWith(`${origen}/audio/`), (r) => r.abort());
  await pagina.route('**/api/stats/**', (r) => r.abort());
  // La radio se queda conectando: puesta, sin sonar.
  await pagina.route('**/radio/stream**', () => {});
  await pagina.addInitScript(() => {
    window.leido = [];
    window.SpeechSynthesisUtterance = class extends EventTarget {
      constructor(text) {
        super();
        this.text = text;
      }
    };
    const voz = {
      speaking: false, pending: false, paused: false, rapida: false,
      getVoices: () => [], resume() {}, pause() {},
      cancel() {
        this.speaking = false;
        this.actual = null;
      },
      speak(frase) {
        window.leido.push(frase.text);
        this.speaking = true;
        this.actual = frase;
        frase.dispatchEvent(new Event('start'));
        // «Rápida» acaba cada frase enseguida; si no, se queda leyendo la primera.
        if (this.rapida) setTimeout(() => {
          if (this.actual !== frase) return;
          this.speaking = false;
          frase.dispatchEvent(new Event('end'));
        }, 1);
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: voz });
  });
  await pagina.goto(`${base}${ruta}`);
  return { pagina, cerrar: () => contexto.close() };
}

const barra = (pagina) => pagina.locator('section[aria-label="Radio Actualidad"]').last();
const radioPuesta = (pagina) => barra(pagina).getByRole('button', { name: /pausar|detener|parar/i });
const encenderRadio = async (pagina) => {
  for (let i = 0; i < 20 && !(await radioPuesta(pagina).count()); i++) {
    await barra(pagina).getByRole('button', { name: /reproducir|escuchar|poner/i }).first().click({ timeout: 1000 }).catch(() => {});
    await pagina.waitForTimeout(150);
  }
  await radioPuesta(pagina).waitFor();
};
const suenan = (pagina) => pagina.$$eval('#cuerpo-lectura audio', (as) => as.map((a) => !a.paused));

prueba('la lectura en voz alta no repite las citas ni las listas, y no parte cifras ni horas', async () => {
  const { pagina, cerrar } = await abrir('/noticia/articulo');
  try {
    await pagina.evaluate(() => (window.speechSynthesis.rapida = true));
    await pagina.getByRole('button', { name: 'Escuchar la noticia', exact: true }).first().click();
    await pagina.waitForFunction(() => window.leido.some((f) => f.includes('Entre audios')), null, { timeout: 15_000 });
    const leido = await pagina.evaluate(() => window.leido);
    const veces = (trozo) => leido.join(' | ').split(trozo).length - 1;
    assert.ok(leido.some((f) => f.includes('4.500 euros') && f.includes('19.30 horas')), `la cifra y la hora, enteras: ${leido[1]}`);
    for (const trozo of ['Cita literal', 'Punto con párrafo', 'Punto padre', 'Punto hijo']) assert.equal(veces(trozo), 1, `«${trozo}» se lee ${veces(trozo)} veces`);
    assert.ok(!leido.some((f) => /padrePunto/.test(f)), 'dos puntos de la lista, pegados');
  } finally {
    await cerrar();
  }
});

prueba('nunca suenan dos cosas a la vez: la radio, la lectura y los audios de la noticia se callan entre sí', async () => {
  const { pagina, cerrar } = await abrir('/noticia/articulo');
  try {
    await encenderRadio(pagina);
    await pagina.getByRole('button', { name: 'Escuchar la noticia', exact: true }).first().click();
    await pagina.waitForTimeout(400);
    assert.equal(await radioPuesta(pagina).count(), 0, 'la radio sigue puesta con la lectura en marcha');

    // La radio deja la lectura en pausa, donde iba.
    await encenderRadio(pagina);
    await pagina.waitForTimeout(300);
    assert.equal(await pagina.evaluate(() => window.speechSynthesis.speaking), false, 'se sigue leyendo con la radio puesta');
    await pagina.getByRole('button', { name: 'Seguir escuchando' }).first().click();
    await pagina.waitForTimeout(300);
    assert.equal(await radioPuesta(pagina).count(), 0, 'al seguir la lectura, la radio no se calla');

    // Un audio de la noticia calla la lectura; el segundo, al primero.
    const [uno, dos] = await pagina.locator('#cuerpo-lectura .repro-play').all();
    await uno.click();
    await pagina.waitForTimeout(300);
    assert.deepEqual(await suenan(pagina), [true, false]);
    assert.equal(await pagina.evaluate(() => window.speechSynthesis.speaking), false, 'se sigue leyendo con un audio en marcha');
    await dos.click();
    await pagina.waitForTimeout(300);
    assert.deepEqual(await suenan(pagina), [false, true], 'suenan los dos audios de la noticia');
    await encenderRadio(pagina);
    await pagina.waitForTimeout(300);
    assert.deepEqual(await suenan(pagina), [false, false], 'el audio sigue con la radio puesta');
  } finally {
    await cerrar();
  }
});

prueba('la altura de la barra de la radio sigue publicada al cambiar de página', async () => {
  const { pagina, cerrar } = await abrir('/noticia/articulo');
  try {
    const alto = () => pagina.evaluate(() => document.documentElement.style.getPropertyValue('--alto-radio'));
    await pagina.waitForFunction(() => document.documentElement.style.getPropertyValue('--alto-radio') !== '');
    const antes = await alto();
    await pagina.evaluate(() => (window.mismaVisita = true));
    await pagina.locator('header a[href="/seccion/sucesos"]').first().click();
    await pagina.waitForURL('**/seccion/sucesos');
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.evaluate(() => window.mismaVisita), true, 'se cambió de página sin recargar');
    assert.equal(await alto(), antes);
  } finally {
    await cerrar();
  }
});

/** El redactor abierto, con una respuesta que tarda lo que se diga. */
async function redactor({ turnstile, contestar }) {
  const { pagina, cerrar } = await abrir('/noticia/articulo');
  await pagina.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: turnstile }));
  await pagina.route('**/api/asistente', contestar);
  const panel = pagina.locator('section[role="dialog"]');
  for (let i = 0; i < 30 && !(await panel.count()); i++) {
    await pagina.locator('button.dial-ia').click({ timeout: 2000 }).catch(() => {});
    await pagina.waitForTimeout(200);
  }
  await panel.waitFor();
  return { pagina, panel, cerrar };
}
const turnstileQue = (alPedir) => `window.turnstile = {
  render(hueco, opciones) { this.opciones = opciones; return 'w'; },
  execute() { ${alPedir} }, reset() {}, remove() {},
};`;

prueba('en el redactor de guardia, «Volver» corta la consulta: la respuesta que llega tarde no se pinta', async () => {
  const { pagina, panel, cerrar } = await redactor({
    turnstile: turnstileQue("setTimeout(() => this.opciones.callback('ficha'), 0);"),
    contestar: async (r) => {
      await new Promise((listo) => setTimeout(listo, 900));
      await r.fulfill({ json: { texto: 'Respuesta que llega tarde.', idioma: 'es' } }).catch(() => {});
    },
  });
  try {
    await panel.getByRole('button', { name: /^En fácil/ }).click();
    await panel.locator('[data-ia-ocupado]').waitFor();
    await panel.getByRole('button', { name: /Volver/ }).click();
    assert.equal(await panel.locator('[data-ia-ocupado]').count(), 0, 'sigue «ocupado» después de volver');
    await pagina.waitForTimeout(1500);
    assert.equal(await panel.getByText('Respuesta que llega tarde.').count(), 0, 'la respuesta aparece sola encima del menú');
    // Y se puede pedir otra cosa enseguida.
    await panel.getByRole('button', { name: /^En fácil/ }).click();
    await panel.getByText('Respuesta que llega tarde.').waitFor({ timeout: 5000 });
  } finally {
    await cerrar();
  }
});

prueba('cerrado con la casilla de Cloudflare pendiente, el redactor se reabre libre', async () => {
  const { pagina, panel, cerrar } = await redactor({
    turnstile: turnstileQue("this.opciones['before-interactive-callback']?.();"),
    contestar: (r) => r.fulfill({ json: { texto: 'No debería.', idioma: 'es' } }),
  });
  try {
    await panel.getByRole('button', { name: /^En fácil/ }).click();
    await panel.getByText('Marca la casilla para continuar').waitFor();
    await panel.getByRole('button', { name: /^Cerrar/ }).click();
    await pagina.locator('button.dial-ia').click();
    await panel.waitFor();
    await pagina.waitForTimeout(300);
    assert.equal(await panel.locator('[data-ia-ocupado]').count(), 0, 'sigue ocupado con la consulta de antes');
    assert.equal(await panel.getByRole('button', { name: /^En fácil/ }).count(), 1);
  } finally {
    await cerrar();
  }
});

prueba('si la búsqueda falla se dice, en vez de «Nada para…», y se puede repetir', async () => {
  const { pagina, cerrar } = await abrir('/noticia/articulo');
  try {
    let contesta = { status: 429, json: { resultados: [] } };
    await pagina.route('**/api/buscar.json**', (r) => r.fulfill(contesta));
    const campo = pagina.getByPlaceholder('Buscar en el diario…');
    for (let i = 0; i < 20 && !(await campo.count()); i++) {
      await pagina.locator('header').getByRole('button', { name: /buscar/i }).first().click({ timeout: 1000 }).catch(() => {});
      await pagina.waitForTimeout(150);
    }
    await campo.fill('almanzora');
    await pagina.getByText('No se ha podido buscar').waitFor({ timeout: 4000 });
    assert.equal(await pagina.getByText(/^Nada para/).count(), 0);
    contesta = { json: { resultados: [{ slug: 'pieza-1', titulo: 'Encontrada', fecha: '2026-12-19T10:00:00Z' }] } };
    await pagina.getByRole('button', { name: 'Buscar otra vez' }).click();
    await pagina.getByText('Encontrada').waitFor({ timeout: 4000 });
  } finally {
    await cerrar();
  }
});

prueba('las cifras de las secciones son las de verdad: el total del pueblo y los meses enteros', async () => {
  const { pagina, cerrar } = await abrir('/seccion/vera');
  try {
    assert.match(await pagina.locator('main').innerText(), /\b174 noticias\b/);

    for (const [seccion, palabra] of [['sucesos', 'noticia'], ['cultura', 'pieza']]) {
      await pagina.goto(`${base}/seccion/${seccion}`);
      const cabeceras = () => pagina.$$eval('main [data-mes] h2', (hs) => hs.map((h) => h.innerText.replace(/\s+/g, ' ').toLowerCase()));
      assert.deepEqual((await cabeceras()).filter((t) => t.includes(palabra)), [], `${seccion}: el mes está a medias y ya da una cifra`);
      const boton = pagina.getByRole('button', { name: /más noticias/i });
      for (let i = 0; i < 12 && (await boton.count()); i++) {
        await boton.click({ timeout: 2000 }).catch(() => {});
        await pagina.waitForTimeout(250);
      }
      const cifras = (await cabeceras()).map((t) => Number(t.match(new RegExp(`(\\d+) ${palabra}`))?.[1]));
      assert.equal(cifras.length, 2, `${seccion}: ${await cabeceras()}`);
      assert.equal(cifras[1], 98, `${seccion}: noviembre entero`);
    }

    await pagina.goto(`${base}/seccion/agricultura`);
    const meses = await pagina.$$eval('main [data-mes] p', (ps) => ps.map((p) => p.innerText.replace(/\s+/g, ' ').toLowerCase()).filter((t) => /\d+ pieza/.test(t)));
    const antes = meses[0].match(/(\d+) pieza/)[1];
    await pagina.getByRole('button', { name: /más noticias/i }).click();
    await pagina.waitForTimeout(400);
    const despues = await pagina.$eval('main [data-mes] p', (p) => p.innerText.match(/(\d+)\s*pieza/i)[1]);
    assert.equal(antes, despues, 'el número del mes crece al destapar: antes no era el del mes');
  } finally {
    await cerrar();
  }
});

prueba('si falla «Mostrar más», el botón sigue ahí para probar otra vez', async () => {
  const { pagina, cerrar } = await abrir('/seccion/sucesos');
  try {
    let falla = true;
    await pagina.route('**/api/seccion/sucesos.json**', (r) => (falla ? r.fulfill({ status: 503, json: {} }) : r.continue()));
    const enlaces = () => pagina.locator('main [data-mes] li h3').count();
    const antes = await enlaces();
    await pagina.getByRole('button', { name: /mostrar más noticias/i }).click();
    const otraVez = pagina.getByRole('button', { name: /probar otra vez/i });
    await otraVez.waitFor({ timeout: 4000 });
    falla = false;
    await otraVez.click();
    await pagina.getByRole('button', { name: /mostrar más noticias/i }).waitFor({ timeout: 4000 });
    assert.ok((await enlaces()) > antes, 'las noticias siguientes no han llegado');
  } finally {
    await cerrar();
  }
});
