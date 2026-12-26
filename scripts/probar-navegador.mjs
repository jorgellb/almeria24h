// La web en un navegador de verdad (Chrome sin ventana): la cabina del archivo sonoro
// y las bandas de publicidad, sobre el build de Astro y un WordPress simulado con
// programas y campañas inventados. Nada sale de la máquina: el navegador solo llega a
// la web y al gestor simulado (ni la emisora, ni estadísticas, ni YouTube; el audio es
// un tono generado aquí), y el servidor corre con scripts/lib/sin-red.mjs, que corta
// lo que no sea local (el tiempo de MET Norway, por ejemplo).
// Necesita `npm run build` antes y un Chrome o Chromium instalado (o su ruta en
// CHROME); si falta alguno, las pruebas se saltan. Con un build más antiguo que src/
// fallan: probarían el código de antes.
// Uso: npm run test:navegador
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PUEBLOS } from '../src/data/categorias.ts';

const CHROME = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(
  (ruta) => ruta && existsSync(ruta)
);
const ENTRADA = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const falta = !CHROME ? 'no hay Chrome ni Chromium (CHROME=/ruta)' : !existsSync(ENTRADA) ? 'falta el build (npm run build)' : '';
/** El fichero más reciente de src/ (o de la configuración) si es posterior al build. */
function buildAnticuado() {
  if (falta) return '';
  const raiz = new URL('../', import.meta.url);
  const build = statSync(ENTRADA).mtimeMs;
  const fuentes = readdirSync(new URL('src/', raiz), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`)
    .concat(['astro.config.mjs', 'package.json'].map((f) => fileURLToPath(new URL(f, raiz))));
  const nuevo = fuentes.find((f) => statSync(f).mtimeMs > build);
  return nuevo ? `el build es anterior a ${nuevo.replace(fileURLToPath(raiz), '')}: npm run build` : '';
}
const anticuado = buildAnticuado();
const prueba = (nombre, fn) =>
  test(nombre, { skip: falta || false, timeout: 60_000 }, anticuado ? () => assert.fail(anticuado) : fn);

/*
  El archivo de mentira: septiembre y noviembre de 2025 con emisión y octubre sin
  ella, que el dial pinta tachado. Informativo y agenda casi todos los días; el
  último día, el viernes 21 de noviembre.
*/
const DIAS = ['2025-09-01', '2025-09-02', '2025-09-03', '2025-11-03', '2025-11-04', '2025-11-20', '2025-11-21'];
const ULTIMO_DIA = DIAS.at(-1);
const episodios = DIAS.flatMap((dia, i) => {
  const [a, m, d] = dia.split('-');
  return [
    ['Informativo', `informativo-${d}-${m}-${a}`, 10],
    ['Agenda cultural', `agenda-cultural-${d}-${m}-${a}`, 14],
  ].map(([nombre, slug, hora], j) => ({
    id: 100 + i * 2 + j,
    slug,
    title: { rendered: `${nombre} ${d}/${m}/${a}` },
    excerpt: { rendered: '' },
    status: 'publish',
    date_gmt: `${dia}T${hora}:00:00`,
    modified_gmt: `${dia}T${hora}:00:00`,
    ssp_episode_guid: '',
    meta: { audio_file: `https://gestor.prueba/podcast/${slug}.mp3`, duration: '00:05:00', filesize_raw: '1000' },
    download_link: `https://gestor.prueba/podcast-download/${100 + i * 2 + j}/${slug}.mp3`,
  }));
});

/** Un tono de 440 Hz en WAV: suena de verdad y el vúmetro lo puede medir. */
function tono(segundos = 4, muestreo = 8000) {
  const n = segundos * muestreo;
  const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + n * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(muestreo, 24);
  wav.writeUInt32LE(muestreo * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / muestreo) * 12000), 44 + i * 2);
  return wav;
}
const AUDIO = tono();

/* Lo que da el servidor de cámaras de mentira: una imagen de 640×360 como las de la costa. */
const IMAGEN_CAMARA = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#3f86ba' } }).jpeg().toBuffer();
/** Lo que se le ha pedido: el monitor de cada pedido. */
const pedidosCamaras = [];
/* La imagen del código «Embed» de SkylineWebcams (Mojácar), de mentira: 450×264 como la de verdad. */
const IMAGEN_SKYLINE = await sharp({ create: { width: 450, height: 264, channels: 3, background: '#c08040' } }).jpeg().toBuffer();

/* Una noticia: sin ninguna, la portada dice «No hay noticias» y no pinta la fila de tres. */
const NOTICIA = {
  id: 900,
  slug: 'noticia-de-prueba',
  title: { rendered: 'Noticia de prueba' },
  excerpt: { rendered: '<p>Entradilla de prueba.</p>' },
  content: { rendered: '<p>Texto de prueba.</p>' },
  status: 'publish',
  date_gmt: '2025-11-21T09:00:00',
  modified_gmt: '2025-11-21T09:00:00',
  categories: [],
};

/* Las campañas: un vídeo de YouTube en la banda izquierda y nada en la derecha. */
const YOUTUBE = 'abcdefghijk';
const PORTAL = {
  anuncios: {
    'izq-1': {
      anunciante: 'Vídeo de prueba', activo: true, formato: null, html: '', rotacionMs: 6000,
      // Como la guarda el gestor: a una pieza de YouTube no se le pide enlace.
      piezas: [{ id: 'pyoutub', tipo: 'youtube', url: `https://youtu.be/${YOUTUBE}`, empresa: 'Vídeo de prueba', destino: '' }],
    },
  },
};

/* Las secciones del menú, como las tiene el gestor: sin ellas la barra solo llevaría Agenda, Tiempo e Informativos. */
const CATEGORIAS_DEL_MENU = ['Noticias', 'Agricultura', 'Turismo', 'Sucesos', 'Cultura', 'Mancomunidad', 'Actividades', 'Opinión'].map(
  (name, i) => ({ id: 10 + i, name, slug: name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), parent: 0, count: 1 })
);
/* Y los catorce pueblos, colgando de «Pueblos» como en el gestor, para ver su presentación. */
const PUEBLOS_DEL_GESTOR = [
  { id: 40, name: 'Pueblos', slug: 'pueblos', parent: 0, count: 1 },
  ...PUEBLOS.map((p, i) => ({ id: 41 + i, name: p.nombre, slug: p.slug, parent: 40, count: 1 })),
];

let gestor;
let origenGestor;
let web;
let base;
let navegador;

async function escuchar(servidor) {
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  return servidor.address().port;
}

const SIN_RED = fileURLToPath(new URL('./lib/sin-red.mjs', import.meta.url));

test('el servidor de pruebas no puede salir de la máquina', () => {
  // `.invalid` nunca existe: aunque el corte fallara, no saldría nada de aquí.
  const r = spawnSync(
    process.execPath,
    ['--import', SIN_RED, '-e', "fetch('https://sin-red.invalid/').then(() => console.log('salió'), () => console.log('cortado'))"],
    { encoding: 'utf8', timeout: 20_000 }
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'cortado');
  assert.match(r.stderr, /\[sin-red\] sin-red\.invalid/);
  // Lo local sigue pasando: el gestor simulado vive en 127.0.0.1.
  const local = spawnSync(
    process.execPath,
    ['--import', SIN_RED, '-e', "require('node:http').createServer((q, s) => s.end('ok')).listen(0, '127.0.0.1', function () { fetch('http://127.0.0.1:' + this.address().port).then((x) => x.text()).then((t) => { console.log(t); process.exit(0); }); })"],
    { encoding: 'utf8', timeout: 20_000 }
  );
  assert.equal(local.stdout.trim(), 'ok', local.stderr);
});

before(async () => {
  if (falta || anticuado) return;
  gestor = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const enviar = (datos, paginas = 1) => {
      res.writeHead(200, { 'content-type': 'application/json', 'x-wp-totalpages': String(paginas), 'x-wp-total': '0' });
      res.end(JSON.stringify(datos));
    };
    // El audio, desde otro origen como el de cms: con permiso CORS en /audio/cors/, sin él en /audio/sin/.
    if (u.pathname.startsWith('/audio/')) {
      const cabeceras = { 'content-type': 'audio/wav', 'content-length': String(AUDIO.length) };
      if (u.pathname.startsWith('/audio/cors/')) cabeceras['access-control-allow-origin'] = '*';
      res.writeHead(200, cabeceras);
      return res.end(AUDIO);
    }
    // El servidor de cámaras del Ayuntamiento de Vera (ZoneMinder), de mentira, en el mismo sitio.
    if (u.pathname === '/zm/cgi-bin/nph-zms') {
      pedidosCamaras.push(u.searchParams.get('monitor'));
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': String(IMAGEN_CAMARA.length) });
      return res.end(IMAGEN_CAMARA);
    }
    if (u.pathname === '/wp-json/almanzora/v1/portal') return enviar(PORTAL);
    if (u.pathname === '/wp-json/wp/v2/categories') return enviar([...CATEGORIAS_DEL_MENU, ...PUEBLOS_DEL_GESTOR]);
    if (u.pathname === '/wp-json/wp/v2/posts') {
      const pedida = u.searchParams.get('slug');
      return enviar(!pedida || pedida === NOTICIA.slug ? [NOTICIA] : []);
    }
    if (u.pathname !== '/wp-json/wp/v2/podcast') return enviar([]);
    const porPagina = Number(u.searchParams.get('per_page') || 10);
    if (u.searchParams.get('orderby') === 'modified') {
      return enviar([{ id: episodios.at(-1).id, modified_gmt: episodios.at(-1).modified_gmt }], episodios.length);
    }
    const pagina = Number(u.searchParams.get('page') || 1);
    enviar(episodios.slice((pagina - 1) * porPagina, pagina * porPagina), Math.ceil(episodios.length / porPagina));
  });
  const puertoGestor = await escuchar(gestor);
  origenGestor = `http://127.0.0.1:${puertoGestor}`;

  const libre = createServer();
  const puertoWeb = await escuchar(libre);
  libre.close();
  web = spawn(process.execPath, ['--import', SIN_RED, ENTRADA], {
    env: {
      ...process.env,
      WORDPRESS_URL: origenGestor,
      WORDPRESS_PORTAL: '1',
      ALMANZORA_CLAVE: '',
      VERA_WEBCAMS_URL: `${origenGestor}/zm/cgi-bin/nph-zms?user=prueba&pass=prueba`,
      HOST: '127.0.0.1',
      PORT: String(puertoWeb),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  base = `http://127.0.0.1:${puertoWeb}`;
  let arrancada = false;
  for (let i = 0; i < 100 && !arrancada; i++) {
    try {
      arrancada = (await fetch(`${base}/podcast`)).ok;
    } catch {
      /* aún arrancando */
    }
    if (!arrancada) await new Promise((r) => setTimeout(r, 200));
  }
  if (!arrancada) throw new Error('la web no arrancó en 20 s con el build de dist/');
  navegador = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
});

after(async () => {
  await navegador?.close();
  web?.kill();
  gestor?.close();
});

/**
 * Una página con todo lo de fuera cortado. Las descargas del podcast se desvían a un
 * audio de prueba: las agendas, con permiso CORS (el vúmetro mide); los
 * informativos, sin él (suena, pero no se puede medir).
 */
async function abrir({ javascript = true, ancho = 1280, movimiento = 'no-preference' } = {}) {
  const contexto = await navegador.newContext({
    javaScriptEnabled: javascript,
    viewport: { width: ancho, height: 900 },
    reducedMotion: movimiento,
  });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  await pagina.route((u) => !u.href.startsWith(base) && !u.href.startsWith(`${origenGestor}/audio/`), (r) => r.abort());
  await pagina.route('**/api/stats/**', (r) => r.abort());
  await pagina.route('**/podcast-download/**', (r) => {
    const conPermiso = r.request().url().includes('agenda');
    return r.fulfill({ status: 307, headers: { location: `${origenGestor}/audio/${conPermiso ? 'cors' : 'sin'}/programa.wav` } });
  });
  return { pagina, errores, cerrar: () => contexto.close() };
}

const ROJO_DIAL = 'rgb(138, 20, 7)';
/** Las teclas con el aro rojo de «puesta» (sin JavaScript, la que señala la dirección). */
const conAro = (pagina) =>
  pagina.$$eval('.botonera .tecla', (teclas) =>
    teclas.filter((t) => getComputedStyle(t).boxShadow.includes('0px 0px 0px 3px')).map((t) => t.id)
  );
const botonerasVisibles = (pagina) =>
  pagina.$$eval('.botonera', (bs) => bs.filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.id));

prueba('sin JavaScript, la dirección enseña su mes y su día, y el dial no marca otro mes', async () => {
  const { pagina, cerrar } = await abrir({ javascript: false });
  try {
    await pagina.goto(`${base}/podcast`);
    assert.deepEqual(await botonerasVisibles(pagina), ['2025-11']);
    assert.deepEqual(await conAro(pagina), [ULTIMO_DIA], 'sin dirección, el último día');
    assert.equal(await pagina.$eval('.mes[data-mes-dial="2025-11"]', (m) => getComputedStyle(m).color), ROJO_DIAL);

    await pagina.goto(`${base}/podcast#2025-09`);
    assert.deepEqual(await botonerasVisibles(pagina), ['2025-09']);
    assert.notEqual(
      await pagina.$eval('.mes[data-mes-dial="2025-11"]', (m) => getComputedStyle(m).color),
      ROJO_DIAL,
      'enseña septiembre: noviembre ya no va marcado en el dial'
    );

    await pagina.goto(`${base}/podcast#2025-11-20`);
    assert.deepEqual(await botonerasVisibles(pagina), ['2025-11']);
    assert.deepEqual(await conAro(pagina), ['2025-11-20'], 'un solo aro: el del día de la dirección');
    assert.equal(await pagina.$eval('.mes[data-mes-dial="2025-11"]', (m) => getComputedStyle(m).color), ROJO_DIAL);
  } finally {
    await cerrar();
  }
});

prueba('un mes sin emisión que llega por la dirección: su botonera, la aguja encima y marcado en el dial', async () => {
  const { pagina, errores, cerrar } = await abrir();
  try {
    await pagina.goto(`${base}/podcast#2025-10`);
    await pagina.waitForSelector('[data-cabina][data-viva]');
    assert.deepEqual(await botonerasVisibles(pagina), ['2025-10']);
    const { aguja, mes, marcado } = await pagina.evaluate(() => {
      const centro = (el) => {
        const r = el.getBoundingClientRect();
        return r.left + r.width / 2;
      };
      const vacio = document.querySelector('.mes[data-mes-dial="2025-10"]');
      return {
        aguja: centro(document.querySelector('[data-aguja]')),
        mes: centro(vacio),
        marcado: [...document.querySelectorAll('[data-mes-dial][aria-current]')].map((m) => m.dataset.mesDial),
      };
    });
    assert.ok(Math.abs(aguja - mes) < 2, `la aguja (${aguja}) sobre octubre (${mes})`);
    assert.deepEqual(marcado, ['2025-10']);

    // Desde el mes vacío, las flechas van al de al lado, no al primero ni al último del dial.
    await pagina.focus('a[data-mes-dial][tabindex="0"]');
    await pagina.evaluate(() => {
      document.querySelector('[data-dial]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    assert.equal(await pagina.evaluate(() => location.hash), '#2025-11');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('volver de la ficha por las migas pone el día una sola vez, callado como al llegar por la dirección', async () => {
  const { pagina, errores, cerrar } = await abrir();
  try {
    // Se llega a la ficha desde el archivo, como quien abre un programa y vuelve.
    await pagina.goto(`${base}/podcast#2025-09-02`);
    await pagina.waitForSelector('[data-cabina][data-viva]');
    await pagina.click('[data-abrir-ficha]');
    await pagina.waitForURL('**/podcast/informativo-02-09-2025');
    await pagina.evaluate(() => {
      window.__avisos = [];
      window.__destellos = 0;
      new MutationObserver((cambios) => {
        for (const c of cambios) {
          const el = c.target.nodeType === 1 ? c.target : c.target.parentElement;
          if (c.type === 'attributes' && c.attributeName === 'data-invita' && el.hasAttribute('data-invita')) window.__destellos++;
          const aviso = el.closest?.('[data-aviso]');
          if (aviso && aviso.textContent) window.__avisos.push(aviso.textContent);
        }
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-invita'] });
    });
    await pagina.click('nav a[href="/podcast#2025-09-02"]');
    await pagina.waitForSelector('[data-cabina][data-viva]');
    /*
      El ClientRouter, tras llegar, hace `location.href = to.href` con la misma ancla.
      Chrome no dispara `hashchange` por eso, pero el código del enrutador lo deja a
      cada navegador: se simula, y la cabina no debe volver a poner el día que ya tiene.
    */
    await pagina.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
    await pagina.waitForTimeout(600);
    const { avisos, destellos, puesta, reloj } = await pagina.evaluate(() => ({
      avisos: window.__avisos,
      destellos: window.__destellos,
      puesta: document.querySelector('.tecla[data-puesta]')?.id,
      reloj: document.querySelector('[data-reloj-fecha]').textContent,
    }));
    assert.equal(puesta, '2025-09-02');
    assert.match(reloj, /SEP/i);
    // Llegar por las migas es llegar por la dirección: el día se pone callado, sin repetirlo.
    assert.equal(destellos, 0, 'destellos de los cartuchos');
    assert.deepEqual(avisos, [], 'avisos para lectores de pantalla');

    // Un ancla nueva sí cambia el día, y entonces se avisa.
    await pagina.evaluate(() => {
      location.hash = '#2025-09-03';
    });
    await pagina.waitForFunction(() => document.querySelector('.tecla[data-puesta]')?.id === '2025-09-03');
    assert.equal((await pagina.evaluate(() => window.__avisos)).length, 1);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('tras un programa que se mide, uno sin permiso CORS suena con las luces quietas y sin bucle', async () => {
  const { pagina, errores, cerrar } = await abrir();
  try {
    await pagina.addInitScript(() => {
      window.__cuadros = 0;
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) => {
        window.__cuadros++;
        return original(fn);
      };
    });
    await pagina.goto(`${base}/podcast`);
    await pagina.waitForSelector('[data-cabina][data-viva]');
    await pagina.click('[data-cartucho][data-tipo="agenda"]');
    await pagina.waitForFunction(() => document.querySelectorAll('[data-led].on').length > 0, null, { timeout: 10_000 });

    await pagina.click('[data-cartucho][data-tipo="informativo"]');
    await pagina.waitForFunction(
      () => {
        const a = document.querySelector('audio[data-audio-cabina]');
        return a.dataset.sinPermiso === '1' && !a.paused && a.currentTime > 0.3;
      },
      null,
      { timeout: 10_000 }
    );
    await pagina.waitForTimeout(800); // lo que tardan en caer las luces
    const antes = await pagina.evaluate(() => window.__cuadros);
    await pagina.waitForTimeout(1000);
    const cuadros = (await pagina.evaluate(() => window.__cuadros)) - antes;
    assert.ok(cuadros < 5, `cuadros pedidos en un segundo con el programa sin medir: ${cuadros}`);
    assert.equal(await pagina.evaluate(() => document.querySelectorAll('[data-led].on').length), 0);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('con la cabina viva, la barra espaciadora pone el día sin mover la página', async () => {
  const { pagina, errores, cerrar } = await abrir();
  try {
    await pagina.goto(`${base}/podcast`);
    await pagina.waitForSelector('[data-cabina][data-viva]');
    await pagina.focus('[data-botonera][data-puesta] a[data-tecla="2025-11-20"]');
    const antes = await pagina.evaluate(() => scrollY);
    await pagina.keyboard.press('Space');
    assert.equal(await pagina.evaluate(() => document.querySelector('.tecla[data-puesta]')?.id), '2025-11-20');
    assert.equal(await pagina.evaluate(() => scrollY), antes);
    assert.equal(await pagina.getAttribute('a[data-tecla="2025-11-20"]', 'aria-pressed'), 'true');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('una banda sin campañas no se reserva: la columna no se mueve cuando llegan los anuncios', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1300 });
  try {
    await pagina.goto(`${base}/podcast`, { waitUntil: 'domcontentloaded' });
    const columna = () => pagina.$eval('.con-bandas > div', (c) => Math.round(c.getBoundingClientRect().left * 10) / 10);
    const antes = await columna();
    // «Ninguna» si el carril ya se hidrató y se retiró solo: lo que cuenta es que no ocupe sitio.
    const display = (lado) =>
      pagina.evaluate((l) => {
        const banda = document.querySelector(`[data-ad-rail="${l}"]`);
        return banda ? getComputedStyle(banda).display : 'ninguna';
      }, lado);
    assert.ok(['none', 'ninguna'].includes(await display('right')), 'la derecha, sin campañas, no ocupa sitio desde el principio');
    assert.equal(await pagina.evaluate(() => document.body.hasAttribute('data-sin-banda-derecha')), true);
    assert.equal(await pagina.evaluate(() => document.body.hasAttribute('data-sin-banda-izquierda')), false);
    assert.equal(await display('left'), 'block');
    await pagina.waitForSelector('[data-ad-rail="left"] [data-ad-slot="izq-1"]');
    await pagina.waitForTimeout(300);
    assert.equal(await columna(), antes, 'la columna sigue donde estaba');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('un YouTube en una banda de menos de 200 px sale como portada; con sitio, reproductor con sandbox', async () => {
  for (const [ancho, esperado] of [[1300, 'portada'], [1600, 'reproductor']]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.goto(`${base}/podcast`);
      const banda = '[data-ad-rail="left"] [data-ad-slot="izq-1"]';
      if (esperado === 'portada') {
        // La portada lleva al vídeo en YouTube, aparte: sin enlace sería una imagen muerta.
        const enlace = await pagina.waitForSelector(
          `${banda} a[href="https://www.youtube.com/watch?v=${YOUTUBE}"][target="_blank"]:has(img[src="https://i.ytimg.com/vi/${YOUTUBE}/hqdefault.jpg"])`,
          { state: 'attached' }
        );
        assert.match(await enlace.getAttribute('rel'), /^(?=.*\bnoopener\b)(?=.*\bsponsored\b)/);
        assert.equal(await pagina.locator(`${banda} iframe`).count(), 0, `a ${ancho} px no cabe el reproductor`);
        assert.ok((await pagina.$eval(banda, (h) => h.getBoundingClientRect().width)) < 200);
      } else {
        const marco = await pagina.waitForSelector(`${banda} iframe[src^="https://www.youtube-nocookie.com/embed/${YOUTUBE}?"]`, { state: 'attached' });
        assert.match(await marco.getAttribute('sandbox'), /\ballow-scripts\b.*\ballow-same-origin\b/);
        assert.equal(await pagina.locator(`${banda} img[src*="ytimg"]`).count(), 0);
      }
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* El tiempo de la cabecera, inventado: las horas alrededor del momento de la prueba. */
const H = 3_600_000;
function tiempoInventado() {
  const hora = Math.floor(Date.now() / H) * H;
  return {
    tiempo: {
      municipio: 'Vera', codigo: '04100', maxima: 22, minima: 15, cielo: 'Parcialmente nuboso', icono: 'nubes', simbolo: 'partlycloudy',
      ahora: { temperatura: 21, noche: false, cielo: 'Parcialmente nuboso', icono: 'nubes', simbolo: 'partlycloudy' },
      horas: [0, 1, 2].map((i) => ({ hora: new Date(hora + i * H).toISOString(), temperatura: 21 - i, simbolo: 'partlycloudy', noche: false })),
    },
  };
}
const conTiempo = (pagina) =>
  pagina.route('**/api/tiempo.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(tiempoInventado()) }));
/** Que una caja esté entera dentro de la ventana, sin desbordar por la derecha. */
const dentro = async (pagina, loc) => {
  const c = await loc.boundingBox();
  const ancho = await pagina.evaluate(() => innerWidth);
  return c && c.width > 0 && c.x >= 0 && c.x + c.width <= ancho;
};

prueba('el tiempo de la cabecera se ve, se entiende y lleva a /tiempo en escritorio, tableta y móvil', async () => {
  for (const [ancho, donde] of [[1440, 'header > div'], [820, 'header > div'], [390, 'nav']]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTiempo(pagina);
      await pagina.goto(`${base}/podcast`);
      const enlace = pagina.locator(`${donde} a[href="/tiempo?municipio=04100"]`).first();
      await enlace.waitFor({ state: 'visible' });
      assert.ok(await dentro(pagina, enlace), `a ${ancho} px el tiempo cabe en la pantalla`);
      const texto = (await enlace.innerText()).replace(/\s+/g, ' ');
      assert.match(texto, /21°/, `a ${ancho} px se ve la temperatura de ahora`);
      assert.match(texto, /vera/i, `a ${ancho} px se ve el municipio`);
      // Lo que oye un lector de pantalla: qué es cada número. Sin aria-label (20-dic): el nombre es el propio texto, más «mínima» y «máxima».
      const nombre = (await enlace.ariaSnapshot()).split('\n')[0];
      for (const parte of [/vera/i, /21°/, /mínima 15°/, /máxima 22°/]) assert.match(nombre, parte, `a ${ancho} px el lector de pantalla oye ${parte}`);
      if (ancho >= 768) assert.match(texto, /15°.*22°/, 'la mínima y la máxima, en orden');
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `a ${ancho} px nada se sale`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('pulsar el tiempo abre /tiempo con el mismo municipio, y la dirección elige la ficha', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await conTiempo(pagina);
    await pagina.goto(`${base}/podcast`);
    await pagina.locator('header > div a[href="/tiempo?municipio=04100"]').click();
    await pagina.waitForURL(`${base}/tiempo?municipio=04100`);
    await pagina.waitForFunction(() => document.querySelector('#ficha-tiempo-titulo')?.textContent?.trim() === 'Vera');
    await pagina.goto(`${base}/tiempo?municipio=04049`);
    await pagina.waitForFunction(() => document.querySelector('#ficha-tiempo-titulo')?.textContent?.trim() === 'Garrucha');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('encima del menú, la marca de Radio Actualidad sin frecuencia, con las rayas lisas mientras no suena, también en el móvil', async () => {
  for (const ancho of [1440, 820, 390]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.goto(`${base}/podcast`);
      const indicativo = pagina.locator('header [data-indicativo-radio]');
      await indicativo.waitFor({ state: 'visible' });
      assert.equal((await indicativo.innerText()).replace(/\s+/g, ' ').trim(), 'RADIO Actualidad');
      assert.ok(await dentro(pagina, indicativo), `a ${ancho} px el indicativo cabe`);
      const rayas = await indicativo.locator('.marca-radio__amplitud').evaluateAll((gs) => gs.map((g) => g.getBoundingClientRect().height));
      assert.equal(rayas.length, 2, 'una raya a cada lado de RADIO');
      assert.ok(rayas.every((alto) => alto < 1), `apagada, las rayas son lisas: ${rayas}`);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/** Dónde empieza la barra del menú: si la cabecera crece al llegar algo, todo lo de debajo salta. */
const altoCabecera = (pagina) => pagina.evaluate(() => Math.round(document.querySelector('nav').getBoundingClientRect().top));

prueba('cuando llegan la fecha y el tiempo la cabecera no crece: nada salta debajo', async () => {
  for (const ancho of [1440, 1024, 820, 390]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      let soltar;
      const llega = new Promise((r) => (soltar = r));
      await pagina.route('**/api/tiempo.json', async (r) => {
        await llega;
        await r.fulfill({ contentType: 'application/json', body: JSON.stringify(tiempoInventado()) });
      });
      await pagina.goto(`${base}/podcast`);
      const alCargar = await altoCabecera(pagina);
      if (ancho >= 768) await pagina.waitForFunction(() => /\d/.test(document.querySelector('header > div > div')?.textContent ?? ''));
      const conFecha = await altoCabecera(pagina);
      soltar();
      await pagina.locator('a[href="/tiempo?municipio=04100"]:visible').first().waitFor();
      const yaConTiempo = await altoCabecera(pagina);
      assert.deepEqual([alCargar, conFecha], [yaConTiempo, yaConTiempo], `a ${ancho} px la barra del menú no se mueve`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* El tiempo de la comarca, inventado: un municipio con su hora y tres días. */
function levanteInventado() {
  const hora = Math.floor(Date.now() / H) * H;
  const dia = (n) => new Date(hora + n * 24 * H).toISOString().slice(0, 10);
  return {
    completo: true,
    actualizado: new Date(hora).toISOString(),
    municipios: [{
      codigo: '04100', nombre: 'Vera',
      tiempo: {
        municipio: 'Vera', codigo: '04100', maxima: 22, minima: 15, cielo: 'Parcialmente nuboso', icono: 'nubes', simbolo: 'partlycloudy',
        vientoKmh: 12, vientoGrados: 270, actualizado: new Date(hora).toISOString(),
        ahora: { temperatura: 21, sensacion: 20, humedad: 60, noche: false, cielo: 'Parcialmente nuboso', icono: 'nubes', simbolo: 'partlycloudy', vientoKmh: 12, vientoGrados: 270 },
        horas: [0, 1, 2].map((i) => ({ hora: new Date(hora + i * H).toISOString(), temperatura: 21 - i, simbolo: 'partlycloudy', noche: false })),
        proximos: [1, 2, 3].map((n) => ({ fecha: dia(n), maxima: 20 + n, minima: 12, cielo: 'Despejado', icono: 'sol', simbolo: 'clearsky_day', lluviaMm: 0, vientoKmh: 10, vientoGrados: 90 })),
      },
    }],
  };
}

prueba('en /tiempo, cuando llega la predicción nada salta: los días y el mapa se quedan donde estaban (20-dic)', async () => {
  // Medido en móvil el 20-dic: la cabecera crecía 230 px al llegar los datos
  // (la entradilla y el arco del sol) y empujaba los días y el mapa: CLS 0,11.
  // Y en ordenador el 26-dic encogía 17 px si el titular de verdad cabía en una
  // línea, porque el de carga ocupa dos: CLS 0,10-0,13. Por eso, con dos cielos.
  const cielos = [
    { cielo: 'Parcialmente nuboso', icono: 'nubes', simbolo: 'partlycloudy' },
    { cielo: 'Despejado', icono: 'sol', simbolo: 'clearsky' },
  ];
  for (const ancho of [1440, 1024, 900, 390]) for (const cielo of cielos) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      let soltar;
      const llega = new Promise((r) => (soltar = r));
      await pagina.route('**/api/tiempo/levante.json', async (r) => {
        await llega;
        const datos = levanteInventado();
        Object.assign(datos.municipios[0].tiempo, cielo);
        Object.assign(datos.municipios[0].tiempo.ahora, cielo);
        await r.fulfill({ contentType: 'application/json', body: JSON.stringify(datos) });
      });
      const donde = () => pagina.evaluate(() => ['.dias-t', 'figure.mapa-t', '.dia-t'].map((s) => {
        const c = document.querySelector(s)?.getBoundingClientRect();
        return c ? [Math.round(c.top + scrollY), Math.round(c.height)] : null;
      }));
      await pagina.goto(`${base}/tiempo`);
      await pagina.locator('.dias-t').waitFor();
      await pagina.waitForFunction(() => document.querySelector('.titular-t')?.textContent?.includes('Consultando'));
      const antes = await donde();
      soltar();
      await pagina.locator('.portada-t .arco-t:not(.arco-hueco)').waitFor();
      await pagina.waitForFunction(() => document.querySelectorAll('.dia-t').length === 5);
      const despues = await donde();
      assert.ok(antes.every(Boolean), `a ${ancho} px están los días y el mapa`);
      assert.deepEqual(despues, antes, `a ${ancho} px, ${cielo.cielo}, los días y el mapa no se mueven`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/*
  Accesibilidad con axe (revisión del 20-dic). En producción salían: un botón de la
  radio sin nombre en el móvil, nombres accesibles que no empezaban por el texto que
  se ve, páginas sin región principal (y con dos «banner») y rótulos grises pequeños
  que no llegaban al contraste AA. Estas reglas no deben volver a fallar en ninguna
  plantilla.
*/
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const REGLAS_AXE = ['button-name', 'link-name', 'label-content-name-mismatch', 'landmark-one-main', 'landmark-no-duplicate-banner',
  'landmark-unique', 'region', 'bypass', 'color-contrast', 'image-alt', 'aria-allowed-attr', 'aria-valid-attr-value'];

prueba('axe: ninguna plantilla falla en nombres, regiones ni contraste, en escritorio y en móvil (20-dic)', async () => {
  const rutas = ['/', `/${NOTICIA.slug}/`, '/seccion/noticias', '/seccion/mancomunidad', '/seccion/vera', '/tiempo', '/tiempo/vera', '/podcast', '/agenda', '/contacto', '/legal/aviso-legal', '/marau-9-aniversario', '/esto-no-existe'];
  const fallos = [];
  // Y una pasada en el modo noche de la web (el que guarda su botón), en escritorio.
  for (const [ancho, noche] of [[1440, false], [390, false], [1440, true]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho, movimiento: 'reduce' });
    try {
      if (noche) {
        await pagina.addInitScript(() => {
          // También corre en los marcos sin almacenamiento (about:blank, incrustados): ahí no hay nada que guardar.
          try {
            localStorage.setItem('a24h-theme', 'dark');
          } catch {
            /* sin almacenamiento */
          }
        });
      }
      await conTiempo(pagina);
      for (const ruta of rutas) {
        await pagina.goto(base + ruta, { waitUntil: 'load' });
        await pagina.waitForTimeout(600);
        await pagina.evaluate(AXE);
        // Fuera: el piloto «En el aire» apagado y las teclas planas de la botonera son
        // componentes inactivos, que la pauta de contraste (WCAG 1.4.3) exime; el
        // diseño los quiere apagados. Encendidos sí se comprueban (no lo están aquí).
        const contexto = { exclude: [['.cabina:not([data-estado="sonando"]) .piloto'], ['.tecla[data-estado="plana"]']] };
        const { violations } = await pagina.evaluate(
          ([reglas, ctx]) => window.axe.run(ctx, { runOnly: { type: 'rule', values: reglas }, resultTypes: ['violations'] }),
          [REGLAS_AXE, { include: [['html']], ...contexto }],
        );
        // Cada región complementaria con nombre: en la lista de regiones del lector de
        // pantalla, «Noticias relacionadas» y no «complementario» a secas (validador, 20-dic).
        for (const sinNombre of await pagina.evaluate(() =>
          [...document.querySelectorAll('aside:not([aria-label]):not([aria-labelledby])')].map((a) => a.outerHTML.slice(0, 120)),
        )) {
          fallos.push(`${ruta} @${ancho}${noche ? ' noche' : ''}: <aside> sin nombre ‹${sinNombre}›`);
        }
        for (const v of violations) {
          for (const n of v.nodes.slice(0, 3)) {
            const motivo = (n.any?.[0]?.message ?? n.failureSummary ?? '').split('\n')[0].slice(0, 160);
            // El principio del HTML: con los selectores de Tailwind solo, no se sabe qué elemento es.
            fallos.push(`${ruta} @${ancho}${noche ? ' noche' : ''}: ${v.id} → ${n.target.join(' ')} ${motivo} ‹${n.html.replace(/\s+/g, ' ').slice(0, 140)}›`);
          }
        }
      }
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally {
      await cerrar();
    }
  }
  assert.deepEqual(fallos, [], '\n' + fallos.join('\n'));
});

prueba('con el teclado, el primer Tab es «Saltar al contenido»: se ve al recibir el foco y lleva a la región principal (20-dic)', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    for (const ruta of ['/', `/${NOTICIA.slug}/`, '/contacto']) {
      await pagina.goto(base + ruta, { waitUntil: 'load' });
      await pagina.keyboard.press('Tab');
      const enfocado = await pagina.evaluate(() => {
        const el = document.activeElement;
        const caja = el?.getBoundingClientRect();
        return { texto: el?.textContent?.trim(), destino: el?.getAttribute('href'), ancho: caja?.width ?? 0, alto: caja?.height ?? 0 };
      });
      assert.equal(enfocado.texto, 'Saltar al contenido', `${ruta}: el primer Tab`);
      assert.equal(enfocado.destino, '#contenido');
      assert.ok(enfocado.ancho > 40 && enfocado.alto > 16, `${ruta}: con el foco se ve`);
      assert.equal(await pagina.locator('main#contenido').count(), 1, `${ruta}: hay una región principal y lleva ese id`);
    }
    assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
  } finally {
    await cerrar();
  }
});

/** La radio se queda «conectando»: puesta, sin sonar y sin rendirse mientras dura la prueba. */
const conRadioColgada = async (pagina) => {
  await pagina.route('**/radio/stream**', () => {});
  await pagina.addInitScript(() => {
    window.__barridos = 0;
    new MutationObserver((cambios) => {
      for (const c of cambios) if (c.target.hasAttribute('data-sintonizando')) window.__barridos++;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-sintonizando'] });
  });
};

// La del pie de la página: la tarjeta de la radio de la portada también tiene su <footer>.
const PIE_RADIO = 'footer [data-marca-radio].marca-radio--pie';

prueba('ninguna página da la frecuencia (22-dic): portada, informativos, una ficha y contacto; el pie lleva la marca', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    for (const ruta of ['/', '/podcast', '/podcast/informativo-21-11-2025', '/contacto']) {
      await pagina.goto(`${base}${ruta}`);
      await pagina.locator(PIE_RADIO).waitFor({ state: 'attached' });
      const texto = await pagina.evaluate(() => document.body.innerText);
      assert.doesNotMatch(texto, /105[.,]6|\bFM\b/, `en ${ruta}`);
      assert.equal(
        (await pagina.locator(PIE_RADIO).innerText()).replace(/\s+/g, ' ').trim(),
        'RADIO Actualidad',
        `el pie de ${ruta}`
      );
    }
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('la marca de la cabecera forma bloque con el botón de escuchar y la luna: de un borde al otro, también sonando', async () => {
  // 22-dic (Jorge): en escritorio la marca quedaba más debajo de la luna que del botón. Ahora va de borde a borde,
  // como en el móvil, y el botón no cambia de ancho al pasar de «Escuchar» a «En directo».
  const medir = (pagina) =>
    pagina.evaluate(() => {
      const caja = (e) => e.getBoundingClientRect();
      const boton = caja(document.querySelector('header button[title$="Radio Actualidad"], header button[title^="Pausar"]'));
      const luna = caja(document.querySelector('header button[title^="Cambiar a tema"] svg'));
      const marca = caja(document.querySelector('header [data-indicativo-radio]'));
      const logo = caja(document.querySelector('header a[aria-label^="Actualidad Almanzora"]'));
      return { boton: [boton.left, boton.right], luna: luna.right, marca: [marca.left, marca.right], logo: logo.right };
    });
  for (const ancho of [390, 768, 1024, 1440, 1920]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTiempo(pagina);
      await conRadioColgada(pagina);
      await pagina.goto(`${base}/podcast`);
      await pagina.locator('header [data-indicativo-radio]').waitFor();
      const parada = await medir(pagina);
      assert.ok(Math.abs(parada.marca[0] - parada.boton[0]) <= 1, `a ${ancho} px la marca empieza donde el botón: ${JSON.stringify(parada)}`);
      assert.ok(Math.abs(parada.marca[1] - parada.luna) <= 1, `a ${ancho} px la marca acaba donde la luna: ${JSON.stringify(parada)}`);
      assert.ok(parada.logo <= parada.boton[0], `a ${ancho} px la oreja no pisa el logo`);
      await pagina.locator('header button[title^="Escuchar"]').click();
      await pagina.locator('header [data-indicativo-radio][data-sonando]').waitFor();
      const sonando = await medir(pagina);
      assert.deepEqual(sonando, parada, `a ${ancho} px nada se mueve al encender la radio`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('la señal entra al encender la radio, y no otra vez al cambiar de página con la radio puesta', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await conTiempo(pagina);
    await conRadioColgada(pagina);
    await pagina.goto(`${base}/podcast`);
    await pagina.locator('header [data-indicativo-radio]').waitFor();
    await pagina.locator('header button[title^="Escuchar"]').click();
    await pagina.locator('header [data-indicativo-radio][data-sonando]').waitFor();
    await pagina.waitForFunction(() => window.__barridos === 1);
    await pagina.waitForFunction(() => !document.querySelector('[data-indicativo-radio][data-sintonizando]'));
    const onda = await pagina.locator('header [data-indicativo-radio] .marca-radio__amplitud').first().evaluate((g) => g.getBoundingClientRect().height);
    assert.ok(onda > 3, `sonando, la raya es una onda: ${onda} px de alto`);
    // Por el menú, sin recargar: la cabecera se vuelve a montar con la radio sonando.
    await pagina.evaluate(() => (window.__mismaVisita = true));
    await pagina.locator('nav a[href="/tiempo"]').first().click();
    await pagina.waitForURL(`${base}/tiempo`);
    await pagina.locator('header [data-indicativo-radio][data-sonando]').waitFor();
    await pagina.waitForTimeout(1500);
    assert.equal(await pagina.evaluate(() => window.__mismaVisita), true, 'se cambió de página sin recargar');
    assert.equal(await pagina.evaluate(() => window.__barridos), 1, 'al cambiar de página la señal no vuelve a entrar');
    // Apagarla y encenderla otra vez sí es sintonizar de nuevo.
    await pagina.locator('header button[title^="Pausar"]').click();
    await pagina.locator('header [data-indicativo-radio]:not([data-sonando])').waitFor();
    await pagina.locator('header button[title^="Escuchar"]').click();
    await pagina.waitForFunction(() => window.__barridos === 2);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('encender y apagar la radio enseguida no deja la señal a medias', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await conRadioColgada(pagina);
    await pagina.goto(`${base}/podcast`);
    await pagina.locator('header [data-indicativo-radio]').waitFor();
    await pagina.locator('header button[title^="Escuchar"]').click();
    await pagina.locator('header button[title^="Pausar"]').click();
    await pagina.waitForTimeout(1600);
    assert.equal(await pagina.locator('[data-indicativo-radio][data-sintonizando]').count(), 0, 'la señal no se queda a medias');
    const rayas = await pagina.locator('header [data-indicativo-radio] .marca-radio__amplitud').evaluateAll((gs) => gs.map((g) => g.getBoundingClientRect().height));
    assert.ok(rayas.every((alto) => alto < 1), `apagada otra vez, las rayas vuelven a ser lisas: ${rayas}`);
    await pagina.locator('header button[title^="Escuchar"]').click();
    await pagina.waitForFunction(() => window.__barridos === 2, null, { timeout: 3000 });
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('en un móvil estrecho la píldora del tiempo no le quita sitio al nombre de la sección', async () => {
  for (const ancho of [320, 360, 390]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTiempo(pagina);
      await pagina.goto(`${base}/podcast`);
      const pildora = pagina.locator('nav a[href="/tiempo?municipio=04100"]');
      await pildora.waitFor({ state: 'visible' });
      assert.ok(await dentro(pagina, pildora), `a ${ancho} px la píldora cabe`);
      assert.match(await pildora.innerText(), /21°/);
      const etiqueta = pagina.locator('nav button[aria-haspopup="dialog"] span.truncate');
      assert.ok(await etiqueta.evaluate((e) => e.scrollWidth <= e.clientWidth), `a ${ancho} px la sección se lee entera`);
      // Lo de dentro de un dibujo no cuenta: lo recorta el propio svg (la onda de la marca de la radio es más larga que su raya).
      const fuera = await pagina.evaluate(() =>
        [...document.querySelectorAll('body *:not(svg *)')]
          .filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
          .slice(0, 4)
          .map((e) => `${e.tagName}.${String(e.className).slice(0, 50)}`)
      );
      assert.deepEqual(fuera, [], `a ${ancho} px nada se sale por la derecha`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/** El peor contraste del texto pequeño dentro de unas cajas, con su fondo real (capas con transparencia incluidas). */
/*
  El tema elegido, guardado antes de que cargue la página. El script corre
  también en los iframe, y en el del vídeo de una banda (con sandbox)
  localStorage está prohibido: ahí no hace falta y no debe romper la prueba.
*/
const conTema = (pagina, tema) =>
  pagina.addInitScript((t) => {
    try {
      localStorage.setItem('a24h-theme', t);
    } catch {
      /* iframe sin permiso */
    }
  }, tema);

const peorContraste = (pagina, cajas) =>
  pagina.evaluate((dondeMirar) => {
    const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (color) => {
      lienzo.clearRect(0, 0, 1, 1);
      lienzo.fillStyle = color;
      lienzo.fillRect(0, 0, 1, 1);
      const d = lienzo.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const sobre = (arriba, abajo) => [0, 1, 2].map((i) => arriba[i] * arriba[3] + abajo[i] * (1 - arriba[3])).concat(1);
    const fondo = (el) => {
      const capas = [];
      for (let e = el; e; e = e.parentElement) capas.push(rgba(getComputedStyle(e).backgroundColor));
      return capas.reverse().reduce((abajo, capa) => sobre(capa, abajo), [255, 255, 255, 1]);
    };
    const luz = (c) =>
      [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
        const v = c[i] / 255;
        return s + k * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      }, 0);
    let peor = { razon: Infinity, texto: '' };
    for (const caja of document.querySelectorAll(dondeMirar))
      for (const el of caja.querySelectorAll('*')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const estilo = getComputedStyle(el);
        if (!el.getClientRects().length || parseFloat(estilo.fontSize) >= 24) continue;
        const f = fondo(el);
        const [a, b] = [luz(sobre(rgba(estilo.color), f)), luz(f)].sort((x, y) => y - x);
        const razon = (a + 0.05) / (b + 0.05);
        if (razon < peor.razon) peor = { razon: Math.round(razon * 100) / 100, texto: el.textContent.trim() };
      }
    return peor;
  }, cajas);

prueba('los rótulos pequeños del tiempo y de la radio se leen: contraste AA en claro y en oscuro', async () => {
  for (const [ancho, tema] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTema(pagina, tema);
      await conTiempo(pagina);
      await pagina.goto(`${base}/podcast`);
      await pagina.locator('a[href="/tiempo?municipio=04100"]:visible').first().waitFor();
      const peor = await peorContraste(pagina, 'a[href="/tiempo?municipio=04100"], [data-indicativo-radio]');
      assert.ok(peor.razon >= 4.5, `a ${ancho} px en ${tema}: «${peor.texto}» con ${peor.razon}:1`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('el anuncio intercalado mide 300×600 y, en un móvil de 320 px, encoge con su proporción sin sacar la página', async () => {
  for (const [ancho, esperado] of [[390, [300, 600]], [320, [288, 576]]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.goto(`${base}/podcast`);
      const hueco = pagina.locator('.hueco-anuncio:visible').first();
      await hueco.waitFor();
      const caja = await hueco.boundingBox();
      assert.deepEqual([Math.round(caja.width), Math.round(caja.height)], esperado, `a ${ancho} px`);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('el punto de ahora no se sale de la regla aunque haga justo la máxima o la mínima', async () => {
  for (const grados of [22, 15]) {
    const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
    try {
      const t = tiempoInventado();
      t.tiempo.horas = t.tiempo.horas.map((h) => ({ ...h, temperatura: grados }));
      await pagina.route('**/api/tiempo.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(t) }));
      await pagina.goto(`${base}/podcast`);
      await pagina.locator('header .punto-ahora').waitFor();
      await pagina.waitForTimeout(1200); // lo que tarda en llegar a su sitio
      const [regla, punto] = await pagina.evaluate(() =>
        ['.regla-tiempo', '.punto-ahora'].map((s) => {
          const r = document.querySelector(`header ${s}`).getBoundingClientRect();
          return [Math.round(r.left * 10) / 10, Math.round(r.right * 10) / 10];
        })
      );
      assert.ok(punto[0] >= regla[0] && punto[1] <= regla[1], `a ${grados}°, el punto ${punto} dentro de la regla ${regla}`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* ---- La tarjeta de informativos de la portada (propuesta C, 19-dic) ---- */

const TARJETA = '[data-portada-sonora]';

prueba('la tarjeta de informativos: la fecha grande del último día, escuchar su informativo y los días de antes', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await pagina.goto(`${base}/`);
    const tarjeta = pagina.locator(`${TARJETA}:not([aria-busy])`);
    await tarjeta.waitFor();
    assert.equal(await tarjeta.locator('[data-numero]').innerText(), '21');
    assert.match(await tarjeta.locator('[data-fecha]').innerText(), /viernes\s+noviembre/i);
    assert.match(await tarjeta.locator('[data-programa]').innerText(), /^informativo$/i);

    const botonEscuchar = tarjeta.locator('a[data-escuchar]');
    assert.equal(await botonEscuchar.getAttribute('href'), '/podcast/informativo-21-11-2025');
    assert.match(await botonEscuchar.innerText(), /Escuchar[\s\S]*5 min/i);
    assert.match(await botonEscuchar.getAttribute('aria-label'), /informativo del viernes, 21 de noviembre de 2025/i);

    const tambien = tarjeta.locator('a[data-tambien]');
    assert.equal(await tambien.getAttribute('href'), '/podcast/agenda-cultural-21-11-2025');
    assert.match(await tambien.innerText(), /Agenda cultural · 5 min/);

    const antes = await tarjeta.locator('a[data-antes]').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.innerText.replace(/\s+/g, ' ').toLowerCase()]));
    assert.deepEqual(antes, [
      ['/podcast#2025-11-20', 'jue 20'],
      ['/podcast#2025-11-04', 'mar 4'],
      ['/podcast#2025-11-03', 'lun 3'],
      ['/podcast#2025-09-03', 'mié 3'],
    ]);
    assert.equal(await tarjeta.locator('a[data-archivo]').getAttribute('href'), '/podcast');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('la tarjeta de informativos no hace saltar la fila cuando llegan las emisiones', async () => {
  for (const ancho of [1440, 390]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      let soltar;
      const retenida = new Promise((r) => (soltar = r));
      await pagina.route('**/api/podcast/recientes.json*', async (r) => {
        await retenida;
        await r.continue();
      });
      await pagina.goto(`${base}/`);
      const fila = pagina.locator(`section:has(${TARJETA})`);
      await pagina.locator(`${TARJETA}[aria-busy]`).waitFor();
      const antes = await fila.boundingBox();
      const tarjetaAntes = await pagina.locator(TARJETA).boundingBox();
      soltar();
      await pagina.locator(`${TARJETA}:not([aria-busy])`).waitFor();
      const despues = await fila.boundingBox();
      const tarjetaDespues = await pagina.locator(TARJETA).boundingBox();
      assert.ok(Math.abs(despues.height - antes.height) <= 1, `a ${ancho} px la fila pasa de ${antes.height} a ${despues.height}`);
      assert.ok(Math.abs(tarjetaDespues.height - tarjetaAntes.height) <= 1, `a ${ancho} px la tarjeta pasa de ${tarjetaAntes.height} a ${tarjetaDespues.height}`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('la tarjeta de informativos cabe en un móvil de 320 px y se lee: contraste AA en claro y en oscuro', async () => {
  for (const [ancho, tema] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark'], [320, 'light']]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTema(pagina, tema);
      await pagina.goto(`${base}/`);
      const tarjeta = pagina.locator(`${TARJETA}:not([aria-busy])`);
      await tarjeta.waitFor();
      const fuera = await tarjeta.evaluate((t) => {
        const caja = t.getBoundingClientRect();
        return [...t.querySelectorAll('*')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width && (r.right > caja.right + 0.5 || r.left < caja.left - 0.5);
          })
          .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
      });
      assert.deepEqual(fuera, [], `a ${ancho} px nada se sale de la tarjeta`);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `a ${ancho} px`);
      const peor = await peorContraste(pagina, TARJETA);
      assert.ok(peor.razon >= 4.5, `a ${ancho} px en ${tema}: «${peor.texto}» con ${peor.razon}:1`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* El peor caso de fecha: el día de la semana y el mes más largos, con número de dos cifras. */
const PEOR_FECHA = {
  episodios: [
    ['Informativo 28/09/2022', '2022-09-28T17:00:00Z', 7576],
    ['Agenda Cultural 28/09/2022', '2022-09-28T16:00:00Z', 868],
    ['Informativo 27/09/2022', '2022-09-27T17:00:00Z', 6000],
    ['Informativo 26/09/2022', '2022-09-26T17:00:00Z', 6000],
    ['Informativo 23/09/2022', '2022-09-23T17:00:00Z', 6000],
    ['Informativo 22/09/2022', '2022-09-22T17:00:00Z', 6000],
  ].map(([titulo, publicadoEn, duracionS], i) => ({
    id: 500 + i,
    slug: titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    titulo,
    tipo: titulo.startsWith('Agenda') ? 'agenda' : 'informativo',
    duracionS,
    publicadoEn,
  })),
  total: 6,
  horas: 10,
};

prueba('en la tarjeta más estrecha de la web (274 px, con las bandas de publicidad) todo cabe y nada se parte', async () => {
  // [ancho de la ventana, ancho forzado de la fila o null]: 862 px de fila dejan cada tarjeta en 274 px.
  for (const [ancho, fila] of [[1440, 862], [320, null]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.route('**/api/podcast/recientes.json*', (r) =>
        r.fulfill({ contentType: 'application/json', body: JSON.stringify(PEOR_FECHA) })
      );
      await pagina.goto(`${base}/`);
      const tarjeta = pagina.locator(`${TARJETA}:not([aria-busy])`);
      await tarjeta.waitFor();
      if (fila) await pagina.locator(`section:has(${TARJETA})`).evaluate((s, w) => (s.style.width = `${w}px`), fila);
      const medida = await tarjeta.evaluate((t) => {
        const caja = t.getBoundingClientRect();
        const fuera = [...t.querySelectorAll('*')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width && (r.right > caja.right - 17.5 || r.left < caja.left + 17.5);
          })
          .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)} «${e.textContent.trim().slice(0, 20)}»`);
        // Las líneas del TEXTO: un enlace dentro de una fila flex es un bloque y daría un solo rectángulo.
        const lineas = (sel) =>
          [...t.querySelectorAll(sel)].map((e) => {
            const r = document.createRange();
            r.selectNodeContents(e);
            return new Set([...r.getClientRects()].filter((x) => x.width).map((x) => Math.round(x.bottom))).size;
          });
        return {
          ancho: Math.round(caja.width),
          fuera,
          archivo: lineas('a[data-archivo]'),
          antes: new Set([...t.querySelectorAll('a[data-antes]')].map((a) => Math.round(a.getBoundingClientRect().top))).size,
          fecha: t.querySelector('[data-fecha]').innerText.replace(/\s+/g, ' '),
        };
      });
      assert.equal(medida.fecha, 'Miércoles septiembre');
      assert.ok(medida.ancho <= 290, `la tarjeta mide ${medida.ancho} px`);
      assert.deepEqual(medida.fuera, [], `a ${medida.ancho} px nada pisa el margen de la tarjeta`);
      assert.deepEqual(medida.archivo, [1], '«Archivo →» en una sola línea');
      assert.equal(medida.antes, 1, 'los días de antes, en una fila');
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* ------------------------------------------------------------------ */
/* La tarjeta de la radio: la maqueta                                   */

const RADIO = '[data-radio-maqueta]';
/** El Icecast, de mentira: en antena desde hace `horas` y con oyentes, que la tarjeta no debe pintar. */
const conEstadoRadio = (pagina, horas = 5) =>
  pagina.route('**/api/radio/estado.json', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ enAntenaDesde: new Date(Date.now() - horas * H - 60_000).toISOString(), bitrate: 128, oyentes: 7 }),
    })
  );
/** Cuántos píxeles pintados tiene el lienzo de las ondas. */
const pintado = (pagina) =>
  pagina.locator(`${RADIO} canvas[data-ondas]`).evaluate((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n;
  });

prueba('la tarjeta de la radio: la maqueta con su torre, en antena sin contar oyentes, y toda ella enciende y apaga', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await conEstadoRadio(pagina, 5);
    await conRadioColgada(pagina);
    await pagina.goto(`${base}/`);
    const tarjeta = pagina.locator(RADIO);
    await tarjeta.scrollIntoViewIfNeeded();
    await tarjeta.locator('[data-antena]', { hasText: '5 h sin cortar' }).waitFor();
    const texto = (await tarjeta.innerText()).replace(/\s+/g, ' ');
    assert.match(texto, /En antena/i);
    assert.match(texto, /Radio Actualidad/i, 'la marca de la emisora');
    assert.doesNotMatch(texto, /105|\bFM\b/, 'sin frecuencia (22-dic, Jorge)');
    assert.doesNotMatch(texto, /OpenStreetMap|Copernicus|Relieve ©/, 'sin la línea de créditos (19-dic, Jorge)');
    assert.doesNotMatch(texto, /\b7\b|escuch|oyente/i, 'el recuento de oyentes no se pinta');

    await pagina.waitForFunction((sel) => {
      const img = document.querySelector(sel);
      return img?.complete && img.naturalWidth === 1000;
    }, `${RADIO} img[data-maqueta]`);
    await pagina.waitForFunction(() => document.querySelector('[data-radio-maqueta] canvas[data-ondas]')?.dataset.animando === 'si');
    assert.ok((await pintado(pagina)) > 1000, 'las ondas se pintan');

    const boton = tarjeta.locator('button');
    assert.equal(await boton.count(), 1, 'un solo botón');
    assert.equal(await boton.getAttribute('aria-label'), 'Encender Radio Actualidad');
    const caja = await tarjeta.boundingBox();
    const cajaBoton = await boton.boundingBox();
    assert.ok(cajaBoton.width >= caja.width - 2 && cajaBoton.height >= caja.height - 2, 'el botón cubre la tarjeta entera');
    await tarjeta.click({ position: { x: 30, y: caja.height / 2 } });
    assert.equal(await boton.getAttribute('aria-label'), 'Pausar la emisión de Radio Actualidad');
    await tarjeta.getByText('Sonando ahora').waitFor();
    await pagina.locator('header [data-indicativo-radio][data-sonando]').waitFor();
    await boton.press('Enter');
    assert.equal(await boton.getAttribute('aria-label'), 'Encender Radio Actualidad');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('la maqueta sólo se mueve a la vista, y con «reducir movimiento» queda quieta pero pintada', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await conEstadoRadio(pagina);
    await pagina.goto(`${base}/`);
    const lienzo = `${RADIO} canvas[data-ondas]`;
    await pagina.locator(lienzo).waitFor({ state: 'attached' });
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await pagina.locator(RADIO).evaluate((t) => {
      // Lejos de la vista: la tarjeta, bien por debajo del borde de la ventana.
      t.style.marginTop = '3000px';
    });
    await pagina.waitForFunction((sel) => document.querySelector(sel).dataset.animando === 'no', lienzo);
    await pagina.locator(RADIO).scrollIntoViewIfNeeded();
    await pagina.waitForFunction((sel) => document.querySelector(sel).dataset.animando === 'si', lienzo);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }

  const quieta = await abrir({ ancho: 1440, movimiento: 'reduce' });
  try {
    await conEstadoRadio(quieta.pagina);
    await quieta.pagina.goto(`${base}/`);
    const tarjeta = quieta.pagina.locator(RADIO);
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta.pagina.waitForFunction(() => document.querySelector('[data-radio-maqueta] canvas[data-ondas]')?.dataset.animando === 'no');
    await quieta.pagina.waitForFunction(() => {
      const c = document.querySelector('[data-radio-maqueta] canvas[data-ondas]');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return d.some((v, i) => i % 4 === 3 && v);
    });
    const antes = await pintado(quieta.pagina);
    await quieta.pagina.waitForTimeout(800);
    assert.equal(await pintado(quieta.pagina), antes, 'el fotograma no cambia');
    assert.deepEqual(quieta.errores, []);
  } finally {
    await quieta.cerrar();
  }
});

prueba('la tarjeta de la radio cabe de 274 px a un móvil de 320 y se lee: contraste AA en claro y en oscuro', async () => {
  for (const [ancho, tema, fila] of [[1440, 'light', 862], [1440, 'dark', 862], [1920, 'light', null], [390, 'dark', null], [320, 'light', null]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await conTema(pagina, tema);
      await conEstadoRadio(pagina, 60);
      await pagina.goto(`${base}/`);
      const tarjeta = pagina.locator(RADIO);
      await tarjeta.locator('[data-antena]', { hasText: '2 días sin cortar' }).waitFor();
      if (fila) await pagina.locator(`section:has(${RADIO})`).evaluate((s, w) => (s.style.width = `${w}px`), fila);
      const medida = await tarjeta.evaluate((t) => {
        const caja = t.getBoundingClientRect();
        const fuera = [...t.querySelectorAll('header *:not(svg *), footer *:not(svg *)')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width && (r.right > caja.right - 11.5 || r.left < caja.left + 11.5);
          })
          .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)} «${e.textContent.trim().slice(0, 20)}»`);
        const lineas = (sel) => {
          const r = document.createRange();
          r.selectNodeContents(t.querySelector(sel));
          return new Set([...r.getClientRects()].filter((x) => x.width).map((x) => Math.round(x.bottom))).size;
        };
        return {
          ancho: Math.round(caja.width),
          alto: Math.round(caja.height),
          fuera,
          antena: lineas('[data-antena]'),
          lema: lineas('[data-lema]'),
          nombre: lineas('.marca-radio__nombre'),
        };
      });
      if (fila) assert.ok(medida.ancho <= 290, `la tarjeta mide ${medida.ancho} px`);
      assert.deepEqual(medida.fuera, [], `a ${medida.ancho} px nada pisa el margen de la tarjeta`);
      assert.equal(medida.antena, 1, `a ${medida.ancho} px «2 días sin cortar» en una línea`);
      assert.equal(medida.lema, 1, `a ${medida.ancho} px el lema en una línea`);
      assert.equal(medida.nombre, 1, `a ${medida.ancho} px «Actualidad» en una línea`);
      assert.ok(medida.alto >= 330 && medida.alto <= 420, `alta como sus vecinas: ${medida.alto} px`);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `a ${ancho} px`);
      const peor = await peorContraste(pagina, RADIO);
      assert.ok(peor.razon >= 4.5, `a ${medida.ancho} px en ${tema}: «${peor.texto}» con ${peor.razon}:1`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* ------------------------------------------------------------------ */
/* El redactor de guardia en el móvil                                   */

prueba('el redactor de guardia cabe en la pantalla del móvil, también en horizontal: la cruz se ve y cierra', async () => {
  // [ancho, alto visible]: un móvil pequeño, uno corriente con las barras del navegador a la vista, uno en horizontal.
  for (const [ancho, alto] of [[375, 560], [390, 664], [320, 480], [844, 390]]) {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    try {
      await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
      await pagina.route('**/api/stats/**', (r) => r.abort());
      await pagina.goto(`${base}/noticia/${NOTICIA.slug}`);
      const panel = pagina.locator('section[role="dialog"]');
      // El botón se hidrata cuando el navegador está libre (client:idle): se insiste hasta que abra.
      for (let i = 0; i < 20 && !(await panel.count()); i++) {
        await pagina.locator('button.dial-ia').click().catch(() => {});
        await pagina.waitForTimeout(300);
      }
      await panel.waitFor();
      await pagina.waitForTimeout(400);
      const m = await pagina.evaluate(() => {
        const p = document.querySelector('section[role="dialog"]').getBoundingClientRect();
        const x = document.querySelector('button[aria-label="Cerrar el redactor de guardia"]');
        const c = x.getBoundingClientRect();
        const encima = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
        return { arriba: Math.round(p.top), abajo: Math.round(p.bottom), alto: innerHeight, cruzVisible: c.top >= 0 && c.bottom <= innerHeight, cruzLibre: x.contains(encima) };
      });
      assert.ok(m.arriba >= 8, `a ${ancho}×${alto} el panel empieza en ${m.arriba} px: se sale por arriba`);
      assert.ok(m.abajo <= m.alto, `a ${ancho}×${alto} el panel acaba en ${m.abajo} de ${m.alto}`);
      assert.ok(m.cruzVisible && m.cruzLibre, `a ${ancho}×${alto} la cruz no se ve o algo la tapa`);
      await pagina.locator('button[aria-label="Cerrar el redactor de guardia"]').click();
      await panel.waitFor({ state: 'detached' });
      assert.deepEqual(errores, []);
    } finally {
      await contexto.close();
    }
  }
});

/*
  En un MacBook de 13 o 14 pulgadas la ventana es ancha pero baja: con el Dock y las
  barras del navegador quedan de 610 a 860 px. El pie de preguntas se comía el sitio,
  y al pulsar «Traducir» los idiomas se abrían fuera de la vista; macOS esconde la
  barra de desplazamiento, así que parecía que el botón no hacía nada (23-dic).
*/
prueba('el redactor de guardia en un portátil de 13 o 14 pulgadas: todo a la vista, y al pulsar Traducir se ven los idiomas', async () => {
  // [ancho, alto de la ventana]: 13″ a 1280×800 con Dock y sin él, Air con Dock, 14″ con Dock y sin él.
  for (const [ancho, alto] of [[1280, 610], [1280, 680], [1440, 715], [1512, 770], [1512, 860]]) {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto } });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    try {
      await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
      await pagina.route('**/api/stats/**', (r) => r.abort());
      await pagina.goto(`${base}/noticia/${NOTICIA.slug}`);
      const panel = pagina.locator('section[role="dialog"]');
      for (let i = 0; i < 20 && !(await panel.count()); i++) {
        await pagina.locator('button.dial-ia').click().catch(() => {});
        await pagina.waitForTimeout(300);
      }
      await panel.waitFor();
      await pagina.waitForTimeout(400);
      /** De lo que se busca, qué no se ve entero dentro de la zona que se desliza. */
      const escondido = (selector) =>
        pagina.evaluate((s) => {
          const zona = document.querySelector('.cuerpo-ia').getBoundingClientRect();
          return [...document.querySelectorAll(s)]
            .filter((e) => {
              const c = e.getBoundingClientRect();
              return c.top < zona.top - 1 || c.bottom > zona.bottom + 1;
            })
            .map((e) => e.textContent.trim() || e.className);
        }, selector);
      const donde = `a ${ancho}×${alto}`;
      assert.deepEqual(await escondido('.mosaico-ia, .letra-ia'), [], `${donde}, al abrir`);

      await pagina.getByRole('button', { name: /^Traducir/ }).click();
      await pagina.waitForTimeout(500);
      assert.equal(await pagina.locator('.idioma-ia').count(), 4);
      assert.deepEqual(await escondido('.idioma-ia, .letra-ia'), [], `${donde}, con los idiomas abiertos`);

      // Los botones se siguen pudiendo pulsar bien y sus rótulos no se parten ni se salen.
      const mal = await pagina.evaluate(() =>
        [...document.querySelectorAll('.panel-ia button')]
          .filter((b) => b.getBoundingClientRect().height < 30 || b.scrollWidth > b.clientWidth + 1)
          .map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().height)} px`)
      );
      assert.deepEqual(mal, [], `${donde}, botones`);
      assert.deepEqual(errores, []);
    } finally {
      await contexto.close();
    }
  }
});

/*
  En iPhone y iPad (23-dic). En un móvil corriente quedaban fuera de la vista el tamaño de
  letra o los idiomas, y tumbado el panel tenía 24 px útiles. Y el teclado de Safari se pone
  encima de la página sin avisarla: el panel se quedaba detrás.
*/
prueba('el redactor de guardia en iPhone y iPad: todo a la vista de pie y tumbado, se pulsa bien con el dedo y sube sobre el teclado', async () => {
  // Lo que deja Safari con sus barras a la vista: SE, mini, 15, Pro Max, iPad, y dos iPhone tumbados.
  const pantallas = [[375, 553], [375, 629], [390, 659], [430, 739], [768, 954], [667, 331], [734, 343]];
  await Promise.all(pantallas.map(async ([ancho, alto]) => {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    const donde = `a ${ancho}×${alto}`;
    try {
      await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
      await pagina.route('**/api/stats/**', (r) => r.abort());
      await pagina.goto(`${base}/noticia/${NOTICIA.slug}`);
      const panel = pagina.locator('section[role="dialog"]');
      for (let i = 0; i < 30 && !(await panel.count()); i++) {
        await pagina.locator('button.dial-ia').click({ timeout: 2000 }).catch(() => {});
        await pagina.waitForTimeout(300);
      }
      await panel.waitFor();
      await pagina.waitForTimeout(500);
      const escondido = (selector) =>
        pagina.evaluate((s) => {
          const zona = document.querySelector('.cuerpo-ia').getBoundingClientRect();
          return [...document.querySelectorAll(s)]
            .filter((e) => {
              const c = e.getBoundingClientRect();
              return c.top < zona.top - 2 || c.bottom > zona.bottom + 2;
            })
            .map((e) => e.textContent.trim() || e.className);
        }, selector);
      assert.deepEqual(await escondido('.mosaico-ia, .letra-ia'), [], `${donde}, al abrir`);

      // 40 px como poco para el dedo, y sin rótulos cortados.
      const mal = await pagina.evaluate(() =>
        [...document.querySelectorAll('.panel-ia button')]
          .filter((b) => b.getBoundingClientRect().height < 40 || b.scrollWidth > b.clientWidth + 1)
          .map((b) => `${b.textContent.trim() || b.getAttribute('aria-label')} ${Math.round(b.getBoundingClientRect().height)} px`)
      );
      assert.deepEqual(mal, [], `${donde}, botones`);
      // Con menos de 16 px, Safari amplía la página al tocar la caja.
      const letra = await pagina.locator('#pregunta-ia').evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
      assert.ok(letra >= 16, `${donde}, la caja de escribir tiene letra de ${letra} px`);

      await pagina.getByRole('button', { name: /^Traducir/ }).click();
      await pagina.waitForTimeout(500);
      assert.equal(await pagina.locator('.idioma-ia').count(), 4);
      assert.deepEqual(await escondido('.idioma-ia'), [], `${donde}, con los idiomas abiertos`);

      // El teclado, como lo cuenta Safari: encoge lo que se ve y desliza la vista. Chrome no lo abre en pruebas.
      const teclado = (visto) =>
        pagina.evaluate(async (v) => {
          const vista = window.visualViewport;
          for (const [clave, valor] of Object.entries(v ?? {})) Object.defineProperty(vista, clave, { configurable: true, get: () => valor });
          if (!v) for (const clave of ['height', 'offsetTop']) delete vista[clave];
          vista.dispatchEvent(new Event('resize'));
          await new Promise((r) => setTimeout(r, 150));
          const p = document.querySelector('.panel-ia').getBoundingClientRect();
          const c = document.querySelector('#pregunta-ia').getBoundingClientRect();
          return { panel: [Math.round(p.top), Math.round(p.bottom)], caja: [Math.round(c.top), Math.round(c.bottom)] };
        }, visto);
      const antes = await teclado(null);
      const visto = ancho > alto ? { height: Math.round(alto * 0.42), offsetTop: 40 } : { height: Math.round(alto * 0.55), offsetTop: 60 };
      const con = await teclado(visto);
      const [desde, hasta] = [visto.offsetTop, visto.offsetTop + visto.height];
      assert.ok(con.panel[0] >= desde && con.panel[1] <= hasta, `${donde}, con teclado el panel va de ${con.panel} y se ve de ${desde} a ${hasta}`);
      assert.ok(con.caja[0] >= desde && con.caja[1] <= hasta, `${donde}, con teclado no se ve la caja: ${con.caja}`);
      assert.deepEqual(await teclado(null), antes, `${donde}, al cerrar el teclado vuelve a su sitio`);

      await pagina.locator('button[aria-label="Cerrar el redactor de guardia"]').click();
      await panel.waitFor({ state: 'detached' });
      assert.deepEqual(errores, []);
    } finally {
      await contexto.close();
    }
  }));
});

prueba('los campos del formulario de contacto van a 16 px: con menos, Safari amplía la página al tocarlos', async () => {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 659 }, isMobile: true, hasTouch: true });
  const pagina = await contexto.newPage();
  try {
    await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
    await pagina.goto(`${base}/contacto`);
    const campos = await pagina.locator('main form').locator('input, select, textarea').evaluateAll((cs) =>
      cs.filter((c) => c.getBoundingClientRect().width > 20 && !['checkbox', 'radio', 'hidden'].includes(c.type))
        .map((c) => [c.name || c.id || c.tagName, Number.parseFloat(getComputedStyle(c).fontSize), c.scrollWidth > c.clientWidth + 1])
    );
    assert.ok(campos.length >= 5, `solo se ven ${campos.length} campos`);
    assert.deepEqual(campos.filter(([, letra, cortado]) => letra < 16 || cortado), []);
  } finally {
    await contexto.close();
  }
});

/*
  Cuando Cloudflare duda, enseña una casilla y se queda esperando. El panel seguía diciendo
  «Redactando…» y el botón de contacto «Enviando…»: nadie sabía que le tocaba marcarla
  (26-dic; pudo ser lo que le pasó el 23 a un iPhone, que lo intentó dos veces). Cloudflare es de
  mentira: una casilla de su mismo alto que avisa igual que la suya.
*/
const CLOUDFLARE_DUDA = `window.turnstile = {
  render(hueco, opciones) { this.hueco = hueco; this.opciones = opciones; return 'w'; },
  execute() {
    this.opciones['before-interactive-callback']?.();
    const casilla = document.createElement('button');
    casilla.type = 'button';
    casilla.dataset.casilla = '';
    casilla.style.cssText = 'display:block;width:100%;height:65px';
    casilla.onclick = () => { this.opciones['after-interactive-callback']?.(); this.opciones.callback('ficha-marcada'); };
    this.hueco.replaceChildren(casilla);
  },
  reset() { this.hueco.replaceChildren(); },
  remove() { this.hueco.replaceChildren(); },
};`;
const AVISO_CASILLA = 'Marca la casilla para continuar';

/** Una página en la que Cloudflare duda y la ruta que se diga contesta sin llegar al servidor. */
async function conCasilla({ ancho, alto, movil }, ruta, contestacion) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
  const pagina = await contexto.newPage();
  const enviado = [];
  await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await pagina.route('**/api/stats/**', (r) => r.abort());
  await pagina.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: CLOUDFLARE_DUDA }));
  await pagina.route(`**${ruta}`, (r) => {
    enviado.push(r.request().postDataJSON());
    return r.fulfill({ json: contestacion });
  });
  return { contexto, pagina, enviado };
}

/** La casilla se ve entera y nada la tapa. */
const casillaALaVista = (pagina) =>
  pagina.locator('[data-casilla]').evaluate((e) => {
    const c = e.getBoundingClientRect();
    const libre = [c.top + 3, c.bottom - 3].every((y) => document.elementFromPoint(c.left + c.width / 2, y) === e);
    return { libre, arriba: Math.round(c.top), abajo: Math.round(c.bottom), pantalla: innerHeight };
  });

prueba('si Cloudflare pide marcar su casilla, el redactor lo dice en vez de seguir «Redactando…», y la casilla se ve entera', async () => {
  // Un portátil de 13″, iPhone SE, iPhone 15 y un iPhone tumbado.
  const pantallas = [[1280, 610, false], [375, 553, true], [390, 659, true], [667, 331, true]];
  await Promise.all(pantallas.map(async ([ancho, alto, movil]) => {
    const { contexto, pagina, enviado } = await conCasilla({ ancho, alto, movil }, '/api/asistente', { texto: 'Contada en llano.', idioma: 'es' });
    const donde = `a ${ancho}×${alto}`;
    try {
      await pagina.goto(`${base}/noticia/${NOTICIA.slug}`);
      const panel = pagina.locator('section[role="dialog"]');
      for (let i = 0; i < 30 && !(await panel.count()); i++) {
        await pagina.locator('button.dial-ia').click({ timeout: 2000 }).catch(() => {});
        await pagina.waitForTimeout(300);
      }
      await panel.waitFor();
      await pagina.getByRole('button', { name: /^En fácil/ }).click();
      await pagina.locator('[data-casilla]').waitFor();
      // Más de lo que tardan en pasar los avisos de trabajo: no puede volver a «Redactando…».
      await pagina.waitForTimeout(2200);
      assert.equal((await panel.getByRole('status').innerText()).trim(), AVISO_CASILLA, donde);
      assert.equal(await panel.locator('.progreso-ia').count(), 0, `${donde}, la barra sigue avanzando`);
      const vista = await casillaALaVista(pagina);
      assert.ok(vista.libre, `${donde}, la casilla no se ve entera: ${JSON.stringify(vista)}`);
      assert.deepEqual(enviado, [], `${donde}, se pregunta sin haberla marcado`);

      await pagina.locator('[data-casilla]').click();
      await panel.getByText('Contada en llano.').waitFor();
      assert.equal(await panel.getByText(AVISO_CASILLA).count(), 0, `${donde}, el aviso se queda puesto`);
      assert.deepEqual(enviado.map((e) => e['cf-turnstile-response']), ['ficha-marcada'], donde);
    } finally {
      await contexto.close();
    }
  }));
});

prueba('con el teclado del móvil abierto, si Cloudflare pide marcar su casilla el teclado se recoge: si no, la tapa', async () => {
  // iPhone SE de pie y un iPhone tumbado, con lo que deja ver su teclado.
  const casos = [[375, 553, { height: 304, offsetTop: 0 }], [667, 331, { height: 139, offsetTop: 0 }]];
  await Promise.all(casos.map(async ([ancho, alto, visto]) => {
    const { contexto, pagina } = await conCasilla({ ancho, alto, movil: true }, '/api/asistente', { texto: 'Lo que se sabe.', idioma: 'es' });
    const donde = `a ${ancho}×${alto}`;
    try {
      await pagina.goto(`${base}/noticia/${NOTICIA.slug}`);
      const panel = pagina.locator('section[role="dialog"]');
      for (let i = 0; i < 30 && !(await panel.count()); i++) {
        await pagina.locator('button.dial-ia').click({ timeout: 2000 }).catch(() => {});
        await pagina.waitForTimeout(300);
      }
      const caja = pagina.locator('#pregunta-ia');
      await caja.fill('¿Qué ha pasado?');
      // El teclado de Safari: está mientras la caja tiene el foco, y encoge lo que se ve.
      await pagina.evaluate((v) => {
        const vista = window.visualViewport;
        for (const [clave, valor] of Object.entries(v)) Object.defineProperty(vista, clave, { configurable: true, get: () => valor });
        document.querySelector('#pregunta-ia').addEventListener('blur', () => {
          for (const clave of Object.keys(v)) delete vista[clave];
          vista.dispatchEvent(new Event('resize'));
        });
        vista.dispatchEvent(new Event('resize'));
      }, visto);
      await pagina.locator('.panel-ia[data-teclado]').waitFor();
      await caja.press('Enter');
      await pagina.locator('[data-casilla]').waitFor();
      await pagina.waitForTimeout(400);
      assert.equal(await pagina.locator('.panel-ia[data-teclado]').count(), 0, `${donde}, el teclado sigue abierto`);
      assert.ok((await casillaALaVista(pagina)).libre, `${donde}, la casilla no se ve entera`);
      assert.ok(await panel.getByText(AVISO_CASILLA).isVisible(), `${donde}, no se lee el aviso`);
    } finally {
      await contexto.close();
    }
  }));
});

prueba('si Cloudflare pide marcar su casilla, el formulario de contacto lo dice en vez de seguir «Enviando…»', async () => {
  const { contexto, pagina, enviado } = await conCasilla({ ancho: 390, alto: 659, movil: true }, '/api/contacto', { ok: true, id: 1 });
  try {
    pagina.setDefaultTimeout(10_000);
    // Aquí no hay gestor y el formulario abriría el correo; en la web de verdad, con gestor, envía.
    await pagina.route(`${base}/contacto`, async (r) => {
      const respuesta = await r.fetch();
      const html = (await respuesta.text()).replace(/&quot;correo&quot;:\[0,&quot;[^&]*&quot;\]/, '&quot;correo&quot;:[0]');
      await r.fulfill({ response: respuesta, body: html });
    });
    await pagina.goto(`${base}/contacto`);
    // Hasta que React toma el formulario, enviarlo recargaría la página.
    await pagina.locator('astro-island:not([ssr]) form').waitFor();
    const formulario = pagina.locator('main form');
    // El HTML sale con «Abrir correo» y sin el correo React lo rehace: lo escrito antes se perdía (solo aquí, no en la web).
    await formulario.getByRole('button', { name: 'Enviar', exact: true }).waitFor();
    await formulario.locator('[name="nombre"]').fill('Prueba');
    await formulario.locator('[name="email"]').fill('nadie@example.org');
    await formulario.locator('[name="mensaje"]').fill('Un mensaje de prueba que no sale de aquí.');
    const enviar = formulario.locator('button[type="submit"]');
    await enviar.click();
    await pagina.locator('[data-casilla]').waitFor();
    await pagina.waitForTimeout(300);
    assert.equal((await enviar.textContent()).trim(), AVISO_CASILLA);
    assert.ok((await casillaALaVista(pagina)).libre, 'la casilla no se ve entera');
    await pagina.locator('[data-casilla]').click();
    await pagina.getByText('Recibido').waitFor();
    assert.deepEqual(enviado.map((e) => e['cf-turnstile-response']), ['ficha-marcada']);
  } finally {
    await contexto.close();
  }
});


/*
  El menú del móvil «En antena» (propuesta C, 19-dic): el relieve del Levante con la
  torre emitiendo y el botón de la radio arriba; las secciones en botones grandes y,
  abajo, Agenda, Tiempo e Informativos con su dato del día. Se abre en un móvil de
  verdad (táctil), sin pulsar nunca la radio.
*/
const MENU_MOVIL = '[data-menu-movil]';
async function abrirMenuMovil({ ancho = 390, alto = 844, tema = 'light', movimiento = 'no-preference', ruta = '/podcast' } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true, reducedMotion: movimiento });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await pagina.route('**/api/stats/**', (r) => r.abort());
  await pagina.route('**/radio/stream**', (r) => r.abort());
  await conTema(pagina, tema);
  await conTiempo(pagina);
  await pagina.goto(`${base}${ruta}`);
  const menu = pagina.locator(MENU_MOVIL);
  // La cabecera se hidrata al cargar (client:load); se insiste hasta que abra.
  for (let i = 0; i < 20 && !(await menu.count()); i++) {
    await pagina.getByRole('button', { name: /abrir el menú de secciones/ }).click().catch(() => {});
    await pagina.waitForTimeout(250);
  }
  await menu.waitFor();
  return { pagina, menu, errores, cerrar: () => contexto.close() };
}
/** Que acaben las animaciones de entrada (la luz de «En antena» late siempre: esa no cuenta). */
const menuQuieto = (pagina) =>
  pagina.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity)
  );

prueba('el menú del móvil es «En antena»: relieve con la torre, las secciones del menú (con la Agenda cerrando la fila) y abajo tiempo e informativos; cabe sin deslizar', async () => {
  const { pagina, menu, errores, cerrar } = await abrirMenuMovil();
  try {
    assert.equal(await menu.getAttribute('role'), 'dialog');
    assert.equal(await menu.getAttribute('aria-modal'), 'true');
    await pagina.waitForFunction((s) => document.querySelector(`${s} img[data-maqueta]`)?.naturalWidth > 0, MENU_MOVIL);
    await pagina.waitForFunction((s) => document.querySelector(`${s} canvas[data-ondas]`)?.dataset.animando === 'si', MENU_MOVIL);

    // Las mismas secciones que la barra de escritorio, en el mismo orden; y abajo lo que no es sección.
    const enBarra = await pagina.$$eval('header nav a[href^="/seccion/"]', (as) => as.filter((a) => !a.closest('[data-menu-movil]')).map((a) => a.getAttribute('href')));
    const enMenu = await menu.locator('[data-secciones] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    assert.ok(enBarra.length >= 4, 'hay secciones en el menú de respaldo');
    // Siete secciones desde que salió Actividades (22-dic): la Agenda sube a cerrar la fila de dos.
    assert.equal(enBarra.length % 2, 1, 'el menú de respaldo tiene secciones impares, como el del gestor');
    assert.deepEqual(enMenu, [...enBarra, '/agenda']);
    const servicios = menu.locator('[data-servicios] a');
    assert.deepEqual(await servicios.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['/tiempo', '/podcast']);

    // El dato del día: el tiempo de la cabecera y el último informativo, del gestor (el del 21 de noviembre).
    await pagina.waitForFunction((s) => /Del 21 nov/.test(document.querySelector(`${s} [data-servicios] a[href="/podcast"]`)?.textContent ?? ''), MENU_MOVIL);
    assert.match(await servicios.nth(0).textContent(), /Vera 21°/);
    // Se abrió desde /podcast: la casilla de Informativos es «donde estás».
    assert.equal(await servicios.nth(1).getAttribute('aria-current'), 'page');

    // Sin huecos: las secciones llenan sus filas de dos y las dos casillas van en las mismas columnas.
    // Entran escalonadas: hasta que paran, dos casillas de la misma fila están a distinta altura.
    await menuQuieto(pagina);
    const columnas = await menu.evaluate((d) => {
      const caja = (e) => e.getBoundingClientRect();
      const secciones = [...d.querySelectorAll('[data-secciones] a')].map(caja);
      const casillas = [...d.querySelectorAll('[data-servicios] a')].map(caja);
      const ultimaFila = secciones.filter((c) => Math.abs(c.top - secciones.at(-1).top) < 1);
      return {
        ultimaFila: ultimaFila.length,
        casillas: casillas.map((c) => [Math.round(c.left), Math.round(c.width)]),
        columnas: secciones.slice(0, 2).map((c) => [Math.round(c.left), Math.round(c.width)]),
        mismaFila: casillas.every((c) => Math.abs(c.top - casillas[0].top) < 1),
      };
    });
    assert.equal(columnas.ultimaFila, 2, 'la última fila de secciones está completa');
    assert.ok(columnas.mismaFila, 'las dos casillas van en una fila');
    assert.deepEqual(columnas.casillas, columnas.columnas, 'cada casilla ocupa una columna de las secciones');

    assert.equal(await menu.locator('[data-radio-menu]').getAttribute('aria-label'), 'Encender Radio Actualidad');
    assert.equal((await menu.locator('[data-radio-menu] [data-marca-radio]').innerText()).replace(/\s+/g, ' ').trim(), 'RADIO Actualidad');
    assert.doesNotMatch(await menu.locator('[data-radio-menu]').innerText(), /105|\bFM\b/, 'sin frecuencia');
    assert.equal(await menu.locator('[data-logo]').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');

    // Todo cabe en la pantalla de un móvil corriente, sin deslizar y sin salirse por los lados.
    await menuQuieto(pagina);
    const m = await menu.evaluate((d) => {
      const nav = d.querySelector('nav');
      const fuera = [...d.querySelectorAll('*:not(svg *)')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length;
      const ultimo = d.querySelector('[data-servicios] a:last-child').getBoundingClientRect();
      return { sobra: nav.scrollHeight - nav.clientHeight, fuera, ultimoAbajo: ultimo.bottom, alto: innerHeight };
    });
    assert.ok(m.sobra <= 1, `sobran ${m.sobra} px`);
    assert.equal(m.fuera, 0);
    assert.ok(m.ultimoAbajo <= m.alto, 'la última casilla se ve');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('el menú del móvil en pantallas pequeñas y en oscuro: la cruz se ve, lo de abajo se alcanza, los nombres caben, el logotipo no se invierte y el texto se lee', async () => {
  for (const [ancho, alto, tema] of [[320, 568, 'light'], [375, 667, 'light'], [390, 844, 'dark'], [667, 375, 'light']]) {
    const { pagina, menu, errores, cerrar } = await abrirMenuMovil({ ancho, alto, tema });
    try {
      await menuQuieto(pagina);
      const cruz = menu.locator('button[aria-label="Cerrar el menú"]');
      assert.ok(await dentro(pagina, cruz), `a ${ancho}×${alto} la cruz se ve`);
      const caja = await cruz.boundingBox();
      assert.ok(caja.y >= 0 && caja.width >= 44 && caja.height >= 44, `a ${ancho}×${alto} la cruz es grande y está dentro`);
      const cortados = await menu.locator('[data-secciones] a span, [data-servicios] b').evaluateAll((ss) => ss.filter((s) => s.scrollWidth > s.clientWidth + 0.5).map((s) => s.textContent));
      assert.deepEqual(cortados, [], `a ${ancho}×${alto} ningún nombre se corta`);
      assert.equal(await menu.evaluate((d) => [...d.querySelectorAll('*:not(svg *)')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length), 0, `a ${ancho}×${alto} nada se sale por la derecha`);
      await menu.locator('nav').evaluate((n) => n.scrollTo(0, n.scrollHeight));
      await pagina.waitForTimeout(150);
      const ultimo = await menu.locator('[data-servicios] a').last().boundingBox();
      assert.ok(ultimo.y + ultimo.height <= alto + 0.5, `a ${ancho}×${alto} deslizando se llega a la última casilla`);
      assert.equal(await menu.locator('[data-logo] img').evaluate((i) => getComputedStyle(i).filter), 'none', `en ${tema} el logotipo va tal cual sobre su etiqueta blanca`);
      const peor = await peorContraste(pagina, `${MENU_MOVIL} nav, ${MENU_MOVIL} [data-radio-menu], ${MENU_MOVIL} [data-en-antena]`);
      assert.ok(peor.razon >= 4.5, `a ${ancho}×${alto} en ${tema}: «${peor.texto}» con ${peor.razon}:1`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('el menú del móvil se cierra con la cruz y con Escape, no deja el foco salir, lo devuelve al botón y desde dentro se busca', async () => {
  const { pagina, menu, errores, cerrar } = await abrirMenuMovil();
  try {
    const boton = pagina.getByRole('button', { name: /abrir el menú de secciones/ });
    await pagina.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Cerrar el menú');
    assert.equal(await boton.getAttribute('aria-expanded'), 'true');
    assert.equal(await pagina.evaluate(() => document.body.style.overflow), 'hidden', 'la página de detrás no se desliza');
    for (let i = 0; i < 25; i++) await pagina.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab');
    assert.ok(await menu.evaluate((d) => d.contains(document.activeElement)), 'el tabulador no sale del menú');

    await pagina.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    assert.match(await pagina.evaluate(() => document.activeElement?.textContent ?? ''), /: abrir el menú de secciones$/);
    assert.equal(await pagina.evaluate(() => document.body.style.overflow), '');

    await boton.click();
    await menu.locator('button[aria-label="Cerrar el menú"]').click();
    await menu.waitFor({ state: 'detached' });

    await boton.click();
    await menu.locator('button', { hasText: 'Buscar en el diario' }).click();
    await menu.waitFor({ state: 'detached' });
    await pagina.locator('[role="dialog"][aria-label="Buscar en Actualidad Almanzora"] input').waitFor();
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('el menú del móvil con «reducir movimiento»: no se anima nada, tampoco las ondas', async () => {
  const { pagina, menu, errores, cerrar } = await abrirMenuMovil({ movimiento: 'reduce' });
  try {
    await pagina.waitForFunction((s) => document.querySelector(`${s} canvas[data-ondas]`)?.dataset.animando === 'no', MENU_MOVIL);
    const animadas = await menu.evaluate((d) => document.getAnimations().filter((a) => d.contains(a.effect?.target)).length);
    assert.equal(animadas, 0);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

/*
  20-dic: Google no enseñaba ninguna sección de pueblo para «noticias de Vera» o
  «última hora Mojácar», y ni la portada, ni la cabecera, ni el pie las
  enlazaban. Ahora van en el pie de todas las páginas (desde el servidor, sin
  JavaScript) y, plegadas para que el menú siga cabiendo, en el del móvil.
*/
const PUEBLOS_ESPERADOS = ['antas', 'arboleas', 'bedar', 'carboneras', 'cuevas-del-almanzora', 'garrucha', 'huercal-overa',
  'los-gallardos', 'lubrin', 'mojacar', 'pulpi', 'turre', 'vera', 'zurgena'].map((s) => `/seccion/${s}`);

prueba('los catorce pueblos van en el pie de todas las páginas, desde el servidor (20-dic)', async () => {
  const { pagina, errores, cerrar } = await abrir({ javascript: false });
  try {
    for (const ruta of ['/', `/${NOTICIA.slug}/`, '/seccion/noticias', '/podcast']) {
      await pagina.goto(`${base}${ruta}`);
      const pie = pagina.locator('footer nav[aria-labelledby="pie-pueblos"]');
      assert.equal(await pagina.locator('#pie-pueblos').textContent(), 'Noticias por pueblo', ruta);
      assert.deepEqual(await pie.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), PUEBLOS_ESPERADOS, ruta);
      assert.deepEqual((await pie.locator('a').allTextContents()).slice(0, 3), ['Antas', 'Arboleas', 'Bédar'], ruta);
    }
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

/*
  EL TIEMPO DE CADA PUEBLO (21-dic). /tiempo escribe en el HTML la predicción de hoy de
  los catorce del mapa, cada uno con enlace a su página (/tiempo/<pueblo>). En las pruebas
  la web no tiene red: no llega a MET, y la página del pueblo responde 503 sin guardarse
  en Cloudflare, con su título y el aviso; un pueblo que no está en el mapa, 404.
*/
const TIEMPO_ESPERADO = ['antas', 'bedar', 'carboneras', 'cuevas-del-almanzora', 'garrucha', 'huercal-overa', 'los-gallardos',
  'lubrin', 'mojacar', 'pulpi', 'sorbas', 'taberno', 'turre', 'vera'].map((s) => `/tiempo/${s}`);

prueba('/tiempo enlaza sin JavaScript el tiempo de cada pueblo; sin predicción, la del pueblo da 503 sin guardarse (21-dic)', async () => {
  const { pagina, errores, cerrar } = await abrir({ javascript: false });
  try {
    await pagina.goto(`${base}/tiempo`);
    const enlaces = pagina.locator('.hoy-comarca tbody a');
    assert.deepEqual(await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), TIEMPO_ESPERADO);
    assert.equal(await enlaces.first().textContent(), 'El tiempo en Antas');

    const vera = await pagina.goto(`${base}/tiempo/vera`);
    assert.equal(vera.status(), 503);
    assert.equal(vera.headers()['cache-control'], 'no-store');
    assert.equal((await pagina.locator('h1').textContent()).trim(), 'El tiempo en Vera');
    assert.equal(await pagina.title(), 'El tiempo en Vera por horas | Actualidad Almanzora');
    assert.match(await pagina.locator('[role="status"]').textContent(), /no está disponible/);
    assert.equal(await pagina.locator('main a[href="/seccion/vera"]').count(), 1, 'enlaza las noticias de Vera');
    assert.equal(await pagina.locator('main a[href="/tiempo?municipio=04100"]').count(), 1, 'y el mapa con Vera elegida');
    assert.equal(await pagina.locator('nav[aria-labelledby="otros-titulo"] a').count(), 13, 'y los otros trece');

    await pagina.goto(`${base}/tiempo/sorbas`);
    assert.equal(await pagina.locator('main a[href^="/seccion/"]').count(), 0, 'Sorbas no tiene sección de noticias');

    assert.equal((await pagina.goto(`${base}/tiempo/madrid`)).status(), 404);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('en el menú del móvil, los pueblos van plegados al final y se abren con su botón', async () => {
  const { pagina, menu, errores, cerrar } = await abrirMenuMovil();
  try {
    await menuQuieto(pagina);
    const plegable = menu.locator('details[data-pueblos]');
    assert.equal(await plegable.evaluate((d) => d.open), false, 'empieza plegado: el menú sigue cabiendo');
    const enlaces = plegable.locator('a');
    assert.equal(await enlaces.first().isVisible(), false);
    await plegable.locator('summary', { hasText: 'Noticias por pueblo' }).click();
    assert.equal(await plegable.evaluate((d) => d.open), true);
    assert.deepEqual(await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), PUEBLOS_ESPERADOS);
    await enlaces.last().scrollIntoViewIfNeeded();
    assert.ok(await enlaces.last().isVisible(), 'deslizando se llega al último pueblo');
    // Ningún nombre se corta ni se sale por la derecha.
    const cortados = await enlaces.evaluateAll((as) => as.filter((a) => a.scrollWidth > a.clientWidth + 0.5 || a.getBoundingClientRect().right > innerWidth + 0.5).map((a) => a.textContent));
    assert.deepEqual(cortados, []);
    // Y el tabulador también pasa por el botón de los pueblos.
    await plegable.locator('summary').focus();
    assert.equal(await pagina.evaluate(() => document.activeElement?.tagName), 'SUMMARY');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

/*
  EL DESPLEGABLE DE «NOTICIAS» (22-dic). En escritorio y tableta, los catorce pueblos
  cuelgan de Noticias en un panel oscuro con el mapa de la comarca: se abre al dejar
  el ratón encima o con la flecha de al lado, el mapa ilumina el pueblo que se
  señala, Escape cierra y devuelve el foco, y pulsar fuera lo recoge.
*/
const PANEL_PUEBLOS = '[data-menu-pueblos]';
async function abrirEscritorio({ ancho = 1280, alto = 900, tema = 'light', movimiento = 'no-preference', tactil = false } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: movimiento, hasTouch: tactil });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  await pagina.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await pagina.route('**/api/stats/**', (r) => r.abort());
  await pagina.route('**/radio/stream**', (r) => r.abort());
  await conTema(pagina, tema);
  await pagina.goto(`${base}/podcast`);
  await pagina.locator('[data-noticias]').waitFor();
  return { pagina, errores, cerrar: () => contexto.close() };
}
/** Abre el panel con la flecha; la cabecera se hidrata al cargar y se insiste hasta que abra. */
async function abrirConFlecha(pagina, { tocar = false } = {}) {
  const flecha = pagina.getByRole('button', { name: 'Noticias por pueblo' });
  for (let i = 0; i < 20 && !(await pagina.locator(PANEL_PUEBLOS).count()); i++) {
    await (tocar ? flecha.tap() : flecha.click()).catch(() => {});
    await pagina.waitForTimeout(250);
  }
  await pagina.locator(PANEL_PUEBLOS).waitFor();
  return flecha;
}
const centroDe = async (loc) => {
  const c = await loc.boundingBox();
  return [c.x + c.width / 2, c.y + c.height / 2];
};

prueba('en escritorio, «Noticias» despliega sus pueblos al dejar el ratón encima; el mapa ilumina el señalado y se recoge al irse (22-dic)', async () => {
  const { pagina, errores, cerrar } = await abrirEscritorio();
  try {
    const panel = pagina.locator(PANEL_PUEBLOS);
    const [nx, ny] = await centroDe(pagina.locator('[data-noticias] a').first());
    for (let i = 0; i < 20 && !(await panel.count()); i++) {
      await pagina.mouse.move(nx + (i % 2), ny);
      await pagina.waitForTimeout(300);
    }
    await panel.waitFor();
    assert.equal(await pagina.getByRole('button', { name: 'Noticias por pueblo' }).getAttribute('aria-expanded'), 'true');
    const enlaces = panel.locator('ul a');
    assert.deepEqual(await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), PUEBLOS_ESPERADOS);
    assert.equal(await panel.locator('a', { hasText: 'Toda la actualidad' }).getAttribute('href'), '/seccion/noticias');

    // Cuelga de la barra, cabe en la pantalla y en tres columnas.
    const m = await panel.evaluate((p) => {
      const caja = p.getBoundingClientRect();
      const barra = p.closest('nav').getBoundingClientRect();
      const columnas = new Set([...p.querySelectorAll('ul a')].map((a) => Math.round(a.getBoundingClientRect().left))).size;
      const cortados = [...p.querySelectorAll('ul a span')].filter((s) => s.scrollWidth > s.clientWidth + 0.5).length;
      return { arriba: caja.top - barra.bottom, abajo: caja.bottom, izquierda: caja.left, derecha: caja.right, columnas, cortados };
    });
    assert.ok(Math.abs(m.arriba) <= 1.5, `pegado a la barra (${m.arriba})`);
    assert.ok(m.abajo <= 900, `cabe de alto (${m.abajo})`);
    assert.ok(m.izquierda >= 0 && m.derecha <= 1280, 'cabe de ancho');
    assert.equal(m.columnas, 3);
    assert.equal(m.cortados, 0);

    // El mapa llega aparte y trae los catorce.
    const formas = panel.locator('.mapa-pueblos [data-pueblo]');
    await pagina.waitForFunction((s) => document.querySelectorAll(`${s} .mapa-pueblos [data-pueblo]`).length === 14, PANEL_PUEBLOS);

    // Señalar en la lista ilumina en el mapa; señalar en el mapa marca en la lista.
    await panel.locator('ul a[data-pueblo="vera"]').hover();
    await pagina.waitForFunction((s) => document.querySelector(`${s} [data-pueblo="vera"].resaltado`), PANEL_PUEBLOS);
    assert.equal(await panel.locator('[data-rotulo]').textContent(), 'Vera');
    const [gx, gy] = await centroDe(formas.and(pagina.locator('[data-pueblo="cuevas-del-almanzora"]')));
    await pagina.mouse.move(gx, gy);
    await pagina.waitForFunction((s) => document.querySelector(`${s} ul a[data-pueblo="cuevas-del-almanzora"]`)?.dataset.resaltado === 'si', PANEL_PUEBLOS);
    assert.equal(await panel.locator('[data-rotulo]').textContent(), 'Cuevas del Almanzora');
    assert.ok(await dentro(pagina, panel.locator('[data-rotulo]')), 'el rótulo no se sale');

    const peor = await peorContraste(pagina, PANEL_PUEBLOS);
    assert.ok(peor.razon >= 4.5, `«${peor.texto}» con ${peor.razon}:1`);

    // Al irse el ratón, se recoge.
    await pagina.mouse.move(640, 890);
    await panel.waitFor({ state: 'detached' });
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('el desplegable de «Noticias» con el teclado: la flecha lo abre, el tabulador entra, Escape cierra y devuelve el foco; pulsar fuera lo recoge (22-dic)', async () => {
  const { pagina, errores, cerrar } = await abrirEscritorio();
  try {
    const flecha = await abrirConFlecha(pagina);
    await flecha.click();
    await pagina.locator(PANEL_PUEBLOS).waitFor({ state: 'detached' });

    await pagina.locator('[data-noticias] a').first().focus();
    await pagina.keyboard.press('Tab');
    assert.equal(await pagina.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Noticias por pueblo');
    await pagina.keyboard.press('Enter');
    await pagina.locator(PANEL_PUEBLOS).waitFor();
    assert.equal(await flecha.getAttribute('aria-controls'), 'menu-pueblos');
    await pagina.keyboard.press('Tab');
    assert.equal(await pagina.evaluate(() => document.activeElement?.textContent), 'Toda la actualidad');
    await pagina.keyboard.press('Tab');
    assert.equal(await pagina.evaluate(() => document.activeElement?.getAttribute('href')), '/seccion/antas');
    // El foco en un pueblo también lo ilumina en el mapa.
    await pagina.waitForFunction((s) => document.querySelector(`${s} [data-pueblo="antas"].resaltado`), PANEL_PUEBLOS);

    await pagina.keyboard.press('Escape');
    await pagina.locator(PANEL_PUEBLOS).waitFor({ state: 'detached' });
    assert.equal(await pagina.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Noticias por pueblo');
    assert.equal(await flecha.getAttribute('aria-expanded'), 'false');

    // Abierto con la flecha no se cierra al apartar el ratón; sí al pulsar fuera.
    await pagina.keyboard.press('Enter');
    await pagina.locator(PANEL_PUEBLOS).waitFor();
    await pagina.mouse.move(640, 890);
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.locator(PANEL_PUEBLOS).count(), 1);
    await pagina.mouse.click(640, 890);
    await pagina.locator(PANEL_PUEBLOS).waitFor({ state: 'detached' });

    // Y al salir de él con el tabulador.
    await flecha.focus();
    await pagina.keyboard.press('Enter');
    await pagina.locator(PANEL_PUEBLOS).waitFor();
    await pagina.locator(`${PANEL_PUEBLOS} ul a`).last().focus();
    await pagina.keyboard.press('Tab');
    await pagina.locator(PANEL_PUEBLOS).waitFor({ state: 'detached' });

    // Pulsar un pueblo en el mapa lleva a su sección.
    await abrirConFlecha(pagina);
    await pagina.waitForFunction((s) => document.querySelectorAll(`${s} .mapa-pueblos [data-pueblo]`).length === 14, PANEL_PUEBLOS);
    const [vx, vy] = await centroDe(pagina.locator(`${PANEL_PUEBLOS} .mapa-pueblos [data-pueblo="vera"]`));
    await pagina.mouse.click(vx, vy);
    await pagina.waitForURL('**/seccion/vera');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('el desplegable de «Noticias» en tableta (táctil), en oscuro y con «reducir movimiento»: dos columnas, cabe, se lee y no se anima (22-dic)', async () => {
  for (const [ancho, alto, tema, movimiento, tactil] of [[820, 1180, 'light', 'no-preference', true], [1440, 900, 'dark', 'reduce', false]]) {
    const { pagina, errores, cerrar } = await abrirEscritorio({ ancho, alto, tema, movimiento, tactil });
    try {
      await abrirConFlecha(pagina, { tocar: tactil });
      const panel = pagina.locator(PANEL_PUEBLOS);
      await pagina.waitForFunction((s) => document.querySelectorAll(`${s} .mapa-pueblos [data-pueblo]`).length === 14, PANEL_PUEBLOS);
      const m = await panel.evaluate((p) => ({
        columnas: new Set([...p.querySelectorAll('ul a')].map((a) => Math.round(a.getBoundingClientRect().left))).size,
        fuera: [...p.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length,
        cortados: [...p.querySelectorAll('ul a span')].filter((s) => s.scrollWidth > s.clientWidth + 0.5).length,
        abajo: p.getBoundingClientRect().bottom,
      }));
      assert.equal(m.columnas, ancho < 1024 ? 2 : 3, `a ${ancho} px`);
      assert.equal(m.fuera, 0, `a ${ancho} px nada se sale`);
      assert.equal(m.cortados, 0, `a ${ancho} px ningún nombre se corta`);
      assert.ok(m.abajo <= alto, `a ${ancho} px cabe de alto (${m.abajo})`);
      const peor = await peorContraste(pagina, PANEL_PUEBLOS);
      assert.ok(peor.razon >= 4.5, `a ${ancho} px en ${tema}: «${peor.texto}» con ${peor.razon}:1`);
      if (movimiento === 'reduce') {
        const animadas = await panel.evaluate((p) => document.getAnimations().filter((a) => p.contains(a.effect?.target)).length);
        assert.equal(animadas, 0, 'con «reducir movimiento» no se anima');
      }
      if (tactil) {
        await panel.locator('ul a', { hasText: 'Antas' }).tap();
        await pagina.waitForURL('**/seccion/antas');
      }
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('la banda de anuncios reserva su alto desde el primer pintado: en una página corta el pie no salta al llegar los anuncios', async () => {
  for (const ancho of [1300, 1600]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      // La lista llega tarde a propósito: lo que se mide es lo que se pinta antes.
      await pagina.route('**/api/ads.json', async (r) => {
        await new Promise((listo) => setTimeout(listo, 1500));
        await r.continue();
      });
      await pagina.goto(`${base}/podcast`, { waitUntil: 'domcontentloaded' });
      const alto = () => pagina.$eval('[data-ad-rail="left"]', (b) => Math.round(b.getBoundingClientRect().height));
      const antes = await alto();
      await pagina.waitForSelector('[data-ad-rail="left"] [data-ad-slot="izq-1"]');
      await pagina.waitForTimeout(300);
      const despues = await alto();
      assert.ok(despues > 300, `a ${ancho} px la banda lleva su anuncio (${despues} px)`);
      assert.ok(Math.abs(despues - antes) <= 2, `a ${ancho} px la banda medía ${antes} px antes de los anuncios y ${despues} después`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('los anuncios intercalados del móvil reservan su alto desde el primer pintado: el pie no salta al llegar', async () => {
  for (const ancho of [390, 768]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.route('**/api/ads.json', async (r) => {
        await new Promise((listo) => setTimeout(listo, 1500));
        await r.continue();
      });
      await pagina.goto(`${base}/podcast`, { waitUntil: 'domcontentloaded' });
      const alto = () => pagina.$eval('[data-anuncios-intercalados]', (c) => Math.round(c.getBoundingClientRect().height));
      const antes = await alto();
      await pagina.waitForSelector('[data-anuncios-intercalados] [data-ad-slot="izq-1"]');
      await pagina.waitForTimeout(300);
      const despues = await alto();
      assert.ok(despues > 300, `a ${ancho} px el intercalado lleva su anuncio (${despues} px)`);
      assert.ok(Math.abs(despues - antes) <= 2, `a ${ancho} px el intercalado medía ${antes} px antes de los anuncios y ${despues} después`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/*
  El gris secundario (fechas, «N citas», rótulos) se lee: 4,5:1 contra su fondo
  como pide WCAG AA para letra pequeña, en claro y en noche. El zinc-500 de
  Tailwind se quedaba en 4,1-4,2 sobre el papel hueso y en noche.
*/
prueba('el gris de fechas y rótulos llega a 4,5:1 contra su fondo, en claro y en modo noche', async () => {
  for (const tema of ['light', 'dark']) {
    const { pagina, errores, cerrar } = await abrir({ ancho: 1300 });
    try {
      await conTema(pagina, tema);
      let medidos = 0;
      for (const ruta of ['/', '/podcast', '/agenda']) {
        await pagina.goto(`${base}${ruta}`);
        const medidas = await pagina.evaluate(() => {
          const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgb = (col) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = col; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
          const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const fondo = (el) => { for (let e = el; e; e = e.parentElement) { const d = rgb(getComputedStyle(e).backgroundColor); if (d[3] > 200) return d; } return [250, 248, 245, 255]; };
          return [...document.querySelectorAll('.text-zinc-500')]
            .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && el.getClientRects().length && !el.closest('[aria-hidden="true"]'))
            .filter((el) => ![...el.classList].some((k) => k.startsWith('dark:text-')))
            .map((el) => {
              const a = lum(rgb(getComputedStyle(el).color)), b = lum(fondo(el));
              return { texto: el.textContent.trim().slice(0, 30), contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
            });
        });
        medidos += medidas.length;
        const flojos = medidas.filter((m) => m.contraste < 4.5).map((m) => `«${m.texto}» ${m.contraste.toFixed(2)}:1`);
        assert.deepEqual(flojos, [], `${tema} ${ruta}`);
      }
      assert.ok(medidos > 0, `${tema}: hay textos en gris secundario que medir`);

      /* Con los datos de prueba salen pocos, así que se mide también sobre los
         fondos en los que cae de verdad (medidos en producción el 19-dic). */
      const FONDOS = tema === 'light' ? ['#faf8f5', 'rgb(241,239,234)', 'rgb(244,236,221)', '#ffffff'] : ['#09090b', 'rgb(22,22,26)', 'rgb(27,24,19)'];
      const sobreFondos = await pagina.evaluate((fondos) => {
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const rgb = (col) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = col; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
        const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        return fondos.map((fondo) => {
          const caja = document.createElement('div');
          caja.style.background = fondo;
          caja.innerHTML = '<span class="text-zinc-500">12 dic 2026</span>';
          document.body.append(caja);
          const a = lum(rgb(getComputedStyle(caja.firstChild).color)), b = lum(rgb(fondo));
          caja.remove();
          return `${fondo} ${((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)}`;
        });
      }, FONDOS);
      assert.deepEqual(sobreFondos.filter((m) => Number(m.split(' ').at(-1)) < 4.5), [], `${tema}: ${sobreFondos.join(' · ')}`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('el titular de un programa lleva espacio entre el nombre y la fecha (lo leen buscadores y lectores)', async () => {
  const { pagina, errores, cerrar } = await abrir();
  try {
    await pagina.goto(`${base}/podcast/informativo-02-09-2025`);
    assert.equal(await pagina.$eval('.pecera h1', (h) => h.textContent.trim()), 'Informativo 02/09/2025');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('en el estudio, el nombre del programa y su fecha no se parten a media palabra, también con el estudio estrecho de las bandas de publicidad', async () => {
  // 22-dic: a 1440 con publicidad a los lados la pecera quedaba en 140 px y salía «Info / rma / tivo».
  // Las bandas se simulan estrechando la columna: lo que cuenta es el ancho del estudio, no el de la pantalla.
  for (const [ancho, columna] of [[1100, null], [1180, null], [1280, null], [1440, 862], [1440, null], [1920, 862]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.goto(`${base}/podcast/informativo-02-09-2025`);
      if (columna) await pagina.$eval('.estudio', (e, w) => e.parentElement.style.setProperty('width', `${w}px`), columna);
      await pagina.waitForTimeout(100);
      const lineas = await pagina.$$eval('.pecera h1 > span', (spans) =>
        spans.map((s) => {
          const r = document.createRange();
          r.selectNodeContents(s);
          return `${s.textContent}: ${new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size}`;
        })
      );
      assert.deepEqual(lineas, ['Informativo: 1', '02/09/2025: 1'], `a ${ancho} px${columna ? ` con el estudio en ${columna}` : ''}`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

/* ------------------------------------------------------------------ */
/* Las cámaras de Vera en /tiempo                                       */
/* ------------------------------------------------------------------ */

const CAMARAS = '#camaras-vera';
const MOJACAR = '#camaras-mojacar';
const PULPI = '#camaras-pulpi';
/** Las cajas de las tarjetas, en el orden en que salen. */
const cajasDeTarjetas = (pagina) =>
  pagina.$$eval(`${CAMARAS} .tarjeta-v`, (ts) => ts.map((t) => {
    const c = t.getBoundingClientRect();
    return { x: c.x, y: c.y, ancho: c.width, alto: c.height };
  }));
const imagenesCargadas = (pagina, cuantas) =>
  pagina.waitForFunction(
    ([sel, n]) => [...document.querySelectorAll(sel)].filter((i) => i.complete && i.naturalWidth > 0).length >= n,
    [`${CAMARAS} .tarjeta-v img`, cuantas],
    { timeout: 20_000 }
  );

prueba('en el tiempo de Vera salen las ocho cámaras del Ayuntamiento sobre su carta, con imagen, y se ven en grande', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  const pedidas = [];
  pagina.on('request', (q) => pedidas.push(q.url()));
  try {
    await pagina.goto(`${base}/tiempo?municipio=04100`);
    const bloque = pagina.locator(CAMARAS);
    await bloque.scrollIntoViewIfNeeded();
    assert.match(await bloque.locator('h2').innerText(), /Vera/);
    assert.equal(await bloque.locator('.tarjeta-v').count(), 8);
    // La carta: el dibujo llega aparte, pero llega.
    await pagina.waitForFunction((sel) => document.querySelectorAll(`${sel} .lienzo-v svg path`).length > 20, CAMARAS);
    await imagenesCargadas(pagina, 8);
    assert.ok(pedidosCamaras.length >= 8, 'cada cámara se pide a su servidor');

    // En la pantalla ancha, cada tarjeta encima de la carta, entera y sin pisar a otra.
    const carta = await bloque.locator('.lienzo-v').boundingBox();
    const cajas = await cajasDeTarjetas(pagina);
    for (const [i, c] of cajas.entries()) {
      assert.ok(c.x >= carta.x - 1 && c.y >= carta.y - 1 && c.x + c.ancho <= carta.x + carta.width + 1 && c.y + c.alto <= carta.y + carta.height + 1, `la tarjeta ${i + 1} está dentro de la carta`);
      assert.ok(c.ancho > 180, `la tarjeta ${i + 1} se ve (${Math.round(c.ancho)} px)`);
      for (const otra of cajas.slice(i + 1)) {
        assert.ok(c.x + c.ancho <= otra.x || otra.x + otra.ancho <= c.x || c.y + c.alto <= otra.y || otra.y + otra.alto <= c.y, 'no se pisan');
      }
    }
    // La hora de la imagen, nunca «hace X».
    const pie = await bloque.locator('.tarjeta-v').first().innerText();
    assert.match(pie, /\d{2}:\d{2}/);
    assert.doesNotMatch(pie, /hace/i);

    // Pulsar una tarjeta la abre en grande; Esc la cierra.
    await bloque.locator('.tarjeta-v').nth(2).click();
    const visor = pagina.locator('dialog.visor-v[open]');
    await visor.waitFor();
    assert.match(await visor.locator('h3').innerText(), /Cala Marqués/);
    await pagina.waitForFunction(() => {
      const i = document.querySelector('dialog.visor-v[open] img');
      return i && i.complete && i.naturalWidth >= 640;
    });
    await pagina.keyboard.press('ArrowRight');
    await pagina.waitForFunction(() => /El Playazo/.test(document.querySelector('dialog.visor-v[open] h3')?.textContent ?? ''));
    await pagina.keyboard.press('Escape');
    await visor.waitFor({ state: 'detached' }).catch(() => {});
    assert.equal(await pagina.locator('dialog.visor-v[open]').count(), 0);

    // Las imágenes vienen de nuestra web: el servidor de cámaras no sale en la página.
    assert.deepEqual(pedidas.filter((u) => u.includes('nph-zms')), []);
    assert.doesNotMatch(await pagina.content(), /zoneminder|nph-zms|pass=/);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('en grande la cámara va casi en directo: una imagen nueva cada segundo, sin anunciarla cada vez', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  const pedidas = [];
  pagina.on('request', (q) => pedidas.push(q.url()));
  try {
    await pagina.goto(`${base}/tiempo?municipio=04100`);
    const bloque = pagina.locator(CAMARAS);
    await bloque.scrollIntoViewIfNeeded();
    await imagenesCargadas(pagina, 8);
    await bloque.locator('.tarjeta-v').nth(2).click();
    await pagina.waitForFunction(() => {
      const i = document.querySelector('dialog.visor-v[open] img');
      return i && i.complete && i.naturalWidth >= 640;
    });
    const hora = pagina.locator('dialog.visor-v .hora-visor-v');
    assert.match(await hora.innerText(), /cada segundo/);
    // Cambia cada segundo: el lector de pantalla no lo dice cada vez.
    assert.notEqual(await hora.getAttribute('aria-live'), 'polite');
    assert.notEqual(await hora.getAttribute('aria-live'), 'assertive');

    const deCala = () => pedidosCamaras.filter((m) => m === '7').length;
    const antes = deCala();
    const enVivoAntes = pedidas.filter((u) => u.includes('/cala-marques?') && u.includes('vivo=1')).length;
    await pagina.waitForTimeout(3_500);
    assert.ok(deCala() - antes >= 2, `al Ayuntamiento se le pide una imagen nueva cada segundo (${deCala() - antes} en 3,5 s)`);
    assert.ok(pedidas.filter((u) => u.includes('/cala-marques?') && u.includes('vivo=1')).length - enVivoAntes >= 2, 'la vista grande la pide en vivo');
    // Las tarjetas siguen a su paso: nunca piden en vivo.
    assert.deepEqual(pedidas.filter((u) => u.includes('ancho=480') && u.includes('vivo=')), []);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

/*
  Los nombres de las cámaras que no caben en una línea, y las tarjetas en las
  que el número, la hora y el nombre se pisan.
*/
const tarjetasApretadas = (pagina) =>
  pagina.evaluate((sel) => {
    const cortan = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const mal = [];
    for (const t of document.querySelectorAll(`${sel} .tarjeta-v`)) {
      const nombre = t.querySelector('.nombre-v');
      const alto = parseFloat(getComputedStyle(nombre).lineHeight);
      const [n, hora, caja] = [t.querySelector('.n-v'), t.querySelector('.hora-v'), nombre].map((e) => e.getBoundingClientRect());
      if (nombre.getBoundingClientRect().height > alto * 1.5) mal.push(`${nombre.textContent} en dos líneas`);
      if (cortan(n, hora) || cortan(hora, caja) || cortan(n, caja)) mal.push(`${nombre.textContent}: número, hora y nombre se pisan`);
    }
    return mal;
  }, CAMARAS);

prueba('los nombres de las cámaras caben en una línea, también con la carta estrecha entre las bandas', async () => {
  for (const [ancho, estrecha] of [[390, false], [1440, true]]) {
    const { pagina, errores, cerrar } = await abrir({ ancho });
    try {
      await pagina.goto(`${base}/tiempo?municipio=04100`);
      // Con las dos bandas de publicidad, a 1.440 px la carta mide unos 860.
      // (Por el DOM y no con una hoja: la CSP de la web no deja meter estilos.)
      if (estrecha) await pagina.locator(CAMARAS).evaluate((el) => (el.style.maxWidth = '860px'));
      await pagina.locator(CAMARAS).scrollIntoViewIfNeeded();
      await pagina.waitForFunction((sel) => [...document.querySelectorAll(`${sel} .hora-v`)].every((h) => /\d\d:\d\d/.test(h.textContent)), CAMARAS);
      assert.deepEqual(await tarjetasApretadas(pagina), [], `a ${ancho} px`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  }
});

prueba('en el móvil las cámaras van en dos columnas debajo de la carta, y nada se sale', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 390 });
  try {
    await pagina.goto(`${base}/tiempo?municipio=04100`);
    const bloque = pagina.locator(CAMARAS);
    await bloque.scrollIntoViewIfNeeded();
    await pagina.waitForFunction((sel) => document.querySelectorAll(`${sel} .lienzo-v svg path`).length > 20, CAMARAS);
    const carta = await bloque.locator('.lienzo-v').boundingBox();
    const cajas = await cajasDeTarjetas(pagina);
    assert.equal(new Set(cajas.map((c) => Math.round(c.x))).size, 2, 'dos columnas');
    for (const c of cajas) assert.ok(c.y >= carta.y + carta.height - 1, 'debajo de la carta');
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nada se sale por la derecha');
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

prueba('cada municipio con sus cámaras: con otro elegido no salen', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await pagina.goto(`${base}/tiempo?municipio=04049`);
    await pagina.waitForFunction(() => document.querySelector('#ficha-tiempo-titulo')?.textContent?.trim() === 'Garrucha');
    assert.equal(await pagina.locator(CAMARAS).count(), 0);
    assert.equal(await pagina.locator(MOJACAR).count(), 0);
    assert.equal(await pagina.locator(PULPI).count(), 0);
    assert.deepEqual(errores, []);
  } finally {
    await cerrar();
  }
});

/* ------------------------------------------------------------------ */
/* Las cámaras de SkylineWebcams en /tiempo: Mojácar y Pulpí            */
/* ------------------------------------------------------------------ */

/*
  El código del botón «Embed» de SkylineWebcams, letra por letra: sus
  condiciones solo dejan poner sus cámaras así, sin tocarlo.
*/
const BLOQUES_SKYLINE = [
  {
    pueblo: 'Mojácar',
    municipio: '04064',
    sel: MOJACAR,
    codigos: [
      '<a href="https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar.html" target="_blank"><img src="https://embed.skylinewebcams.com/img/2904.jpg" alt="【EN VIVO】 Cámara web en Mojácar | SkylineWebcams"></a>',
      '<a href="https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar-plaza-nueva.html" target="_blank"><img src="https://embed.skylinewebcams.com/img/4868.jpg" alt="【LIVE】 Cámara web en directo Mojácar - Plaza Nueva | SkylineWebcams"></a>',
      '<a href="https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/playa-de-mojacar.html" target="_blank"><img src="https://embed.skylinewebcams.com/img/4837.jpg" alt="【LIVE】 Cámara web en directo Playa de Mojácar - Andalucía | SkylineWebcams"></a>',
    ],
    nombres: ['Marina de la Torre', 'Mirador de la Plaza Nueva', 'Playa Venta del Bancal'],
  },
  {
    pueblo: 'Pulpí',
    municipio: '04075',
    sel: PULPI,
    codigos: [
      '<a href="https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/pulpi-playa-de-los-cocedores.html" target="_blank"><img src="https://embed.skylinewebcams.com/img/5987.jpg" alt="【LIVE】 Cámara web en directo Pulpí - Playa de los Cocedores | SkylineWebcams"></a>',
    ],
    nombres: ['Playa de los Cocedores'],
  },
];
/** Sirve la imagen de Skyline de mentira y apunta lo que se le pide. */
async function conSkyline(pagina) {
  const pedidas = [];
  await pagina.route('https://embed.skylinewebcams.com/img/**', (r) => {
    pedidas.push(r.request().url());
    return r.fulfill({ contentType: 'image/jpeg', body: IMAGEN_SKYLINE });
  });
  return pedidas;
}
const imagenesDeSkyline = (pagina, b) =>
  pagina.waitForFunction(
    ([sel, n]) => [...document.querySelectorAll(`${sel} .ventana-m img`)].filter((i) => i.complete && i.naturalWidth > 0).length === n,
    [b.sel, b.codigos.length],
    { timeout: 20_000 }
  );
/** Los puntos de cada imagen en los que lo de encima no es la imagen ni su enlace. */
const imagenesTapadas = (pagina, b) =>
  pagina.locator(`${b.sel} .ventana-m img`).evaluateAll((imgs) =>
    imgs.flatMap((img) => {
      // Al instante: la web desplaza con suavidad y se sondearía a medio camino.
      img.scrollIntoView({ block: 'center', behavior: 'instant' });
      const c = img.getBoundingClientRect();
      const mal = [];
      for (const fx of [0.03, 0.5, 0.97]) {
        for (const fy of [0.04, 0.5, 0.96]) {
          const e = document.elementFromPoint(c.x + c.width * fx, c.y + c.height * fy);
          if (e !== img && e !== img.parentElement) mal.push(`${img.src} (${fx}, ${fy}): ${e?.tagName}.${e?.className}`);
        }
      }
      return mal;
    })
  );
const NUMEROS = ['', 'una', 'dos', 'tres', 'cuatro'];
/** «sale su cámara» o «salen sus tres cámaras». */
const salen = (n) => (n === 1 ? 'sale su cámara' : `salen sus ${NUMEROS[n] ?? n} cámaras`);
/** «la cámara de Pulpí va … entera» o «las tres cámaras de Mojácar van … enteras». */
const vanDebajo = (n, pueblo) =>
  n === 1 ? `la cámara de ${pueblo} va debajo de la carta, entera` : `las ${NUMEROS[n] ?? n} cámaras de ${pueblo} van debajo de la carta, enteras`;

for (const b of BLOQUES_SKYLINE) {
  const otros = [CAMARAS, ...BLOQUES_SKYLINE.filter((o) => o !== b).map((o) => o.sel)];

  prueba(`en el tiempo de ${b.pueblo} ${salen(b.codigos.length)} sobre su carta, con el código de SkylineWebcams tal cual`, async () => {
    const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
    const deSkyline = await conSkyline(pagina);
    // Lo que se pide que no es código de la web: ahí saldría una imagen pasada por nuestro servidor.
    const pedidas = [];
    pagina.on('request', (q) => !['script', 'stylesheet', 'font'].includes(q.resourceType()) && pedidas.push(q.url()));
    try {
      await pagina.goto(`${base}/tiempo?municipio=${b.municipio}`);
      const bloque = pagina.locator(b.sel);
      await bloque.scrollIntoViewIfNeeded();
      assert.match(await bloque.locator('h2').innerText(), new RegExp(b.pueblo));
      for (const otro of otros) assert.equal(await pagina.locator(otro).count(), 0, `${otro} no sale`);
      await pagina.waitForFunction((sel) => document.querySelectorAll(`${sel} .lienzo-v svg path`).length > 20, b.sel);
      await imagenesDeSkyline(pagina, b);

      // El código de Skyline, sin tocar: las mismas etiquetas con los mismos
      // atributos y valores, ni una clase ni un atributo de más (el orden de los
      // atributos no cuenta en HTML, y React pone el alt antes que el src).
      const codigos = await pagina.evaluate(
        ([sel, oficiales]) => {
          const leer = (e) => ({
            etiqueta: e.tagName,
            atributos: Object.fromEntries([...e.attributes].map((a) => [a.name, a.value]).sort()),
            texto: [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''),
            hijos: [...e.children].map(leer),
          });
          const molde = document.createElement('template');
          return {
            puestos: [...document.querySelectorAll(`${sel} .ventana-m`)].map(leer),
            oficiales: oficiales.map((html) => {
              const ventana = document.createElement('div');
              molde.innerHTML = html;
              ventana.append(molde.content.cloneNode(true));
              return { ...leer(ventana), etiqueta: 'DIV', atributos: { class: 'ventana-m' } };
            }),
          };
        },
        [b.sel, b.codigos]
      );
      assert.deepEqual(codigos.puestos, codigos.oficiales);
      // La imagen la sirve Skyline: no pasa por nuestro servidor.
      const oficiales = b.codigos.map((c) => c.match(/src="([^"]+)"/)[1]).sort();
      assert.deepEqual([...new Set(deSkyline)].sort(), oficiales);
      assert.deepEqual(pedidas.filter((u) => u.startsWith(base) && /skyline|webcams\/(mojacar|pulpi)/i.test(u)), []);
      // Y nada encima: ni el número, ni el nombre, ni la hora.
      assert.deepEqual(await imagenesTapadas(pagina, b), []);

      // Ningún rótulo de la carta tapa una cámara.
      const tapadas = await bloque.locator('.lienzo-v svg').evaluate((svg) => {
        const caja = (e) => e.getBoundingClientRect();
        const ondas = [...svg.querySelectorAll('.camaras-c .onda-c')].map(caja);
        return [...svg.querySelectorAll('text.rotulo-c')].flatMap((t) => {
          const r = caja(t);
          return ondas.filter((o) => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom).map(() => t.textContent);
        });
      });
      assert.deepEqual(tapadas, [], 'ningún rótulo encima de una cámara');

      // En la pantalla ancha, cada tarjeta encima de la carta, entera y sin pisar a otra.
      await bloque.scrollIntoViewIfNeeded();
      const carta = await bloque.locator('.lienzo-v').boundingBox();
      const cajas = await bloque.locator('.tarjeta-m').evaluateAll((ts) => ts.map((t) => {
        const c = t.getBoundingClientRect();
        return { x: c.x, y: c.y, ancho: c.width, alto: c.height };
      }));
      assert.equal(cajas.length, b.codigos.length);
      for (const [i, c] of cajas.entries()) {
        assert.ok(c.x >= carta.x - 1 && c.y >= carta.y - 1 && c.x + c.ancho <= carta.x + carta.width + 1 && c.y + c.alto <= carta.y + carta.height + 1, `la tarjeta ${i + 1} está dentro de la carta`);
        // 240 de las 1.000 unidades de la carta: lo que dejan tres en columna en el mar de Mojácar.
        assert.ok(c.ancho > 250, `la tarjeta ${i + 1} se ve (${Math.round(c.ancho)} px)`);
      }
      for (const [i, c] of cajas.slice(0, -1).entries()) assert.ok(c.y + c.alto <= cajas[i + 1].y, `la ${i + 1} y la ${i + 2} no se pisan`);
      assert.deepEqual(await bloque.locator('.nombre-m').allInnerTexts(), b.nombres);
      assert.match(await bloque.locator('.creditos-v').innerText(), /SkylineWebcams/);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  });

  /*
    Entre 1.280 y 1.600 px la publicidad de los lados deja la carta en unos
    860 px: las tarjetas se encogen con ella, pero el pie es texto y no.
  */
  prueba(`con la carta estrecha, como con la publicidad a los lados, las tarjetas de ${b.pueblo} caben sin pisarse y con el nombre entero`, async () => {
    const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
    await conSkyline(pagina);
    try {
      await pagina.goto(`${base}/tiempo?municipio=${b.municipio}`);
      const bloque = pagina.locator(b.sel);
      await bloque.evaluate((el) => (el.style.maxWidth = '860px'));
      await bloque.scrollIntoViewIfNeeded();
      await imagenesDeSkyline(pagina, b);
      const carta = await bloque.locator('.lienzo-v').boundingBox();
      assert.ok(carta.width < 870, `la carta está estrecha (${Math.round(carta.width)} px)`);
      const tarjetas = await bloque.locator('.tarjeta-m').evaluateAll((ts) => ts.map((t) => {
        const c = t.getBoundingClientRect();
        // Entero (sin «…») y en una sola línea: en la rejilla es un bloque, así que se mide su alto.
        const cabe = (e) => {
          const estilo = getComputedStyle(e);
          const linea = estilo.lineHeight.endsWith('px') ? parseFloat(estilo.lineHeight) : Number(estilo.lineHeight) * parseFloat(estilo.fontSize);
          return e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().height < linea * 1.5;
        };
        return { x: c.x, y: c.y, ancho: c.width, alto: c.height, nombre: cabe(t.querySelector('.nombre-m')), fuente: cabe(t.querySelector('.fuente-m')) };
      }));
      assert.equal(tarjetas.length, b.codigos.length);
      for (const [i, c] of tarjetas.entries()) {
        assert.ok(c.x >= carta.x - 1 && c.x + c.ancho <= carta.x + carta.width + 1, `la tarjeta ${i + 1} no se sale de la carta por los lados`);
        assert.ok(c.y >= carta.y - 1 && c.y + c.alto <= carta.y + carta.height + 1, `la tarjeta ${i + 1} no se sale de la carta`);
        assert.ok(c.nombre, `el nombre de la tarjeta ${i + 1} cabe entero`);
        assert.ok(c.fuente, `la fuente de la tarjeta ${i + 1} va en una línea`);
      }
      for (const [i, c] of tarjetas.slice(0, -1).entries()) assert.ok(c.y + c.alto + 4 <= tarjetas[i + 1].y, `la ${i + 1} y la ${i + 2} no se pisan`);
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  });

  prueba(`en el móvil ${vanDebajo(b.codigos.length, b.pueblo)} y sin nada encima`, async () => {
    const { pagina, errores, cerrar } = await abrir({ ancho: 390 });
    await conSkyline(pagina);
    try {
      await pagina.goto(`${base}/tiempo?municipio=${b.municipio}`);
      const bloque = pagina.locator(b.sel);
      await bloque.scrollIntoViewIfNeeded();
      await pagina.waitForFunction((sel) => document.querySelectorAll(`${sel} .lienzo-v svg path`).length > 20, b.sel);
      await imagenesDeSkyline(pagina, b);
      const carta = await bloque.locator('.lienzo-v').boundingBox();
      const imagenes = await bloque.locator('.ventana-m img').evaluateAll((is) => is.map((i) => {
        const c = i.getBoundingClientRect();
        return { y: c.y, ancho: c.width, alto: c.height };
      }));
      assert.equal(imagenes.length, b.codigos.length);
      for (const i of imagenes) {
        assert.ok(i.y >= carta.y + carta.height - 1, 'debajo de la carta');
        assert.ok(i.ancho > 300, `la imagen se ve grande (${Math.round(i.ancho)} px)`);
        assert.ok(Math.abs(i.ancho / i.alto - 450 / 264) < 0.02, 'entera, sin recortar');
      }
      assert.deepEqual(await imagenesTapadas(pagina, b), []);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nada se sale por la derecha');
      assert.deepEqual(errores, []);
    } finally {
      await cerrar();
    }
  });
}

/*
  La presentación de los pueblos (26-dic): el mapa de papel al lado del texto, los
  nombres sin pisarse en ningún ancho y, en el móvil, el texto plegado para que las
  noticias no queden lejos.
*/
prueba('los 14 pueblos se presentan con su mapa, sin nombres pisados ni desbordes, en móvil y en escritorio (26-dic)', async () => {
  const fallos = [];
  await Promise.all([390, 820, 1440].map(async (ancho) => {
    const { pagina, errores, cerrar } = await abrir({ ancho, movimiento: 'reduce' });
    try {
      for (const { slug, nombre } of PUEBLOS) {
        await pagina.goto(`${base}/seccion/${slug}`, { waitUntil: 'load' });
        const mal = await pagina.evaluate(({ nombre: n }) => {
          const o = [];
          const svg = document.querySelector('.pueblo [data-mapa-pueblo]');
          if (!svg) return ['sin mapa'];
          if (document.querySelectorAll('h1').length !== 1) o.push('más de un h1');
          if (document.querySelector('h1').textContent.trim() !== `Noticias de ${n}`) o.push(document.querySelector('h1').textContent);
          if (document.documentElement.scrollWidth > innerWidth) o.push('desborda');
          const marco = svg.getBoundingClientRect();
          const cajas = [...svg.querySelectorAll('.mp-lugar, .mp-vecino, .mp-barra')].map((e) => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), r: e.getBoundingClientRect() }));
          for (const [i, a] of cajas.entries()) {
            if (a.r.left < marco.left - 3 || a.r.right > marco.right + 3 || a.r.top < marco.top - 3 || a.r.bottom > marco.bottom + 3) o.push(`${a.t} se sale`);
            for (const b of cajas.slice(i + 1)) {
              const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
              const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (x > 2 && y > 5) o.push(`${a.t} pisa ${b.t}`);
            }
          }
          return o;
        }, { nombre });
        fallos.push(...mal.map((m) => `${slug} @${ancho}: ${m}`));
      }
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally {
      await cerrar();
    }
  }));
  assert.deepEqual(fallos, [], '\n' + fallos.join('\n'));
});

prueba('la presentación del pueblo en el móvil: el botón despliega el texto y lo vuelve a plegar (26-dic)', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 390 });
  try {
    await pagina.goto(`${base}/seccion/vera`, { waitUntil: 'load' });
    const boton = pagina.getByRole('button', { name: 'Más sobre Vera' });
    const primero = pagina.locator('.pueblo-primero');
    assert.equal(await primero.isVisible(), false, 'en el móvil el texto empieza plegado');
    assert.equal(await boton.getAttribute('aria-expanded'), 'false');
    await boton.click();
    assert.equal(await boton.getAttribute('aria-expanded'), 'true');
    for (const s of ['.pueblo-primero', '.pueblo-segundo', '.pueblo-datos']) assert.ok(await pagina.locator(s).isVisible(), s);
    await boton.click();
    assert.equal(await primero.isVisible(), false);

    assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
  } finally {
    await cerrar();
  }
});

prueba('el mapa del pueblo en escritorio: los vecinos llevan a su sección sin recarga y las hojas siguen al ratón (26-dic)', async () => {
  const { pagina, errores, cerrar } = await abrir({ ancho: 1440 });
  try {
    await pagina.goto(`${base}/seccion/vera`, { waitUntil: 'load' });
    assert.ok(await pagina.locator('.pueblo-primero').isVisible(), 'en escritorio el primer párrafo se ve siempre');
    assert.equal(await pagina.locator('.pueblo-segundo').isVisible(), false);
    await pagina.locator('.mp-vecinos a[href="/seccion/mojacar"]').click();
    await pagina.waitForURL('**/seccion/mojacar');
    await pagina.locator('h1', { hasText: 'Noticias de Mojácar' }).waitFor();
    // Tras navegar sin recarga, el mapa nuevo también se mueve con el ratón y el botón sigue abriendo.
    const mapa = pagina.locator('[data-mapa-pueblo]');
    const c = await mapa.boundingBox();
    // Los guiones de la página nueva se activan al acabar la transición: se sigue moviendo hasta entonces.
    const giro = () => mapa.evaluate((m) => Number(m.style.getPropertyValue('--mx')));
    for (let i = 0; i < 20 && (await giro()) <= 0.5; i++) {
      await pagina.mouse.move(c.x + c.width * (0.88 + (i % 2) * 0.02), c.y + c.height * 0.5);
      await pagina.waitForTimeout(100);
    }
    assert.ok((await giro()) > 0.5, 'las hojas siguen al ratón');
    await pagina.getByRole('button', { name: 'Más sobre Mojácar' }).click();
    assert.ok(await pagina.locator('.pueblo-segundo').isVisible());
    assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
  } finally {
    await cerrar();
  }
});
