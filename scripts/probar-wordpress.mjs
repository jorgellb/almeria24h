/** Prueba de integración sobre el build de Astro y un WordPress simulado, sin tráfico externo. */
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { readFileSync } from 'node:fs';

async function local(t, atender) {
  const servidor = createServer(atender);
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  t.after(() => servidor.close());
  return 'http://127.0.0.1:' + servidor.address().port;
}

test('WordPress alimenta el Astro compilado sin PostgreSQL', async (t) => {
  const noticia = {
    id: 8, slug: 'ensayo', status: 'publish', categories: [25, 26],
    date_gmt: '2025-01-05T12:00:00', modified_gmt: '2025-02-01T10:00:00',
    title: { rendered: 'Mar y sol &#8212; Mojácar' },
    excerpt: { rendered: '<p>La entradilla … <a href="/">Leer más</a></p>' },
    content: { rendered: '<p>Contenido de la redacción.</p><audio controls src="https://example.org/corte.ogg"></audio>' },
    authors: [{ display_name: 'Firma de prueba' }],
    _embedded: { 'wp:featuredmedia': [{ source_url: 'https://example.org/foto.jpg' }] },
  };
  const principal = { ...noticia, id: 9, slug: 'fijada', title: { rendered: 'Apertura manual' }, date_gmt: '2023-02-01T12:00:00' };
  const ocultas = [
    { ...noticia, slug: 'oculta', status: 'draft' },
    { ...noticia, slug: 'protegida', content: { protected: true } },
    { ...noticia, slug: 'programada', date_gmt: '2099-01-01T00:00:00' },
    { ...noticia, id: 99, slug: 'borrador-relacionado', status: 'draft' },
  ];
  // Solo sale cuando se pide por slug o por id: así no cambian las cuentas de listados y buscador.
  const completa = {
    ...noticia, id: 10, slug: 'completa',
    almanzora: {
      entradilla: 'Entradilla ACF', firma: 'Firma ACF', entrevistado: null, relacionadas: [13, 9, 99, 1234],
      seo: { titulo: 'Título SEO propio', descripcion: 'Descripción SEO', noindex: true },
      fotoCredito: 'EFE / Prueba',
    },
  };
  // Solo se sirve al pedirla por id: si sale en la ficha, es que llegó como relacionada.
  const soloRelacionada = { ...noticia, id: 13, slug: 'solo-relacionada', title: { rendered: 'Solo como relacionada' } };
  // Sin SEO propio: la descripción para Google sale de la entradilla de ACF, si tiene sustancia
  // (60 caracteres o más, fase 6 de SEO del 18-dic); si no, del primer párrafo.
  const ENTRADILLA_LARGA = 'La entradilla de ACF cuenta lo esencial de la noticia en una sola frase completa.';
  const soloAcf = { ...completa, id: 12, slug: 'solo-acf',
    almanzora: { ...completa.almanzora, entradilla: ENTRADILLA_LARGA, seo: { titulo: null, descripcion: null, noindex: false } } };
  // Una noticia de Fiestas: ya no va al bloque «Fiestas & Celebraciones», que es solo de cuadernillos (15-dic).
  const fiesta = { ...noticia, id: 14, slug: 'verbena', categories: [40], title: { rendered: 'Verbena de ensayo' }, date_gmt: '2025-01-06T12:00:00' };
  // Una página de feria con su libro (flipbook) y los PDF de la biblioteca de cms (16-dic).
  const feria = { id: 50, slug: 'feria-de-ensayo-2026', status: 'publish', date_gmt: '2026-11-12T13:43:26', modified_gmt: '2026-11-12T13:43:26',
    title: { rendered: 'Feria de ensayo 2026' }, excerpt: { rendered: '' }, content: { rendered: '' } };
  const LIBRO = Buffer.from('%PDF-1.4\n' + 'x'.repeat(5000) + '\n%%EOF\n');
  const pdfs = new Map([['/wp-content/uploads/2026/11/libro.pdf', LIBRO], ['/wp-content/uploads/2026/09/Hu%C3%A9rcal.pdf', LIBRO]]);
  // Y un audio del texto de una noticia, que la web sirve por /audio/ (bloqueo de LaLiga, 20-dic).
  const CORTE = Buffer.from('ID3' + 'a'.repeat(3000));
  const tipos = new Map([['/wp-content/uploads/2025/01/corte.mp3', 'audio/mpeg'], ['/wp-content/uploads/2025/01/falso.mp3', 'text/html']]);
  pdfs.set('/wp-content/uploads/2025/01/corte.mp3', CORTE).set('/wp-content/uploads/2025/01/falso.mp3', Buffer.from('<html>'));
  const pedidosPdf = []; // Lo que se le pide a la biblioteca de cms, con su rango.
  let menuRoto = true; // Al principio el menú del gestor falla: la cabecera usa el de categorías.
  const lotes = []; // Cada POST de estadísticas que recibe el gestor, aunque responda mal.
  let lotesRotos = false;
  const wp = await local(t, (req, res) => {
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
    res.setHeader('content-type', 'application/json');
    const json = (v) => res.end(JSON.stringify(v));
    if (pathname === '/wp-json/almanzora/v1/estadisticas' && req.method === 'POST') {
      let cuerpo = '';
      req.setEncoding('utf8');
      req.on('data', (trozo) => { cuerpo += trozo; });
      req.on('end', () => {
        lotes.push({ clave: req.headers['x-almanzora-clave'], cuerpo, llegada: Date.now() });
        if (lotesRotos) return res.writeHead(500).end('{}');
        json({ guardados: 1, descartados: 0 });
      });
      return;
    }
    if (pathname === '/wp-json/almanzora/v1/portal') return json({
      ajustes: { director: 'Dirección local', portadaEstilo: 'mosaico', titularNif: 'B99999999', logoAltoEscritorio: '80' },
      videos: [{ titulo: 'Vídeo de ensayo', url: 'https://youtu.be/pruebaLocal' }],
      anuncios: {
        'izq-1': { anunciante: 'Campaña', destino: 'https://cliente.example/', apertura: 'nueva', formato: null, html: '', rotacionMs: 8000, activo: true,
                   medios: [{ tipo: 'image', url: 'https://example.org/cartel.jpg' }, { tipo: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }] },
        'der-1': { anunciante: 'Red', destino: '', apertura: 'auto', formato: null, medios: [], html: '<p><a href="https://red.example/">Red</a></p><script>alert(1)</script>', rotacionMs: 6000, activo: true },
        'centro-2': { anunciante: 'Apagada', destino: '', apertura: 'auto', formato: 'ancho', medios: [{ tipo: 'image', url: 'https://example.org/b.jpg' }], html: '', rotacionMs: 6000, activo: false },
        // Un banner que lleva a una página del periódico (Maraú, 16-dic); «//» es otro sitio y no vale.
        'centro-1': { anunciante: 'Marau 9 aniv', destino: '', apertura: 'auto', formato: 'ancho', html: '', rotacionMs: 6000, activo: true, medios: [],
                      piezas: [{ id: 'pmarau1', tipo: 'image', url: 'https://example.org/marau.jpg', urlMovil: 'https://example.org/marau-movil.jpg', empresa: 'Marau 9 aniv', destino: '/marau-9-aniversario', apertura: 'auto' },
                               { id: 'pfuera1', tipo: 'image', url: 'https://example.org/fuera.jpg', empresa: 'Fuera', destino: '//otro.example/x', apertura: 'auto' }] },
        'izq-2': { anunciante: 'Casa', destino: '/seccion/accidentes-trenes', apertura: 'auto', formato: null, html: '', rotacionMs: 6000, activo: true,
                   medios: [{ tipo: 'image', url: 'https://example.org/casa.jpg' }] },
        // La forma nueva: una ficha por imagen, con su empresa y su enlace, y los campos viejos al lado.
        'centro-5': { anunciante: 'Uno', destino: 'https://uno.example/', apertura: 'auto', formato: 'pequeno', html: '', rotacionMs: 30000, vueltaS: 30, activo: true,
                      visibles: { escritorio: 4, tableta: 9, movil: 'x' },
                      medios: [{ tipo: 'image', url: 'https://example.org/uno.jpg' }, { tipo: 'image', url: 'https://example.org/dos.jpg' }],
                      piezas: [{ id: 'paaaaaa', tipo: 'image', url: 'https://example.org/uno.jpg', empresa: 'Uno', destino: 'https://uno.example/', apertura: 'auto' },
                               { id: 'pbbbbbb', tipo: 'image', url: 'https://example.org/dos.jpg', empresa: 'Dos', destino: '', apertura: 'auto' },
                               { id: 'pcccccc', tipo: 'video', url: 'https://example.org/tres.mp4', poster: 'https://example.org/tres.jpg', empresa: 'Tres', destino: '', apertura: 'auto' }] },
      },
    });
    if (pathname === '/wp-json/almanzora/v1/cuadernillos') return json([
      { id: 1, titulo: 'Feria de ensayo 2026', url: 'https://www.actualidadalmanzora.es/feria-de-ensayo-2026/', tipo: 'Edición especial',
        cta: '', nuevaPestana: true, portada: 'https://example.org/portada-feria.jpg', colecciones: ['2026'], orden: 0 },
      { id: 2, titulo: 'Revista <de> fuera', url: 'https://revista.example/numero-1/', tipo: 'Historia local',
        cta: '', nuevaPestana: false, portada: null, colecciones: [], orden: 1 },
    ]);
    if (pathname === '/wp-json/almanzora/v1/paginas') return json([{ id: feria.id, slug: feria.slug, modificada: '2026-11-12T13:43:26+00:00' }]);
    if (pathname === '/wp-json/wp/v2/pages') return json(q.get('slug') === feria.slug ? [feria] : []);
    if (pathname.startsWith('/wp-content/')) {
      pedidosPdf.push([pathname, req.headers.range ?? null]);
      if (req.headers['accept-encoding'] !== 'identity') return res.writeHead(500).end('el PDF se pide sin comprimir');
      const pdf = pdfs.get(pathname);
      if (!pdf) return res.writeHead(404).end();
      const rango = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
      const tipo = tipos.get(pathname) ?? 'application/pdf';
      if (!rango) return res.writeHead(200, { 'content-type': tipo, 'accept-ranges': 'bytes', 'content-length': pdf.length }).end(pdf);
      const desde = Number(rango[1]);
      const hasta = Math.min(rango[2] ? Number(rango[2]) : pdf.length - 1, pdf.length - 1);
      return res.writeHead(206, { 'content-type': tipo, 'accept-ranges': 'bytes', 'content-length': hasta - desde + 1,
        'content-range': `bytes ${desde}-${hasta}/${pdf.length}` }).end(pdf.subarray(desde, hasta + 1));
    }
    if (pathname === '/wp-json/almanzora/v1/vista-previa/11') {
      if (q.get('firma') !== 'a'.repeat(64)) return res.writeHead(403).end('{}');
      return json({ ...noticia, id: 11, slug: '', status: 'draft', title: { rendered: 'Borrador en preparación' } });
    }
    if (pathname === '/wp-json/almanzora/v1/menu') {
      if (menuRoto) return res.writeHead(500).end('{}');
      return json({ elementos: [
        { titulo: 'Turismo', tipo: 'page', objetoId: 2397, slug: 'turismo', url: '' },
        { titulo: 'Noticias', tipo: 'category', objetoId: 25, slug: 'noticias-cat', url: '' },
        { titulo: 'Fuera', tipo: 'custom', objetoId: 0, slug: null, url: 'https://otro.example/' },
      ] });
    }
    if (pathname.endsWith('/categories')) return json([
      { id: 25, name: 'Noticias', slug: 'noticias-cat', parent: 0, count: 2 },
      { id: 26, name: 'Turismo', slug: 'turismo-cat', parent: 0, count: 2 },
      { id: 34, name: 'Pueblos', slug: 'pueblos-cat', parent: 0, count: 1 },
      { id: 38, name: 'Vera', slug: 'vera', parent: 34, count: 1 },
      { id: 40, name: 'FESTEJOS', slug: 'festejos', parent: 0, count: 1 },
    ]);
    if (pathname.endsWith('/podcast')) return json([
      { ...noticia, meta: { audio_file: 'https://example.org/episodio.mp3', duration: '01:03' },
        download_link: wp + '/podcast-download/8/episodio.mp3' },
      { ...noticia, id: 77, meta: { audio_file: '' } },
    ]);
    if (pathname.endsWith('/posts')) {
      if (q.get('sticky')) return json([principal]);
      if (q.get('slug') === 'vera') return json([{ ...noticia, slug: 'vera' }]);
      if (q.get('offset') === '420') return json([noticia]);
      if (q.get('slug') === 'completa') return json([completa]);
      if (q.get('slug') === 'solo-acf') return json([soloAcf]);
      // Noticia publicada que conserva la marca de papelera de WordPress (dos así en el original).
      if (q.get('slug') === '__trashed-2') return json([{ ...noticia, id: 15, slug: '__trashed-2', title: { rendered: 'Recuperada de la papelera' } }]);
      if (q.get('include')) {
        const todas = [noticia, principal, completa, soloRelacionada, ...ocultas];
        return json(q.get('include').split(',').map(Number).map(id => todas.find(p => p.id === id)).filter(Boolean));
      }
      // La de Fiestas no entra en el buscador: no cambia sus cuentas.
      const filas = [noticia, principal, ...(q.get('search') ? [] : [fiesta]), ...ocultas];
      return json(filas.filter(p => !q.get('slug') || p.slug === q.get('slug')));
    }
    res.writeHead(404).end();
  });

  // Un audio subido a cms: se pide con permiso para que el reproductor pueda medirlo y se oiga.
  noticia.content.rendered += `<audio controls src="${wp}/wp-content/uploads/2025/01/corte.mp3"></audio>`;
  feria.content.rendered = '<div class="wp-block-file almanzora-flipbook"><a href="' + wp + '/wp-content/uploads/2026/11/libro.pdf">Feria de ensayo 2026</a>'
    + '<a href="' + wp + '/wp-content/uploads/2026/11/libro.pdf" class="wp-block-file__button">Abrir el PDF</a></div>'
    + '<div class="wp-block-file almanzora-flipbook"><a href="https://otro.example/fuera.pdf">De fuera</a></div>';
  process.env.WORDPRESS_URL = wp;
  process.env.WORDPRESS_PORTAL = '1';
  process.env.ALMANZORA_CLAVE = 'clave-de-prueba';
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  delete process.env.DATABASE_URL;
  const { handler } = await import('../dist/server/entry.mjs');
  const origen = await local(t, handler);
  const pedir = (ruta) => fetch(origen + ruta, { redirect: 'manual' });
  const html = async (ruta) => {
    const respuesta = await pedir(ruta);
    assert.equal(respuesta.status, 200, ruta);
    const cuerpo = await respuesta.text();
    // Estas páginas son SSR, así que el verificador de HTML estático no las ve.
    if (respuesta.headers.get('content-type')?.includes('text/html')) {
      const politica = respuesta.headers.get('content-security-policy');
      for (const [, atributos, codigo] of cuerpo.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (!codigo.trim() || atributos.includes('application/ld+json')) continue;
        const firma = createHash('sha256').update(codigo.replace(/\r\n?/g, '\n')).digest('base64');
        assert.ok(politica?.includes(firma), 'Falta la firma de un script en ' + ruta);
      }
      // Marcos de vídeo solo sin seguimiento: el saneado del cuerpo y de los anuncios ya quita
      // cualquier otro marco de YouTube, así que la política tampoco lo abre (revisión del 20-dic).
      const marcos = /frame-src([^;]*)/.exec(politica ?? '')?.[1] ?? '';
      assert.match(marcos, /https:\/\/www\.youtube-nocookie\.com/, 'frame-src sin youtube-nocookie en ' + ruta);
      assert.doesNotMatch(marcos, /https:\/\/www\.youtube\.com/, 'frame-src abre www.youtube.com en ' + ruta);
    }
    return cuerpo;
  };

  // El libro de la feria (16-dic): el atajo de cms llega como tarjeta y la web la convierte en el libro.
  // El visor del plugin no servía en Astro: se quedaba en «Preparando cuadernillo…».
  const paginaFeria = await html('/feria-de-ensayo-2026/');
  assert.match(paginaFeria, /<div class="wp-block-file almanzora-flipbook" data-pdf="\/pdf\/2026\/11\/libro\.pdf"><a href="http:\/\/127\.0\.0\.1:\d+\/wp-content\/uploads\/2026\/11\/libro\.pdf"/);
  assert.match(paginaFeria, /<div class="wp-block-file almanzora-flipbook"><a href="https:\/\/otro\.example\/fuera\.pdf"/, 'con el PDF fuera de cms se queda en tarjeta');
  // Con el libro, debajo del título va solo el libro: la portada del cuadernillo no se repite encima (16-dic).
  assert.doesNotMatch(paginaFeria, /<img[^>]+portada-feria\.jpg/, 'la portada sale encima del libro');
  assert.match(paginaFeria, /<meta property="og:image" content="[^"]*portada-feria\.jpg"/, 'al compartir la página sigue saliendo la portada');
  // El visor viaja en un script de la propia web (la política de contenido no deja otros).
  const scripts = await Promise.all([...paginaFeria.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(async ([, atributos, codigo]) => {
    const src = /\bsrc="(\/[^"]+)"/.exec(atributos)?.[1];
    if (!src) return codigo;
    const texto = await (await pedir(src)).text();
    // La portada también monta un libro (22-dic) y lo común va en otro fichero: se miran los que importa.
    const importados = [...texto.matchAll(/(?:from|import)\s*["'](\.\/[^"']+)["']/g)].map(([, r]) => new URL(r, 'http://x' + src).pathname);
    return texto + (await Promise.all(importados.map(async (r) => (await pedir(r)).text()))).join('\n');
  }));
  assert.ok(scripts.some((codigo) => codigo.includes('almanzora-flipbook')), 'la página no lleva el visor del libro');
  // page-flip mete su hoja en un <style>: sin su firma en la política, el libro no dobla la hoja.
  const hojaPageFlip = readFileSync(new URL('../node_modules/page-flip/src/Style/stPageFlip.css', import.meta.url), 'utf8');
  const firmaHoja = 'sha256-' + createHash('sha256').update(hojaPageFlip, 'utf8').digest('base64');
  const politicaFeria = (await pedir('/feria-de-ensayo-2026/')).headers.get('content-security-policy') ?? '';
  for (const firma of [firmaHoja, 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=']) { // la hoja, y el <style> aún vacío
    assert.match(politicaFeria, new RegExp(`style-src[^;]*'${firma.replace(/[+/]/g, '\\$&')}'`));
  }
  // El PDF, por la propia web y a trozos: así el visor no baja entero uno de 50 MB.
  const entero = await pedir('/pdf/2026/11/libro.pdf');
  assert.equal(entero.status, 200);
  assert.equal(entero.headers.get('content-type'), 'application/pdf');
  assert.equal(entero.headers.get('accept-ranges'), 'bytes');
  assert.equal(entero.headers.get('content-length'), String(LIBRO.length));
  assert.ok(Buffer.from(await entero.arrayBuffer()).equals(LIBRO), 'el PDF llega entero y sin tocar');
  const trozo = await fetch(origen + '/pdf/2026/11/libro.pdf', { headers: { range: 'bytes=0-7' } });
  assert.equal(trozo.status, 206);
  assert.equal(trozo.headers.get('content-range'), `bytes 0-7/${LIBRO.length}`);
  assert.equal(await trozo.text(), '%PDF-1.4');
  // Solo el PDF entero va a las cachés compartidas: un trozo guardado ahí podría servirse como si fuera el fichero.
  assert.equal(entero.headers.get('cache-control'), 'public, max-age=3600, s-maxage=86400, no-transform');
  assert.equal(trozo.headers.get('cache-control'), 'private, max-age=3600, no-transform');
  // Sin comprimir por el camino: el Traefik de Coolify lo comprimía, perdía Accept-Ranges y el visor
  // se bajaba el PDF entero (visto en almerianoticias24h.es el 16-dic). Con Content-Encoding no lo toca.
  for (const r of [entero, trozo]) assert.equal(r.headers.get('content-encoding'), 'identity');
  assert.equal((await pedir('/pdf/2026/09/Hu%C3%A9rcal.pdf')).status, 200, 'un nombre con tilde');
  // Solo PDF de la biblioteca de cms: ni otros ficheros ni carpetas de más.
  pedidosPdf.length = 0;
  for (const ruta of ['/pdf/2026/11/x.php', '/pdf/2026/11/..%2F..%2Fwp-config.pdf', '/pdf/2026/11/a/libro.pdf', '/pdf/', '/pdf/2026/11/libro.pdf/x']) {
    assert.equal((await pedir(ruta)).status, 404, ruta);
  }
  assert.deepEqual(pedidosPdf, [], 'una dirección que no es de un PDF de la biblioteca no llega a cms');
  assert.equal((await pedir('/pdf/2026/11/no-existe.pdf')).status, 404);

  // Los audios del texto de las noticias, por la propia web y a trozos, como los PDF (20-dic):
  // con cms inalcanzable desde fuera (bloqueo de LaLiga) siguen sonando.
  const corte = await pedir('/audio/2025/01/corte.mp3');
  assert.equal(corte.status, 200);
  assert.equal(corte.headers.get('content-type'), 'audio/mpeg');
  assert.equal(corte.headers.get('accept-ranges'), 'bytes');
  assert.equal(corte.headers.get('content-encoding'), 'identity');
  assert.equal(corte.headers.get('cache-control'), 'public, max-age=3600, s-maxage=86400, no-transform');
  assert.ok(Buffer.from(await corte.arrayBuffer()).equals(CORTE), 'el audio llega entero y sin tocar');
  const trozoCorte = await fetch(origen + '/audio/2025/01/corte.mp3', { headers: { range: 'bytes=0-2' } });
  assert.equal(trozoCorte.status, 206);
  assert.equal(trozoCorte.headers.get('content-range'), `bytes 0-2/${CORTE.length}`);
  assert.equal(await trozoCorte.text(), 'ID3');
  pedidosPdf.length = 0;
  for (const ruta of ['/audio/2025/01/x.php', '/audio/2025/01/..%2F..%2Fwp-config.mp3', '/audio/2025/01/a/corte.mp3', '/audio/', '/audio/2026/11/libro.pdf']) {
    assert.equal((await pedir(ruta)).status, 404, ruta);
  }
  assert.deepEqual(pedidosPdf, [], 'una dirección que no es de un audio de la biblioteca no llega a cms');
  assert.equal((await pedir('/audio/2025/01/falso.mp3')).status, 404, 'lo que cms no sirve como audio no se sirve');
  assert.equal((await pedir('/audio/2025/01/no-existe.mp3')).status, 404);

  const portada = await html('/');
  assert.match(portada, /Apertura manual · Últimas noticias/);
  assert.match(portada, /Dirección local/);
  assert.match(portada, /pruebaLocal/);
  // Velocidad en móvil (20-dic): lo que mide el LCP baja con prioridad alta desde la cabecera.
  const precargas = (pagina) => [...pagina.matchAll(/<link rel="preload" as="image"[^>]*>/g)].map(([e]) => e);
  assert.ok(precargas(portada).some((e) => /fetchPriority="high"/i.test(e) && !/\/img\/logo\//.test(e)),
    'la foto de apertura no se precarga con prioridad alta:\n' + precargas(portada).join('\n'));
  assert.ok(precargas(await html('/tiempo')).some((e) => /href="\/mapas\/levante-relieve\.webp"/.test(e) && /fetchpriority="high"/i.test(e)),
    'el relieve del mapa del tiempo no se precarga con prioridad alta');
  assert.match(await html('/legal/aviso-legal'), /B99999999/);
  assert.match(await html('/api/estilos.css'), /--logo-alto-escritorio:80px/);
  assert.doesNotMatch(portada, /La entradilla … Leer más/);
  // Comercial Vera es fijo y va dentro de la apertura (Jorge, 21-dic, 23:25): en «Contraste», entre
  // las dos noticias grandes y las cuatro pequeñas; en los demás estilos —como aquí—, detrás de la
  // apertura. Siempre antes del bloque de noticias, de la radio y de las secciones.
  const [radio, escaparate, fiestasEn, bloque] = ['data-radio-maqueta', 'aria-label="Publicidad: Comercial Vera"', 'Reportajes fotográficos', 'data-bloque-noticias'].map((texto) => portada.indexOf(texto));
  assert.ok(escaparate > -1 && radio > escaparate, 'Comercial Vera, arriba: antes de la radio');
  assert.ok(bloque === -1 || bloque > escaparate, 'y antes del bloque de noticias');
  assert.equal(portada.split('aria-label="Publicidad: Comercial Vera"').length, 2, 'una sola vez');
  assert.ok(fiestasEn > escaparate, 'y antes de los bloques de sección');
  // «Fiestas & Celebraciones» enseña solo los cuadernillos del gestor, en su orden y con su portada (15-dic).
  const inicioFiestas = portada.indexOf('Reportajes fotográficos');
  assert.ok(inicioFiestas > -1, 'falta el bloque de Fiestas');
  const fiestas = portada.slice(inicioFiestas, portada.indexOf('</section>', inicioFiestas));
  assert.ok(fiestas.indexOf('Feria de ensayo 2026') > -1 && fiestas.indexOf('Feria de ensayo 2026') < fiestas.indexOf('Revista &lt;de&gt; fuera'), 'los dos cuadernillos, en su orden');
  assert.match(fiestas, /<a[^>]+href="\/feria-de-ensayo-2026\/"[^>]*target="_blank"/, 'lo del propio periódico, en relativo y en otra pestaña si lo pide');
  assert.match(fiestas, /href="https:\/\/revista\.example\/numero-1\/"/);
  assert.match(fiestas, /portada-feria\.jpg/);
  assert.match(fiestas, /Edición especial/);
  assert.match(fiestas, /href="\/fiestas-celebraciones-levante-almeriense\/"/, '«Ver todo» lleva a la página de los cuadernillos');
  assert.doesNotMatch(fiestas, /Verbena de ensayo|\/seccion\/fiestas/);
  assert.match(portada, /Verbena de ensayo/, 'la noticia de Fiestas sale en la portada como las demás');
  assert.match(portada, /href="\/seccion\/noticias"/); // con el menú roto: respaldo desde las categorías
  menuRoto = false;
  const conMenu = await html('/ensayo/');
  // En el cuerpo: en <head>, la miga de pan de los datos estructurados ya nombra la sección de la noticia.
  const cuerpoConMenu = conMenu.slice(conMenu.indexOf('<body'));
  assert.ok(cuerpoConMenu.indexOf('/seccion/turismo') < cuerpoConMenu.indexOf('/seccion/noticias'), 'orden del menú del gestor');
  assert.match(conMenu.slice(0, conMenu.indexOf('</head>')), /"@type":"BreadcrumbList"/, 'la miga de pan, en la cabecera');
  assert.doesNotMatch(conMenu, /otro\.example/);
  // Pasado el minuto, si el gestor falla se sigue usando el último menú bueno.
  menuRoto = true;
  const reloj = Date.now;
  Date.now = () => reloj() + 61_000;
  try {
    const menuViejo = await html('/ensayo/');
    const cuerpoViejo = menuViejo.slice(menuViejo.indexOf('<body'));
    const [turismo, seccionNoticias] = ['/seccion/turismo', '/seccion/noticias'].map((r) => cuerpoViejo.indexOf(r));
    assert.ok(turismo > -1 && turismo < seccionNoticias, 'el último menú bueno del gestor tras un fallo');
  } finally {
    Date.now = reloj;
    menuRoto = false;
  }
  assert.match(conMenu, /AGENDA/);
  assert.equal((await pedir('/admin')).headers.get('location'), wp + '/wp-admin/');
  assert.equal((await pedir('/api/admin/entradas')).status, 404);
  assert.equal((await pedir('/entrada/ensayo')).headers.get('location'), '/ensayo/');
  assert.equal((await pedir('/turismo-cat/')).headers.get('location'), '/seccion/turismo');
  assert.equal((await pedir('/pueblos-cat/vera/')).headers.get('location'), '/seccion/vera');
  // Las fichas de municipio llevan a la sección del municipio (plan SEO, fase 2).
  assert.equal((await pedir('/vera/')).headers.get('location'), '/seccion/vera');
  assert.equal((await pedir('/mojacar')).headers.get('location'), '/seccion/mojacar');
  // Y una noticia publicada dos veces, a la copia que se queda.
  assert.equal((await pedir('/pedro-zamora-no-es-el-alcalde-idoneo-para-garrucha/')).headers.get('location'),
    '/pedro-zamora-no-es-el-alcalde-idoneo-para-garrucha-2/');

  // Plan SEO (18-dic): una sola dirección por sección y páginas del archivo que se pueden seguir.
  assert.equal((await pedir('/seccion/noticias/')).headers.get('location'), '/seccion/noticias');
  assert.equal((await pedir('/seccion/noticias/?pagina=2')).headers.get('location'), '/seccion/noticias?pagina=2');
  assert.equal((await pedir('/agenda/')).headers.get('location'), '/agenda');
  for (const mala of ['1', '0', 'dos']) {
    const respuesta = await pedir('/seccion/noticias?pagina=' + mala);
    assert.equal(respuesta.status, 301, 'pagina=' + mala);
    assert.equal(respuesta.headers.get('location'), '/seccion/noticias', 'pagina=' + mala);
  }
  const archivo2 = await html('/seccion/noticias?pagina=2');
  assert.match(archivo2, /<link rel="canonical" href="[^"]*\/seccion\/noticias\?pagina=2"/, 'cada página, canónica de sí misma');
  assert.match(archivo2, /<title>[^<]*página 2/);
  assert.match(archivo2, /href="\/seccion\/noticias" rel="prev"/);
  assert.match(archivo2, /href="\/ensayo\/"/, 'la lista del archivo enlaza a sus noticias');
  assert.match(archivo2, /"@type":"BreadcrumbList"/);
  assert.match(await html('/seccion/noticias'), /<link rel="canonical" href="[^"]*\/seccion\/noticias"/);

  const articulo = await html('/ensayo/');
  assert.match(articulo, /<meta name="robots" content="max-image-preview:large"/);
  assert.match(articulo, /"@type":"NewsArticle"[^<]*"mainEntityOfPage"/);
  assert.match(articulo, /"@type":"NewsMediaOrganization"[^<]*"logo"/);
  assert.match(articulo, /<h1[^>]*>[\s\S]*?Mar y sol — Mojácar/);
  assert.match(articulo, /Firma de prueba/);
  assert.match(articulo, /https:\/\/example.org\/foto.jpg/);
  assert.match(articulo, /<audio[^>]+corte\.ogg/);
  // Sin permiso, el reproductor no oye los audios de cms (otro dominio) y no suena nada (15-dic).
  const audios = [...articulo.matchAll(/<audio\b[^>]*>/g)].map((m) => m[0]);
  const conPermiso = (fragmento) => audios.find((a) => a.includes(fragmento))?.includes('crossorigin="anonymous"');
  // El audio de cms, por la dirección propia: suena aunque cms no se alcance desde fuera (20-dic).
  assert.equal(conPermiso('/audio/2025/01/corte.mp3'), true, 'el audio de cms, por /audio/');
  assert.ok(!audios.some((a) => a.includes('/wp-content/uploads/')), 'ningún audio apunta a cms');
  assert.equal(conPermiso('/podcast-download/8/'), true, 'el informativo del día');
  assert.equal(conPermiso('https://example.org/corte.ogg'), false, 'un audio de otro sitio no se toca: sin su permiso no cargaría');
  assert.match(articulo, /rel="canonical" href="https?:\/\/[^/]+\/ensayo\/"/);
  const completaHtml = await html('/completa/');
  assert.match(completaHtml, /<title>Título SEO propio<\/title>/);
  assert.match(completaHtml, /<meta name="description" content="Descripción SEO"/);
  assert.match(completaHtml, /<meta name="robots" content="noindex, follow"/);
  assert.match(completaHtml, /Firma ACF/);
  // El crédito de la foto (Medios → Crédito) sale junto a ella.
  assert.ok(completaHtml.includes('Foto: EFE / Prueba'), 'falta el crédito de la foto');
  assert.ok(!articulo.includes('Foto: '), 'sin crédito no se pinta «Foto:»');
  assert.doesNotMatch(completaHtml, /Firma de prueba/);
  // La ficha no pinta la entradilla (repite el primer párrafo); se usa como descripción.
  assert.ok((await html('/solo-acf/')).includes(`<meta name="description" content="${ENTRADILLA_LARGA}"`), 'la descripción es la entradilla');
  assert.match(completaHtml, /href="\/solo-relacionada\/"/);
  assert.doesNotMatch(completaHtml, /borrador-relacionado/);
  for (const p of ocultas) assert.equal((await pedir('/' + p.slug + '/')).status, 404, p.slug);
  assert.equal((await pedir('/no-existe/')).status, 404);
  // Una noticia recuperada de la papelera conserva «__trashed-N» como dirección y se abre (17-dic).
  assert.match(await html('/__trashed-2/'), /Recuperada de la papelera/);
  const noticias = JSON.parse(await html('/api/seccion/noticias.json?desde=420'));
  assert.equal(noticias.piezas.length, 1);
  assert.equal(noticias.piezas[0].href, '/ensayo/');
  const busqueda = JSON.parse(await html('/api/buscar.json?q=mojacar'));
  assert.equal(busqueda.resultados.length, 2);
  assert.equal(busqueda.resultados[0].seccion, 'Turismo');
  const podcast = JSON.parse(await html('/api/podcast/recientes.json'));
  assert.equal(podcast.total, 1);
  assert.equal(podcast.episodios[0].duracionS, 63);
  // La descarga pasa por el gestor, que la cuenta (Seriously Simple Stats) y entrega el MP3.
  assert.equal((await pedir(podcast.episodios[0].audio)).headers.get('location'), wp + '/podcast-download/8/episodio.mp3');
  assert.equal((await pedir('/entrada/titulo-viejo-aa8')).headers.get('location'), '/titulo-viejo-aa8/');
  assert.equal((await pedir('/titulo-viejo-aa8/')).headers.get('location'), '/ensayo/');
  assert.equal((await pedir('/nada-aa999/')).status, 404);
  /*
    Un fichero de _astro que no está no se guarda en Cloudflare: durante el relevo
    de contenedores, el viejo contestaba 404 a los ficheros del nuevo y el borde
    se quedaba ese 404 unos minutos, con la web sin estilos (19-dic).
  */
  const sinFichero = await pedir('/_astro/Layout.noexiste.css');
  assert.equal(sinFichero.status, 404);
  assert.match(sinFichero.headers.get('cache-control') ?? '', /no-store/);
  const previa = await pedir('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'a'.repeat(64));
  assert.equal(previa.status, 200);
  assert.match(previa.headers.get('cache-control'), /no-store/);
  const cuerpoPrevia = await previa.text();
  assert.match(cuerpoPrevia, /Borrador en preparación/);
  assert.match(cuerpoPrevia, /<meta name="robots" content="noindex/);
  assert.equal((await pedir('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'b'.repeat(64))).status, 404);
  assert.equal((await pedir('/__vista-previa/')).status, 404);
  assert.equal((await pedir('/__vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'a'.repeat(64))).status, 404);
  process.env.SIN_INDEXAR = '1';
  assert.equal((await pedir('/')).headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await pedir('/entrada/ensayo')).headers.get('x-robots-tag'), 'noindex, nofollow');
  delete process.env.SIN_INDEXAR;
  assert.equal((await pedir('/')).headers.get('x-robots-tag'), null);
  const { slots } = JSON.parse(await html('/api/ads.json'));
  assert.equal(slots[0].media[0].url, 'https://example.org/cartel.jpg');
  const por = Object.fromEntries(slots.map(s => [s.id, s]));
  assert.deepEqual([por['izq-1'].destino, por['izq-1'].rotationMs, por['izq-1'].media.map(m => m.type)], ['nueva', 8000, ['image', 'youtube']]);
  // El código de un hueco pasa por la lista blanca de las noticias (auditoría del 18-dic, hallazgo 20).
  assert.match(por['der-1'].html, /<a href="https:\/\/red\.example\/"[^>]*>Red<\/a>/);
  assert.doesNotMatch(por['der-1'].html, /script|alert/);
  assert.equal(por['centro-2'].active, false);
  assert.equal(por['centro-2'].formato, 'ancho');
  const c5 = por['centro-5'];
  assert.equal(c5.href, undefined);
  assert.deepEqual(c5.media.map(m => [m.id, m.href, m.advertiser]), [['paaaaaa', 'https://uno.example/', 'Uno'], ['pbbbbbb', undefined, 'Dos'], ['pcccccc', undefined, 'Tres']]);
  assert.deepEqual(c5.media.map(m => [m.type, m.poster]), [['image', undefined], ['image', undefined], ['video', 'https://example.org/tres.jpg']], 'el vídeo conserva su portada');
  assert.equal(c5.marquesinaS, 30);
  assert.equal(c5.advertiser, 'Uno');
  assert.equal(por['izq-1'].href, 'https://cliente.example/'); // la forma vieja sigue igual
  assert.deepEqual(por['centro-1'].media.map(m => [m.id, m.href]), [['pmarau1', '/marau-9-aniversario'], ['pfuera1', undefined]], 'el banner de Maraú lleva a su página');
  assert.equal(por['izq-2'].href, '/seccion/accidentes-trenes');
  // Publicidad por aparato (19-dic): la imagen de móvil de los anchos y cuántas se ven en los pequeños, acotadas.
  assert.deepEqual(por['centro-1'].media.map(m => m.urlMovil), ['https://example.org/marau-movil.jpg', undefined]);
  assert.deepEqual(c5.visibles, { escritorio: 4, tableta: 4, movil: 1 });
  assert.equal(por['centro-1'].visibles, undefined);
  assert.match(await html('/rss.xml'), /\/ensayo\//);
  const mapa = await html('/sitemap.xml');
  assert.match(mapa, /\/ensayo\//);
  assert.match(mapa, /<loc>[^<]*\/agenda<\/loc>/);
  assert.doesNotMatch(mapa, /<loc>[^<]*\/seccion\/[^<]*<\/loc>\s*<lastmod>/, 'las secciones, sin una fecha inventada');
  assert.doesNotMatch(mapa, /\/(oculta|protegida|programada)\//);

  // Estadísticas: van al gestor en lotes, con la clave y sin IP ni navegador.
  const navegador = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' };
  // Como llega en producción: por el proxy (Host del dominio y X-Forwarded-Proto https) y como
  // sendBeacon de un navegador sin Sec-Fetch-Site (texto plano y con Origin), que es lo que Astro
  // comprueba en los POST de formulario. El build de prueba no tiene SITE_URL: su dominio es localhost.
  const comoProxy = (anfitrion) => ({ host: anfitrion, 'x-forwarded-proto': 'https', origin: 'https://' + anfitrion });
  // Con http.request y no fetch: fetch pone el Host de la dirección y no deja simular el del proxy.
  const enviar = (cuerpo, cabeceras = navegador, anfitrion = 'localhost') => new Promise((resolver, fallar) => {
    const texto = JSON.stringify(cuerpo);
    const peticion = request(origen + '/api/stats/registro', { method: 'POST', headers: { ...comoProxy(anfitrion),
      'content-type': 'text/plain;charset=UTF-8', 'content-length': Buffer.byteLength(texto), ...cabeceras } }, (respuesta) => {
      respuesta.resume();
      respuesta.on('end', () => resolver({ status: respuesta.statusCode }));
    });
    peticion.on('error', fallar);
    peticion.end(texto);
  });
  const robot = { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' };
  // La web también se sirve en www: ahí tampoco se rechaza (el robot no cuenta, así que no cambia los lotes).
  assert.equal((await enviar({ s: 'bot-www', r: '/ensayo/' }, robot, 'www.localhost')).status, 204, 'un envío desde www no se rechaza');
  const esperarA = async (condicion, ms = 5000) => { const hasta = Date.now() + ms; while (!condicion() && Date.now() < hasta) await new Promise(r => setTimeout(r, 100)); };
  assert.match(await html('/ensayo/'), /\/api\/stats\/registro/); // la analítica se pinta en modo WordPress
  assert.doesNotMatch(await html('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'a'.repeat(64)), /\/api\/stats\/registro/);
  assert.equal((await enviar({ s: 'ses-1', r: '/ensayo/', ti: 'Mar y sol', rf: 'https://www.google.com/' })).status, 204);
  await enviar({ t: 'salida', s: 'ses-1', r: '/ensayo/', sec: 42, p: 80 });
  await enviar({ t: 'anuncios', s: 'ses-1', r: '/ensayo/', a: [{ slot: 'izq-1', anunciante: 'Campaña', impresiones: 1 }, { slot: 'izq-1', impresiones: 5 }, { slot: 'falso-1', impresiones: 1 },
    { slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 }, { slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 },
    { slot: 'centro-5', pieza: 'NO VALE', impresiones: 1 }, { slot: 'izq-2', impresiones: 1, vistasEmpresa: 1 },
    { slot: 'escaparate', pieza: 'comercialvera50', impresiones: 1, clics: 2, vistasEmpresa: 1 }] });
  await enviar({ s: 'bot-1', r: '/ensayo/' }, robot);
  // Un lote a medias espera diez segundos a que se le junte más (LOTE_A_MEDIAS_MS).
  await esperarA(() => lotes.length > 0, 14_000);
  assert.equal(lotes.length, 1, 'un solo lote para los tres sucesos');
  assert.equal(lotes[0].clave, 'clave-de-prueba');
  const { sucesos } = JSON.parse(lotes[0].cuerpo);
  assert.deepEqual(sucesos.map(s => s.t), ['vista', 'salida', 'anuncios']);
  assert.match(sucesos[0].huella, /^[a-f0-9]{64}$/);
  assert.equal(sucesos[0].referenteTipo, 'Buscador');
  assert.deepEqual([sucesos[1].segundos, sucesos[1].profundidad], [42, 80]);
  // Solo huecos que existen, sin repetir y sin el anunciante, que el gestor toma de la campaña.
  // Con imagen: id válido, una vez cada hueco|imagen, y vistasEmpresa solo si hay imagen.
  assert.deepEqual(sucesos[2].a, [{ slot: 'izq-1', impresiones: 1, clics: 0 },
    { slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 }, { slot: 'izq-2', impresiones: 1, clics: 0 },
    // El escaparate de la portada no es un hueco de la pantalla de Publicidad, pero cuenta igual (16-dic).
    { slot: 'escaparate', pieza: 'comercialvera50', impresiones: 1, clics: 2, vistasEmpresa: 1 }]);
  assert.doesNotMatch(lotes[0].cuerpo, /Chrome\/140|Mozilla|127\.0\.0\.1|::1/);
  // Con cms caído, el lector no espera, el lote no se reintenta y la cola no se atasca.
  lotesRotos = true;
  const antes = Date.now();
  assert.equal((await enviar({ s: 'ses-2', r: '/ensayo/' })).status, 204);
  assert.ok(Date.now() - antes < 1000);
  await esperarA(() => lotes.length === 2, 14_000);
  lotesRotos = false;
  await enviar({ s: 'ses-3', r: '/ensayo/' });
  await esperarA(() => lotes.length === 3, 14_000);
  assert.deepEqual(JSON.parse(lotes[2].cuerpo).sucesos.map(s => s.sesion), ['ses-3'], 'un lote fallido no se reintenta');
  // Tras un fallo se espera más que el ritmo normal, para no cargar a un gestor que va mal.
  assert.ok(lotes[2].llegada - lotes[1].llegada >= 3500, `tras un fallo solo esperó ${lotes[2].llegada - lotes[1].llegada} ms`);

  // Sucesos grandes: los lotes se cortan por tamaño, muy por debajo del tope del gestor, y nada se pierde.
  const largo = (n) => '€'.repeat(n);
  for (let i = 0; i < 90; i++) {
    await enviar({ s: `grande-${i}`, r: '/' + largo(299), ti: largo(300), se: largo(60), us: largo(80), um: largo(80), uc: largo(80) });
  }
  const grandes = () => lotes.slice(3).flatMap(l => JSON.parse(l.cuerpo).sucesos).filter(x => x.sesion.startsWith('grande-')).length;
  await esperarA(() => grandes() === 90, 40_000);
  assert.equal(grandes(), 90);
  assert.ok(lotes.length >= 5, 'más de un lote');
  for (const l of lotes.slice(3)) assert.ok(Buffer.byteLength(l.cuerpo) <= 200_000, `lote de ${Buffer.byteLength(l.cuerpo)} bytes`);
  for (let i = 4; i < lotes.length; i++) assert.ok(lotes[i].llegada - lotes[i - 1].llegada >= 1900, 'un lote cada dos segundos como mucho');
});
