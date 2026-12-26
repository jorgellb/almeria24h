/**
 * Lo que la web sirve en chorro (los PDF, los audios, la radio y el volumen de fotos), con
 * lectores lentos y lectores que se van (auditoría del 26-dic). Sobre servidor.mjs y el build
 * de dist/, con un gestor y una emisora de mentira.
 * Uso: npm run build && node --test scripts/probar-chorro.mjs
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const guion = (ruta) => fileURLToPath(new URL(ruta, import.meta.url));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MB = 1024 * 1024;
const PDF = Buffer.alloc(60 * MB, 'almanzora');
const LINUX = process.platform === 'linux';
const servidores = [];
const carpeta = mkdtempSync(join(tmpdir(), 'probar-chorro-'));
/** Lo que tarda la emisora en contestar y cuántas conexiones tiene abiertas. */
const emisora = { demora: 0, abiertas: 0 };
let web;
let puerto;

async function local(atender) {
  const s = createServer(atender);
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  servidores.push(s);
  return s.address().port;
}

before(async () => {
  const wp = await local((req, res) => {
    if (!req.url.startsWith('/wp-content/')) return res.writeHead(404).end('{}');
    const rango = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '');
    const comunes = { 'content-type': 'application/pdf', 'accept-ranges': 'bytes' };
    if (!rango) return res.writeHead(200, { ...comunes, 'content-length': PDF.length }).end(PDF);
    const trozo = PDF.subarray(Number(rango[1]), Number(rango[2]) + 1);
    res.writeHead(206, { ...comunes, 'content-length': trozo.length, 'content-range': `bytes ${rango[1]}-${rango[2]}/${PDF.length}` }).end(trozo);
  });
  const radio = await local((_req, res) => {
    setTimeout(() => {
      if (res.destroyed) return; // la web ya cortó: esa conexión no llegó a abrirse
      emisora.abiertas += 1;
      res.writeHead(200, { 'content-type': 'audio/mpeg' });
      const cada = setInterval(() => res.write(Buffer.alloc(1600, 1)), 50);
      res.on('close', () => {
        emisora.abiertas -= 1;
        clearInterval(cada);
      });
    }, emisora.demora);
  });
  puerto = await local(() => {});
  await new Promise((r) => servidores.pop().close(r));
  mkdirSync(join(carpeta, 'medios'));
  mkdirSync(join(carpeta, 'fotos/astro-anteriores'), { recursive: true });
  writeFileSync(join(carpeta, 'medios/corte.mp3'), Buffer.alloc(20 * MB, 1));
  writeFileSync(join(carpeta, 'fotos/astro-anteriores/viejo_ABCDEFGH.js'), Buffer.alloc(5 * MB, 97));
  web = spawn(process.execPath, ['--import', guion('./lib/sin-red.mjs'), '--import', guion('./lib/radio-falsa.mjs'), guion('../servidor.mjs')], {
    env: {
      ...process.env, HOST: '127.0.0.1', PORT: String(puerto), WORDPRESS_URL: `http://127.0.0.1:${wp}`,
      RADIO_FALSA: `http://127.0.0.1:${radio}/`, MEDIOS_DIR: join(carpeta, 'medios'), FOTOS_DIR: join(carpeta, 'fotos'),
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    if ((await fetch(`http://127.0.0.1:${puerto}/favicon.ico`).catch(() => null))?.ok) break;
    await espera(200);
  }
  await espera(1500); // que acabe de precalentar: lo que se mide es la memoria
});
after(() => {
  web?.kill();
  for (const s of servidores) {
    s.closeAllConnections?.();
    s.close();
  }
  rmSync(carpeta, { recursive: true, force: true });
});

const memoria = () => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${web.pid}/status`, 'utf8'))[1]) / 1024;
const abiertos = (nombre) => readdirSync(`/proc/${web.pid}/fd`).filter((f) => {
  try {
    return readlinkSync(`/proc/${web.pid}/fd/${f}`).includes(nombre);
  } catch {
    return false;
  }
}).length;

/** Una petición a mano, para poder no leer o cortar cuando se quiera. */
function conectar(ruta, { leer = false } = {}) {
  return new Promise((listo) => {
    const s = net.connect(puerto, '127.0.0.1', () => {
      s.write(`GET ${ruta} HTTP/1.1\r\nHost: x\r\n\r\n`);
      listo(s);
    });
    s.on('error', () => {});
    if (leer) s.on('data', () => {});
    else s.pause();
  });
}

test('un PDF grande llega entero, y a trozos si se piden', async () => {
  const entero = await fetch(`http://127.0.0.1:${puerto}/pdf/2026/11/libro.pdf`);
  const huella = createHash('sha256');
  for await (const trozo of entero.body) huella.update(trozo);
  assert.equal(entero.status, 200);
  assert.equal(huella.digest('hex'), createHash('sha256').update(PDF).digest('hex'));
  const trozo = await fetch(`http://127.0.0.1:${puerto}/pdf/2026/11/libro.pdf`, { headers: { range: 'bytes=900-1799' } });
  assert.equal(trozo.status, 206);
  assert.ok(Buffer.from(await trozo.arrayBuffer()).equals(PDF.subarray(900, 1800)));
});

test('quien pide un PDF y no lo lee no lo deja entero en la memoria del servidor', { skip: !LINUX }, async () => {
  const antes = memoria();
  const parados = [];
  for (let i = 0; i < 4; i++) parados.push(await conectar('/pdf/2026/11/libro.pdf'));
  await espera(4000);
  const subida = memoria() - antes;
  for (const s of parados) s.destroy();
  // Cuatro de 60 MB: guardándolos serían 240 MB.
  assert.ok(subida < 60, `la memoria sube ${Math.round(subida)} MB`);
});

test('quien corta mientras se conecta con la emisora no deja la plaza ocupada', async () => {
  emisora.demora = 800;
  for (let i = 0; i < 10; i++) {
    const s = await conectar('/radio/stream', { leer: true });
    setTimeout(() => s.destroy(), 150);
  }
  await espera(2500);
  emisora.demora = 0;
  assert.equal(emisora.abiertas, 0, 'con la emisora no queda ninguna conexión');
  const r = await fetch(`http://127.0.0.1:${puerto}/radio/stream`);
  assert.equal(r.status, 200, 'el siguiente de la misma casa oye la radio');
  const lector = r.body.getReader();
  assert.ok((await lector.read()).value.length > 0);
  await lector.cancel();
  for (let i = 0; i < 40 && emisora.abiertas; i++) await espera(50);
  assert.equal(emisora.abiertas, 0, 'y al irse se suelta');
});

test('preguntar por la radio o por un PDF sin pedirlos (HEAD) no ocupa plaza ni deja nada abierto', async () => {
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`http://127.0.0.1:${puerto}/radio/stream`, { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  }
  assert.equal(emisora.abiertas, 0);
  const oyente = await fetch(`http://127.0.0.1:${puerto}/radio/stream`);
  assert.equal(oyente.status, 200, 'la plaza sigue libre');
  await oyente.body.cancel();
  const pdf = await fetch(`http://127.0.0.1:${puerto}/pdf/2026/11/libro.pdf`, { method: 'HEAD' });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-length'), String(PDF.length));
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
});

test('quien corta a medias un audio o un fichero no lo deja abierto', { skip: !LINUX }, async () => {
  for (const [ruta, nombre] of [['/medios/corte.mp3', 'corte.mp3'], ['/_astro/viejo_ABCDEFGH.js', 'viejo_ABCDEFGH.js']]) {
    for (let i = 0; i < 10; i++) {
      const s = await conectar(ruta);
      await espera(30);
      s.destroy();
    }
    for (let i = 0; i < 40 && abiertos(nombre); i++) await espera(50);
    assert.equal(abiertos(nombre), 0, `${nombre}: ficheros abiertos`);
  }
});
