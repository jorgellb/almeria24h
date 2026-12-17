// Pruebas del directo de la radio en un Chrome sin ventana, contra la web publicada.
// Un intermediario local entre Chrome y la web congela o corta la conexión para
// imitar una red móvil mala; el modo «sin red» de Chrome no sirve, porque no
// toca las conexiones que ya están abiertas.
// Uso: FRENTE=https://www.actualidadalmanzora.es node --test scripts/probar-radio.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const FRENTE = process.env.FRENTE;
if (!FRENTE) throw new Error('Falta FRENTE, p. ej. FRENTE=https://www.actualidadalmanzora.es');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Intermediario HTTPS (CONNECT) que se puede congelar, cortar y cerrar a conexiones nuevas. */
async function intermediario() {
  const tuneles = new Set();
  let cerrado = false;
  const servidor = http.createServer((_q, r) => r.writeHead(405).end());
  servidor.on('connect', (req, cliente, cabeza) => {
    if (cerrado) return cliente.destroy();
    const [host, puerto] = req.url.split(':');
    const destino = net.connect(Number(puerto) || 443, host, () => {
      cliente.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (cabeza.length) destino.write(cabeza);
      destino.pipe(cliente);
      cliente.pipe(destino);
    });
    const tunel = { cliente, destino };
    tuneles.add(tunel);
    const fin = () => {
      tuneles.delete(tunel);
      cliente.destroy();
      destino.destroy();
    };
    for (const s of [cliente, destino]) s.on('error', fin).on('close', fin);
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  return {
    puerto: servidor.address().port,
    congelar: () => tuneles.forEach((t) => (t.destino.unpipe(t.cliente), t.destino.pause())),
    seguir: () => tuneles.forEach((t) => (t.destino.pipe(t.cliente), t.destino.resume())),
    cortar: () => [...tuneles].forEach((t) => (t.cliente.destroy(), t.destino.destroy())),
    cerrar: () => (cerrado = true),
    abrir: () => (cerrado = false),
    parar: () => (tuneles.forEach((t) => t.cliente.destroy()), servidor.close()),
  };
}

/** Chrome sin ventana con la portada abierta; apunta las conexiones al directo y los avisos de la radio. */
async function abrirPortada({ proxy } = {}) {
  const perfil = mkdtempSync(path.join(os.tmpdir(), 'radio-chrome-'));
  const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${perfil}`,
    '--remote-debugging-port=0', '--autoplay-policy=no-user-gesture-required', '--window-size=1300,900'];
  if (proxy) args.push(`--proxy-server=http://127.0.0.1:${proxy}`);
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', [...args, 'about:blank'], { stdio: 'ignore' });

  let puerto;
  for (let i = 0; i < 80 && !puerto; i++) {
    await espera(250);
    try { puerto = readFileSync(path.join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* aún no */ }
  }
  const pagina = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));

  let n = 0;
  const pendientes = new Map();
  /** Cada petición al directo: su dirección, cuándo salió y si se cerró. */
  const conexiones = new Map();
  const consola = [];
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (pendientes.has(d.id)) {
      pendientes.get(d.id)(d);
      pendientes.delete(d.id);
    }
    const p = d.params ?? {};
    if (d.method === 'Network.requestWillBeSent' && /\/radio\/stream/.test(p.request.url)) {
      conexiones.set(p.requestId, { url: new URL(p.request.url).search, cuando: Date.now(), cerrada: false });
    }
    if (d.method === 'Network.loadingFailed' && conexiones.has(p.requestId)) conexiones.get(p.requestId).cerrada = true;
    if (d.method === 'Runtime.consoleAPICalled') {
      const texto = p.args.map((a) => a.value ?? a.description).join(' ');
      if (texto.includes('[radio]')) consola.push(texto);
    }
  });
  const manda = (method, params = {}) => new Promise((r) => {
    const id = ++n;
    pendientes.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async (expression) =>
    (await manda('Runtime.evaluate', { returnByValue: true, awaitPromise: true, userGesture: true, expression })).result.result.value;

  await manda('Network.enable');
  await manda('Runtime.enable');
  await manda('Page.enable');
  await manda('Page.navigate', { url: `${FRENTE}/` });
  /* Se espera a que la isla de la radio esté viva, no un tiempo fijo: recién
     desplegada la web tarda más, y un clic antes de eso se pierde y desfasa
     toda la prueba (el «pausar» pasa a ser el play). */
  const viva = `(() => { const a = document.querySelector('audio'); const isla = a && a.closest('astro-island'); return Boolean(isla && !isla.hasAttribute('ssr')); })()`;
  for (let i = 0; i < 60 && !(await ev(viva)); i++) await espera(500);
  assert.ok(await ev(viva), 'la isla de la radio se activó');

  return {
    conexiones,
    consola,
    /** Las direcciones distintas pedidas al directo, en orden: cada una es una conexión que abrió la web. */
    direcciones: () => [...new Map([...conexiones.values()].map((c) => [c.url, c])).values()],
    /** Pulsa el botón y comprueba que el clic llegó: la etiqueta cambia de play a pausa o al revés. */
    pulsar: async () => {
      const boton = `document.querySelector('[aria-label="Escuchar la radio en directo"], [aria-label="Pausar la radio"]')`;
      const antes = await ev(`${boton}.getAttribute('aria-label')`);
      await ev(`${boton}.click()`);
      let ahora = antes;
      for (let i = 0; i < 20 && ahora === antes; i++) {
        await espera(250);
        ahora = await ev(`${boton}.getAttribute('aria-label')`);
      }
      assert.notEqual(ahora, antes, `el clic en «${antes}» llegó al reproductor`);
      return ahora;
    },
    estado: () => ev(`(() => { const a = document.querySelector('audio');
      const b = document.querySelector('[aria-label="Escuchar la radio en directo"], [aria-label="Pausar la radio"]');
      return { t: a.currentTime, pausado: a.paused, red: a.networkState, boton: b && b.getAttribute('aria-label'),
        aviso: [...document.querySelectorAll('span')].some((s) => /No se ha podido conectar/.test(s.textContent)) }; })()`),
    cerrar: () => (ws.close(), chrome.kill()),
  };
}

test('al pausar se cuelga, y al volver suena el directo y no lo que quedó guardado', { timeout: 60_000 }, async () => {
  const web = await abrirPortada();
  try {
    await web.pulsar();
    await espera(8000);
    await web.pulsar();
    await espera(5000);
    const enPausa = await web.estado();
    assert.equal(enPausa.red, 0, 'en pausa no queda ninguna descarga abierta (NETWORK_EMPTY)');
    assert.ok([...web.conexiones.values()].every((c) => c.cerrada), 'la conexión del directo se cerró al pausar');

    await web.pulsar();
    await espera(5000);
    const vuelta = await web.estado();
    const dirs = web.direcciones();
    assert.equal(dirs.length, 2, 'al volver se abre una conexión nueva, con otra dirección');
    assert.equal(vuelta.pausado, false);
    assert.ok(vuelta.t < 6, `suena desde el directo, no desde donde se pausó (t=${vuelta.t})`);
  } finally {
    web.cerrar();
  }
});

test('si la emisión deja de llegar, la radio vuelve a conectar sola y retoma el directo', { timeout: 90_000 }, async () => {
  const red = await intermediario();
  const web = await abrirPortada({ proxy: red.puerto });
  try {
    await web.pulsar();
    await espera(8000);
    red.congelar();
    await espera(16_000);
    red.seguir();
    await espera(8000);
    const final = await web.estado();
    assert.ok(web.direcciones().length >= 2, 'abrió una conexión nueva');
    assert.ok(web.consola.some((x) => x.includes('sin llegar')), `avisó en la consola: ${web.consola.join(' | ')}`);
    assert.equal(final.pausado, false, 'vuelve a sonar sin tocar nada');
    assert.ok(final.t < 14, `retoma el directo en vez de arrastrar el parón (t=${final.t})`);
    assert.equal(final.aviso, false);
  } finally {
    web.cerrar();
    red.parar();
  }
});

test('si la emisora no vuelve, tres reintentos cada vez más espaciados y después el aviso con el botón en play', { timeout: 120_000 }, async () => {
  const red = await intermediario();
  const web = await abrirPortada({ proxy: red.puerto });
  try {
    await web.pulsar();
    await espera(8000);
    red.cerrar();
    red.cortar();
    await espera(50_000);
    const final = await web.estado();
    const reintentos = web.direcciones().slice(1);
    const huecos = reintentos.slice(1).map((c, i) => c.cuando - reintentos[i].cuando);
    assert.equal(reintentos.length, 3, `tres reintentos, uno por fallo (hubo ${reintentos.length}, huecos ${huecos.join(', ')} ms)`);
    assert.ok(huecos[0] >= 2500 && huecos[1] >= 7000, `cada vez con más calma: ${huecos.join(', ')} ms`);
    assert.equal(final.aviso, true, 'al final avisa de que no se puede conectar');
    assert.equal(final.boton, 'Escuchar la radio en directo', 'y el botón vuelve a play: no hay nada sonando');
  } finally {
    web.cerrar();
    red.parar();
  }
});
