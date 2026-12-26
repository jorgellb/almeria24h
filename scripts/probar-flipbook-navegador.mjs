/**
 * El libro de las ferias en un Chrome de verdad: pasar páginas, ampliar y gestos.
 * Sobre la web compilada y un WordPress simulado, con un PDF hecho aquí mismo.
 * Uso: npm run build && node --test scripts/probar-flipbook-navegador.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const PAGINAS = 12;

/** Un PDF de A4 con una frase por página y relleno, para que bajarlo entero se note. */
function hacerPdf(total) {
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${total} /Kids [${Array.from({ length: total }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let i = 0; i < total; i++) {
    const texto = `BT /F1 40 Tf 60 700 Td (Texto de la pagina ${i + 1}) Tj ET\n%${'x'.repeat(400_000)}\n`;
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${texto.length} >>\nstream\n${texto}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const sitios = objetos.map((o, i) => { const s = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return s; });
  const tabla = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${sitios.map((s) => String(s).padStart(10, '0') + ' 00000 n \n').join('')}`
    + `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// Con CAPTURAS=<carpeta> y PDF=<fichero> deja fotos del libro de verdad en la portada.
const PDF = process.env.PDF ? readFileSync(process.env.PDF) : hacerPdf(PAGINAS);
let navegador;
let origen;
let servido = 0;
/** Sirve el trabajador de PDF.js como si el navegador fuera antiguo. */
let antiguo = false;
/** Lo que no tiene un iPhone con iOS 16 o 17, ni un Chrome de hace año y medio. */
const SIN_LO_NUEVO = `
  for (const T of [Map, WeakMap]) for (const m of ['getOrInsert', 'getOrInsertComputed']) delete T.prototype[m];
  for (const m of ['withResolvers', 'try']) delete Promise[m];
  for (const m of ['toHex', 'toBase64', 'setFromHex', 'setFromBase64']) delete Uint8Array.prototype[m];
  for (const m of ['fromHex', 'fromBase64']) delete Uint8Array[m];
  delete URL.parse; delete Math.sumPrecise; delete Array.fromAsync; delete RegExp.escape;`;
const servidores = [];

async function escuchar(atender) {
  const s = createServer(atender).listen(0, '127.0.0.1');
  servidores.push(s);
  await once(s, 'listening');
  return 'http://127.0.0.1:' + s.address().port;
}

before(async () => {
  const pagina = { id: 50, slug: 'libro', status: 'publish', date_gmt: '2026-11-12T13:43:26', modified_gmt: '2026-11-12T13:43:26',
    title: { rendered: 'Libro de ensayo' }, excerpt: { rendered: '' }, content: { rendered: '' } };
  // La misma página con la caja de Rank Math rellena.
  const conSeo = { ...pagina, id: 51, slug: 'con-seo', almanzora_seo: { titulo: 'Título de Rank Math', descripcion: 'Descripción de Rank Math.',
    imagen: 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/redes.jpg', noindex: false } };
  const navidad = { ...pagina, id: 52, slug: 'especial-navidad-2026' };
  // Con noticias, que sin ellas la portada no pinta el bloque.
  const noticias = Array.from({ length: 8 }, (_, i) => ({ id: 100 + i, slug: `noticia-${i}`, status: 'publish', categories: [],
    date_gmt: `2026-12-2${i % 3}T1${i}:00:00`, modified_gmt: `2026-12-2${i % 3}T1${i}:00:00`,
    title: { rendered: `Noticia de ensayo número ${i}` }, excerpt: { rendered: '<p>Entradilla.</p>' }, content: { rendered: '<p>Texto.</p>' } }));
  const wp = await escuchar((req, res) => {
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
    const json = (v) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)); };
    if (pathname.endsWith('.pdf')) {
      const rango = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '');
      const cabeceras = { 'content-type': 'application/pdf', 'accept-ranges': 'bytes' };
      if (!rango) return res.writeHead(200, { ...cabeceras, 'content-length': PDF.length }).end(PDF);
      const desde = Number(rango[1]);
      const hasta = Math.min(Number(rango[2]), PDF.length - 1);
      servido += hasta - desde + 1;
      return res.writeHead(206, { ...cabeceras, 'content-length': hasta - desde + 1, 'content-range': `bytes ${desde}-${hasta}/${PDF.length}` })
        .end(PDF.subarray(desde, hasta + 1));
    }
    if (pathname.endsWith('/v1/paginas')) return json([pagina, conSeo].map((p) => ({ id: p.id, slug: p.slug, modificada: '2026-11-12T13:43:26+00:00' })));
    if (pathname.endsWith('/v2/pages')) return json([pagina, conSeo, navidad].filter((p) => p.slug === q.get('slug')));
    if (pathname.endsWith('/portal')) return json({ ajustes: {}, videos: [], anuncios: {} });
    if (pathname.endsWith('/posts')) return json(q.get('sticky') || q.get('slug') ? [] : noticias);
    if (/\/(categories|podcast|cuadernillos|tags)$/.test(pathname)) return json([]);
    return res.writeHead(404).end('{}');
  });
  const pdf = wp + '/wp-content/uploads/2026/11/libro.pdf?v=1798048718';
  pagina.content.rendered = `<div class="wp-block-file almanzora-flipbook"><a href="${pdf}">Libro de ensayo</a></div>`;
  navidad.content = pagina.content;
  process.env.WORDPRESS_URL = wp;
  process.env.ALMANZORA_CLAVE = 'clave-de-prueba';
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  delete process.env.DATABASE_URL;
  const { handler } = await import('../dist/server/entry.mjs');
  origen = await escuchar((req, res) => {
    /* El trabajador de PDF.js, como lo vería un navegador antiguo: antes de cargarlo se le quita
       lo que ese navegador no tiene. En un módulo, los `import` van en orden. */
    if (antiguo && /\/_astro\/(pdf\.worker|trabajador)[^?]*$/.test(req.url)) {
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end(`import '/antiguo.js'; import '${req.url}?de-verdad';`);
    }
    if (req.url === '/antiguo.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(SIN_LO_NUEVO);
    return handler(req, res);
  });
  navegador = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
});

after(async () => {
  await navegador?.close();
  for (const s of servidores) { s.closeAllConnections(); s.close(); }
});

const ESCRITORIO = { viewport: { width: 1440, height: 1000 } };
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function abrir(t, opciones, antes) {
  const contexto = await navegador.newContext({ reducedMotion: 'no-preference', ...opciones });
  t.after(() => contexto.close());
  const p = await contexto.newPage();
  const fallos = [];
  p.on('pageerror', (e) => fallos.push(e.message));
  p.on('console', (m) => { if (/\[libro\]|Content Security Policy/.test(m.text())) fallos.push(m.text()); });
  if (antes) await p.addInitScript(antes);
  await p.goto(origen + '/libro/');
  await p.waitForSelector('.aalfb[data-aalfb-state=ready]');
  await p.locator('.aalfb-view').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await p.evaluate(() => scrollBy(0, -80));
  await p.waitForTimeout(300);
  t.after(() => assert.deepEqual(fallos, []));
  return p;
}

const foto = (p, nombre) => process.env.CAPTURAS && p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` });
const cuenta = (p, texto) => p.waitForFunction((x) => document.querySelector('.aalfb-count').textContent === x, texto, { timeout: 4000 });
const zoom = (p) => p.locator('.aalfb-percent').innerText();
const caja = (p) => p.locator('.aalfb-view').boundingBox();
const nitidez = (p) => p.locator('.aalfb-page:visible canvas').first().evaluate((c) => c.width);

/** Dedos de verdad: por el protocolo de Chrome, que playwright solo sabe dar un toque. */
async function dedos(p) {
  const c = await p.context().newCDPSession(p);
  return (type, puntos = []) => c.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) });
}

test('se abre por la portada sola, avanza de dos en dos y se cierra por detrás', async (t) => {
  servido = 0;
  const p = await abrir(t, ESCRITORIO);
  assert.equal(await p.locator('.aalfb-count').innerText(), '1 / 12');
  assert.equal(await p.locator('.aalfb-book').getAttribute('data-lugar'), 'portada');
  await p.waitForTimeout(700);
  assert.ok(servido < PDF.length * 0.6, `para la portada y la hoja siguiente se piden ${servido} de ${PDF.length}`);
  await p.locator('.aalfb-next').click();
  await cuenta(p, '2–3 / 12');
  assert.equal(await p.locator('.aalfb-side.aalfb-prev').getAttribute('aria-disabled'), 'false');
  await p.waitForFunction(() => [...document.querySelectorAll('.aalfb-page .aalfb-sr')].some((e) => e.textContent.includes('Texto de la pagina 3')));
  assert.match(await p.locator('.aalfb > .aalfb-sr').innerText(), /Páginas 2 y 3 de 12/);
  await p.keyboard.press('End');
  await cuenta(p, '12 / 12');
  assert.equal(await p.locator('.aalfb-book').getAttribute('data-lugar'), 'contraportada');
  await p.keyboard.press('ArrowLeft');
  await cuenta(p, '10–11 / 12');
});

test('se abre en un navegador que no tiene lo último de JavaScript: un iPhone sin actualizar (26-dic)', async (t) => {
  antiguo = true;
  t.after(() => { antiguo = false; });
  const p = await abrir(t, MOVIL, SIN_LO_NUEVO);
  assert.equal(await p.evaluate(() => 'withResolvers' in Promise && 'getOrInsertComputed' in Map.prototype), true, 'lo que falta lo pone la web');
  await p.waitForFunction(() => [...document.querySelectorAll('.aalfb-page .aalfb-sr')].some((e) => e.textContent.includes('Texto de la pagina 1')));
  assert.ok(await nitidez(p) > 300, 'la portada se dibuja');
});

test('con el ratón: clic en la hoja, arrastrarla y soltarla a medias', async (t) => {
  const p = await abrir(t, ESCRITORIO);
  const { x, y, width, height } = await caja(p);
  await p.mouse.click(x + width * 0.6, y + height * 0.5);
  await cuenta(p, '2–3 / 12');
  await p.waitForTimeout(300);
  await p.mouse.move(x + width * 0.9, y + height * 0.45);
  await p.mouse.down();
  await p.mouse.move(x + width * 0.2, y + height * 0.42, { steps: 12 });
  await p.mouse.up();
  await cuenta(p, '4–5 / 12');
  await p.waitForTimeout(300);
  await p.mouse.move(x + width * 0.9, y + height * 0.45);
  await p.mouse.down();
  await p.mouse.move(x + width * 0.75, y + height * 0.44, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(1200);
  assert.equal(await p.locator('.aalfb-count').innerText(), '4–5 / 12');
});

test('un cambio de tamaño con la hoja en el aire no la devuelve a donde estaba (22-dic)', async (t) => {
  const p = await abrir(t, ESCRITORIO);
  await p.locator('.aalfb').focus();
  await p.keyboard.press('End');
  await p.waitForTimeout(250);
  await p.setViewportSize({ width: 1300, height: 900 });
  await cuenta(p, '12 / 12');
  await p.waitForTimeout(500);
  assert.equal(await p.locator('.aalfb-count').innerText(), '12 / 12');
});

test('ampliar acerca de verdad: se redibuja nítido, se arrastra y no se pierde', async (t) => {
  const p = await abrir(t, ESCRITORIO);
  const antes = await nitidez(p);
  await p.locator('.aalfb').focus();
  for (let i = 0; i < 3; i++) await p.keyboard.press('+');
  assert.equal(await zoom(p), '300 %');
  await p.waitForFunction((n) => document.querySelector('.aalfb-page canvas').width > n * 2.5, antes);
  const { x, y, width, height } = await caja(p);
  const lupa = () => p.locator('.aalfb-zoom').evaluate((el) => el.style.transform);
  const quieta = await lupa();
  await p.mouse.move(x + width / 2, y + height / 2);
  await p.mouse.down();
  await p.mouse.move(x + width / 2 - 60, y + height / 2 - 40, { steps: 4 });
  await p.mouse.up();
  assert.notEqual(await lupa(), quieta);
  assert.equal(await p.locator('.aalfb-count').innerText(), '1 / 12', 'arrastrar ampliado no pasa la página');
  await p.keyboard.press('PageDown');
  await cuenta(p, '2–3 / 12');
  await p.keyboard.press('0');
  assert.equal(await zoom(p), '100 %');
  assert.equal(await lupa(), '');
  await p.keyboard.down('Control');
  await p.mouse.wheel(0, -200);
  await p.keyboard.up('Control');
  await p.waitForFunction(() => parseInt(document.querySelector('.aalfb-percent').textContent) > 110);
});

test('con los dedos: deslizar, tocar, tocar dos veces y pellizcar', async (t) => {
  const p = await abrir(t, MOVIL);
  const toque = await dedos(p);
  const { x, y, width, height } = await caja(p);
  const cx = x + width / 2;
  const cy = y + height / 2;
  await toque('touchStart', [[cx + 80, cy]]);
  await toque('touchMove', [[cx, cy]]);
  await toque('touchMove', [[cx - 80, cy]]);
  await toque('touchEnd');
  await cuenta(p, '2 / 12');
  await p.waitForTimeout(400);
  await toque('touchStart', [[x + width * 0.8, cy]]);
  await toque('touchEnd');
  await cuenta(p, '3 / 12');
  await p.waitForTimeout(400);
  for (let i = 0; i < 2; i++) {
    await toque('touchStart', [[cx, cy]]);
    await toque('touchEnd');
  }
  assert.equal(await zoom(p), '250 %');
  await p.waitForTimeout(400);
  for (let i = 0; i < 2; i++) {
    await toque('touchStart', [[cx, cy]]);
    await toque('touchEnd');
  }
  assert.equal(await zoom(p), '100 %');
  await p.waitForTimeout(500);
  await toque('touchStart', [[cx - 30, cy]]);
  await toque('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
  for (const d of [50, 70, 90, 120]) await toque('touchMove', [[cx - d, cy], [cx + d, cy]]);
  await toque('touchEnd');
  assert.ok(parseInt(await zoom(p)) >= 350, await zoom(p));
  await p.waitForTimeout(500);
  assert.equal(await p.locator('.aalfb-count').innerText(), '3 / 12', 'pellizcar no pasa la página');
});

test('en el iPhone, sin pantalla completa del sistema, el libro ocupa la ventana y se sale con Escape', async (t) => {
  const p = await abrir(t, MOVIL, () => {
    delete Element.prototype.requestFullscreen;
    delete Element.prototype.webkitRequestFullscreen;
  });
  await p.getByRole('button', { name: 'Ampliar a pantalla completa' }).click();
  await p.waitForTimeout(400);
  assert.deepEqual(await p.locator('.aalfb').boundingBox(), { x: 0, y: 0, width: 390, height: 844 });
  const arriba = await p.evaluate(() => !!document.elementFromPoint(195, 830)?.closest('.aalfb'));
  assert.ok(arriba, 'el reproductor de la radio no tapa el libro');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Ampliar a pantalla completa' }).waitFor();
});

test('en un móvil tumbado y a pantalla completa, el libro cabe entero', async (t) => {
  const p = await abrir(t, { ...MOVIL, viewport: { width: 844, height: 390 } });
  await p.getByRole('button', { name: 'Ampliar a pantalla completa' }).click();
  await p.waitForTimeout(700);
  const libro = await p.locator('.aalfb-book').boundingBox();
  const marco = await caja(p);
  assert.ok(libro.y >= marco.y && libro.y + libro.height <= marco.y + marco.height, JSON.stringify({ libro, marco }));
});

test('quien pide menos movimiento pasa la página sin ver la hoja volar', async (t) => {
  const p = await abrir(t, { ...ESCRITORIO, reducedMotion: 'reduce' });
  await p.locator('.aalfb-next').click();
  await p.waitForTimeout(150);
  assert.equal(await p.locator('.aalfb-count').innerText(), '2–3 / 12');
});

test('la página lleva el título, la descripción y la imagen de Rank Math (22-dic)', async () => {
  const cabeza = async (slug) => {
    const html = await (await fetch(`${origen}/${slug}/`)).text();
    const meta = (n) => new RegExp(`<meta (?:name|property)="${n}" content="([^"]*)"`).exec(html)?.[1];
    return [/<title>([^<]*)/.exec(html)?.[1], meta('description'), meta('og:title'), meta('og:description'), meta('og:image'), meta('twitter:image')];
  };
  const foto = 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/redes.jpg';
  assert.deepEqual(await cabeza('con-seo'), ['Título de Rank Math', 'Descripción de Rank Math.', 'Título de Rank Math', 'Descripción de Rank Math.', foto, foto]);
  // Sin nada escrito, lo de siempre.
  const [titulo, descripcion, , , imagen] = await cabeza('libro');
  assert.deepEqual([titulo, descripcion], ['Libro de ensayo | Actualidad Almanzora', 'Libro de ensayo, en Actualidad Almanzora.']);
  assert.match(imagen, /\/img\/compartir\.jpg$/);
});

test('en la portada del diario se hojea ahí mismo, y no se carga hasta verlo (22-dic)', async (t) => {
  for (const [opciones, ancho] of [[ESCRITORIO, 752], [MOVIL, 358]]) {
    const contexto = await navegador.newContext({ ...opciones, viewport: { ...opciones.viewport, height: 300 } });
    t.after(() => contexto.close());
    const p = await contexto.newPage();
    const pedidos = [];
    p.on('request', (r) => { if (/\.pdf|visor/.test(r.url())) pedidos.push(r.url()); });
    await p.goto(origen + '/', { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    assert.deepEqual(pedidos, []);
    const alto = (await p.locator('.cp-espera').boundingBox()).height;
    await p.setViewportSize({ ...opciones.viewport });
    await p.locator('.cp-espera').scrollIntoViewIfNeeded();
    await p.waitForSelector('.aalfb[data-aalfb-state=ready]');
    const hueco = await p.locator('.aalfb').boundingBox();
    assert.equal(Math.round(hueco.width), ancho);
    assert.ok(Math.abs(hueco.height - alto) < 12, `la portada no da un salto: ${alto} → ${hueco.height}`);
    const barra = await p.locator('.aalfb-controls').boundingBox();
    assert.ok(barra.height <= 36, `una sola fila: ${barra.height}`);
    // El mismo sobrante por los cuatro lados (Jorge, 22-dic), contando los controles debajo.
    const margen = () => p.evaluate(() => {
      const c = document.querySelector('.aalfb').getBoundingClientRect();
      const l = document.querySelector('.aalfb-zoom').getBoundingClientRect();
      return [l.top - c.top, l.left - c.left, c.right - l.right, c.bottom - l.bottom].map(Math.round);
    });
    const lados = await margen();
    assert.ok(Math.max(...lados) - Math.min(...lados) <= 1, String(lados));
    // La escena, parada en el momento de cada visita, y luego hasta el final.
    await p.waitForFunction(() => document.querySelector('.cp-visitas').dataset.escena === 'jugando');
    const llevarA = (ms) => p.evaluate((t) => {
      for (const v of document.querySelectorAll('.cp-visita')) for (const a of v.getAnimations()) { if (t < 0) a.finish(); else { a.pause(); a.currentTime = t; } }
    }, ms);
    for (const [visita, ms] of [['noel', 1700], ['culete', 4400]]) {
      await llevarA(ms);
      const fuera = await p.evaluate(() => [...document.querySelectorAll('.cp-visita')].filter((v) => {
        const r = v.getBoundingClientRect();
        const c = document.querySelector('.aalfb').getBoundingClientRect();
        return innerWidth < 612 ? r.top < c.top - 20 : r.left < document.querySelector('.aalfb-page.is-cover').getBoundingClientRect().left - 20;
      }).map((v) => v.classList[1]));
      assert.deepEqual(fuera, ['cp-' + visita], 'salen de una en una');
      await foto(p, `portada-${ancho}-${visita}`);
    }
    await llevarA(-1);
    await p.waitForFunction(() => document.querySelector('.cp-visitas').dataset.escena === 'quieta');
    // El reno se queda asomado y entero: a la izquierda de la tapa o por encima del marco.
    const asoma = await p.evaluate(() => {
      const reno = document.querySelector('.cp-reno').getBoundingClientRect();
      const caja = document.querySelector('.aalfb').getBoundingClientRect();
      const tapa = document.querySelector('.aalfb-page.is-cover').getBoundingClientRect();
      return innerWidth < 612 ? caja.top - reno.top > reno.height * 0.8 : tapa.left - reno.left > reno.width * 0.95 && reno.left > caja.left;
    });
    assert.ok(asoma, 'el reno no asoma entero');
    await foto(p, `portada-${ancho}-cerrado`);
    await p.locator('.aalfb-next').click();
    await p.waitForTimeout(1500);
    await foto(p, `portada-${ancho}-abierto`);
    assert.equal(Math.round((await p.locator('.aalfb').boundingBox()).width), ancho, 'el marco no cambia al abrir');
    if (ancho > 612) assert.equal(await p.locator('.cp-visitas').evaluate((el) => getComputedStyle(el).visibility), 'hidden');
    if (!process.env.PDF) await cuenta(p, opciones === MOVIL ? '2 / 12' : '2–3 / 12');
    const whatsapp = await p.locator('.aalfb-controls a[aria-label="Compartir en WhatsApp"]').getAttribute('href');
    assert.match(decodeURIComponent(whatsapp), /\/especial-navidad-2026\/$/);
  }
});
