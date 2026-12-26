/**
 * Prueba de humo del frente (Astro leyendo del gestor). Solo lee, salvo lo que
 * cada prueba apunta en el gestor y borra al terminar (visitas, un mensaje).
 *
 *   FRENTE   web de Astro (por defecto la pública)
 *   CMS      gestor WordPress (por defecto https://cms.actualidadalmanzora.es)
 *   CMS_IP, CMS_PUERTO  entrada al gestor por un túnel SSH (ver probar-cms.mjs): su API va
 *            detrás de Cloudflare Access
 *   CMS_CLAVE  la clave de la web: desde el 18-dic el candado la pide a lo que entra por el
 *            túnel. Cómo tomarla sin mostrarla, en probar-cms.mjs
 *   CMS_SSH  servidor por SSH con el wp-cli del gestor (estadísticas y
 *            mensajes); sin él se saltan esas pruebas
 *   POSTGRES_SSH  servidor con la base Postgres antigua (rutas -aa); galeon
 *            mientras exista
 *
 *   CMS_IP=127.0.0.1 CMS_PUERTO=8443 CMS_SSH=almanzora CMS_CLAVE=… node --test scripts/probar-frente.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { request } from 'node:https';
import test from 'node:test';

const FRENTE = (process.env.FRENTE ?? 'https://www.actualidadalmanzora.es').replace(/\/+$/, '');
const CMS = (process.env.CMS ?? 'https://cms.actualidadalmanzora.es').replace(/\/+$/, '');
const IP = process.env.CMS_IP;
const PUERTO = process.env.CMS_PUERTO;
const CLAVE = process.env.CMS_CLAVE;
const PUBLICA = new URL(FRENTE).hostname === 'www.actualidadalmanzora.es';
const SSH = process.env.CMS_SSH;
const SSH_POSTGRES = process.env.POSTGRES_SSH;

/** Una petición sin seguir redirecciones. Con `soloCabeceras` no se baja el cuerpo. */
function pedir(url, cabeceras = {}, { soloCabeceras = false } = {}) {
  const destino = new URL(url);
  const forzar = IP && destino.hostname === new URL(CMS).hostname;
  return new Promise((resolver, rechazar) => {
    const peticion = request(destino, {
      ...(forzar && PUERTO ? { port: PUERTO } : {}),
      headers: { host: destino.host, 'user-agent': 'probar-frente',
        // La clave, solo al gestor: a la web pública no se le manda.
        ...(forzar && CLAVE ? { 'x-almanzora-clave': CLAVE } : {}), ...cabeceras },
      timeout: 30_000,
      lookup: forzar ? (_h, o, listo) => (o?.all ? listo(null, [{ address: IP, family: 4 }]) : listo(null, IP, 4)) : undefined,
    }, (respuesta) => {
      if (soloCabeceras) {
        respuesta.destroy();
        return resolver({ status: respuesta.statusCode, headers: respuesta.headers, cuerpo: '' });
      }
      let cuerpo = '';
      respuesta.setEncoding('utf8');
      respuesta.on('data', (trozo) => { cuerpo += trozo; });
      respuesta.on('end', () => resolver({ status: respuesta.statusCode, headers: respuesta.headers, cuerpo }));
    });
    peticion.on('timeout', () => peticion.destroy(new Error('Sin respuesta de ' + url)));
    peticion.on('error', rechazar);
    peticion.end();
  });
}

/** Sigue las redirecciones (como mucho cinco) y devuelve la última respuesta y su URL. */
async function seguir(url) {
  let actual = url;
  for (let i = 0; i < 5; i++) {
    const r = await pedir(actual);
    if (![301, 302, 307, 308].includes(r.status)) return { ...r, url: actual };
    actual = new URL(r.headers.location, actual).href;
  }
  throw new Error('Demasiadas redirecciones desde ' + url);
}

const json = async (url) => JSON.parse((await pedir(url)).cuerpo);

test('la portada sale con el menú, y solo la web pública se deja indexar', async () => {
  const r = await pedir(FRENTE + '/');
  assert.equal(r.status, 200);
  // Desde el día D (17-dic-2026) la web pública va sin SIN_INDEXAR; cualquier otro nombre es un ensayo.
  assert.equal(r.headers['x-robots-tag'], PUBLICA ? undefined : 'noindex, nofollow');
  assert.match(r.cuerpo, /\/seccion\/noticias/);
});

test('Cloudflare puede guardar un minuto la portada y las noticias, y nunca una descarga ni la búsqueda', async () => {
  // La regla de caché de Cloudflare respeta estas cabeceras: sin s-maxage, cada lector llega al servidor.
  const [ultima] = await json(CMS + '/wp-json/wp/v2/posts?per_page=1&_fields=slug');
  for (const ruta of ['/', `/${ultima.slug}/`, '/seccion/noticias']) {
    assert.match(String((await pedir(FRENTE + ruta)).headers['cache-control']), /\bs-maxage=60\b/, ruta);
  }
  const [episodio] = await json(CMS + '/wp-json/wp/v2/podcast?per_page=1&_fields=id,slug');
  // Sin seguir la redirección: la escucha la cuenta el gestor, no la web.
  const descarga = await pedir(`${FRENTE}/podcast-download/${episodio.id}/${episodio.slug}.mp3`);
  assert.doesNotMatch(String(descarga.headers['cache-control']), /s-maxage|max-age=[1-9]/);
  assert.notEqual(descarga.headers['cf-cache-status'], 'HIT');
  assert.equal((await pedir(FRENTE + '/api/buscar.json?q=vera')).headers['cache-control'], 'no-store');
});

test('sin la ficha anti-robots de Cloudflare, ningún formulario entra (17-dic)', { skip: !PUBLICA }, async () => {
  // Datos buenos en todo menos en la ficha: lo que para es Turnstile, no la validación.
  const formularios = [
    ['/api/contacto', { intencion: 'redaccion', nombre: 'Prueba sin ficha', email: 'nadie@example.org', mensaje: 'Esto no debe guardarse nunca.' }],
    ['/api/asistente', { tipo: 'entrada', slug: 'prueba', accion: 'facil' }],
  ];
  for (const [ruta, datos] of formularios) {
    for (const ficha of [undefined, 'XXXX.DUMMY.TOKEN.XXXX']) {
      const r = await fetch(FRENTE + ruta, {
        method: 'POST',
        headers: { origin: FRENTE, 'content-type': 'application/json', 'user-agent': 'probar-frente' },
        body: JSON.stringify(ficha ? { ...datos, 'cf-turnstile-response': ficha } : datos),
      });
      const cuerpo = await r.json();
      assert.equal(r.status, 403, `${ruta} ${ficha ? 'con ficha inventada' : 'sin ficha'}: ${JSON.stringify(cuerpo)}`);
      assert.match(cuerpo.error, /robot/);
    }
  }
});

test('la portada lleva el escaparate de Comercial Vera con sus dos imágenes (16-dic)', async () => {
  const { cuerpo } = await pedir(FRENTE + '/');
  assert.match(cuerpo, /aria-label="Publicidad: Comercial Vera"/);
  for (const ruta of ['/img/comercial-vera/documental.jpg', '/img/comercial-vera/logo-50-aniversario.jpg']) {
    assert.ok(cuerpo.includes(`src="${ruta}"`), ruta);
    const r = await pedir(FRENTE + ruta, {}, { soloCabeceras: true });
    assert.equal(r.status, 200, ruta);
    assert.match(r.headers['content-type'], /^image\/jpeg/, ruta);
  }
});

test('la última noticia del gestor se abre en el frente', async () => {
  const [ultima] = await json(CMS + '/wp-json/wp/v2/posts?per_page=1&_fields=slug,title');
  const r = await pedir(`${FRENTE}/${ultima.slug}/`);
  assert.equal(r.status, 200, ultima.slug);
  // Una palabra larga del título basta: las entidades y comillas cambian de forma.
  const palabra = ultima.title.rendered.replace(/<[^>]+>|&[^;]+;/g, ' ').split(/\s+/)
    .find((p) => /^[\p{L}]{5,}$/u.test(p));
  assert.ok(palabra && r.cuerpo.includes(palabra), 'el título de ' + ultima.slug);
});

test('una dirección -aa de la época Postgres acaba en la noticia actual', { skip: !SSH_POSTGRES }, async () => {
  // Solo lectura en la base antigua: unas cuantas direcciones «/entrada/<x>-aa<id>».
  // La consulta va por la entrada estándar: así no hay comillas anidadas entre ssh, docker y sh.
  const salida = execFileSync('ssh', [SSH_POSTGRES, `docker exec -i vodcs07vf0l4suoriusvgjis sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'`], {
    encoding: 'utf8', input: "select slug from entradas where slug ~ '-aa[0-9]+$' order by random() limit 5;",
  });
  const candidatas = salida.split('\n').filter(Boolean);
  const ids = candidatas.map((s) => /-aa(\d+)$/.exec(s)[1]);
  const vivas = await json(`${CMS}/wp-json/wp/v2/posts?include=${ids.join(',')}&_fields=id,slug&per_page=5`);
  const viva = vivas[0];
  assert.ok(viva, 'alguna de las cinco sigue publicada en el gestor');
  const antigua = candidatas.find((s) => s.endsWith('-aa' + viva.id));
  const final = await seguir(`${FRENTE}/entrada/${antigua}`);
  assert.equal(final.status, 200);
  assert.equal(new URL(final.url).pathname, `/${viva.slug}/`);
});

test('la descarga del último informativo pasa por el gestor', async () => {
  const [ep] = await json(CMS + '/wp-json/wp/v2/podcast?per_page=1&_fields=id,slug,meta,download_link');
  const r = await pedir(`${FRENTE}/podcast-download/${ep.id}/${ep.slug}.mp3`);
  assert.equal(r.status, 307);
  assert.ok(r.headers.location.startsWith(CMS + '/podcast-download/'), r.headers.location);
});

test('la publicidad del gestor sale en el frente', async () => {
  const respuesta = await pedir(FRENTE + '/api/ads.json');
  assert.equal(respuesta.status, 200);
  const { slots } = JSON.parse(respuesta.cuerpo);
  assert.ok(slots.filter(s => s.active !== false && (s.html || s.media.length)).length >= 10);
});

test('cada imagen de la publicidad lleva su ficha', async () => {
  const { slots } = JSON.parse((await pedir(FRENTE + '/api/ads.json')).cuerpo);
  const media = slots.filter(s => s.active !== false).flatMap(s => s.media);
  assert.ok(media.length >= 10);
  assert.ok(media.every(m => /^[a-z0-9]{6,20}$/.test(m.id ?? '')), 'alguna imagen sin id');
  assert.ok(media.some(m => m.href), 'ninguna imagen lleva su enlace');
});

test('una visita al frente llega a las estadísticas del gestor', { skip: !SSH }, async (t) => {
  // wp-cli del gestor. El gestor guarda la sesión cifrada con la sal del día: $s es «humo-frente» de hoy.
  const php = (codigo) => execFileSync('ssh', [SSH, '/root/migracion-almanzora/wp.sh', 'eval',
    `'global $wpdb; $p = $wpdb->prefix . "almanzora_"; $s = Almanzora\\Astro\\sesion_del_dia("humo-frente", Almanzora\\Astro\\fecha_local(time())); ${codigo}'`], { encoding: 'utf8' }).trim();
  const contar = () => Number(php('echo $wpdb->get_var($wpdb->prepare("select count(*) from {$p}visitas where sesion_id = %s", $s));'));
  t.after(() => php('$wpdb->query($wpdb->prepare("delete from {$p}visitas where sesion_id = %s", $s)); $wpdb->query($wpdb->prepare("delete from {$p}sesiones where id = %s", $s));'));
  const antes = contar();
  // Como sendBeacon: texto plano, con Origin y con un navegador de verdad (los robots no cuentan).
  const respuesta = await fetch(FRENTE + '/api/stats/registro', {
    method: 'POST',
    // Las cabeceras de lugar son las que pone Cloudflare; aquí las manda la prueba.
    headers: { origin: FRENTE, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
      'cf-ipcountry': 'ES', 'cf-region': 'Andalusia', 'cf-ipcity': Buffer.from('Huércal-Overa').toString('latin1') },
    body: JSON.stringify({ s: 'humo-frente', r: '/prueba-de-humo/', ti: 'Prueba de humo', se: 'Sucesos' }),
  });
  assert.equal(respuesta.status, 204);
  const hasta = Date.now() + 15_000;
  while (contar() === antes && Date.now() < hasta) await new Promise(r => setTimeout(r, 1000));
  assert.equal(contar(), antes + 1);
  const guardada = JSON.parse(php('echo wp_json_encode($wpdb->get_row($wpdb->prepare("select s.pais, s.region, s.ciudad, v.seccion from {$p}visitas v join {$p}sesiones s on s.id = v.sesion_id where v.sesion_id = %s order by v.id desc limit 1", $s), ARRAY_A));'));
  // Detrás de Cloudflare manda el lugar de verdad de quien prueba, y lo que diga la prueba no cuenta.
  if (PUBLICA) assert.ok(guardada.pais && guardada.seccion === 'Sucesos', JSON.stringify(guardada));
  else assert.deepEqual(guardada, { pais: 'ES', region: 'Andalusia', ciudad: 'Huércal-Overa', seccion: 'Sucesos' });
});

test('una vista y un clic del escaparate llegan al gestor a nombre de Comercial Vera (16-dic)', { skip: !SSH }, async (t) => {
  // Las cifras de publicidad se guardan sumadas por día, hueco y empresa: la prueba no puede borrar
  // «su» fila, así que al final resta exactamente lo que ha sumado.
  const php = (codigo) => execFileSync('ssh', [SSH, '/root/migracion-almanzora/wp.sh', 'eval',
    `'global $wpdb; $p = $wpdb->prefix . "almanzora_"; $f = Almanzora\\Astro\\fecha_local(time()); ${codigo}'`], { encoding: 'utf8' }).trim();
  const DONDE = {
    anuncios: 'where fecha = %s and hueco = \\"escaparate\\" and anunciante = \\"Comercial Vera\\"',
    anuncios_piezas: 'where fecha = %s and hueco = \\"escaparate\\" and pieza = \\"comercialvera50\\"',
  };
  const cifras = () => JSON.parse(php(`echo wp_json_encode([${Object.entries(DONDE).map(([tabla, donde]) =>
    `array_map("intval", $wpdb->get_row($wpdb->prepare("select coalesce(sum(impresiones), 0) i, coalesce(sum(clics), 0) c from {$p}${tabla} ${donde}", $f), ARRAY_A))`).join(', ')}]);`));
  let sumado = false;
  t.after(() => sumado && php(Object.entries(DONDE).map(([tabla, donde]) =>
    `$wpdb->query($wpdb->prepare("update {$p}${tabla} set impresiones = greatest(impresiones - 1, 0), clics = greatest(clics - 1, 0) ${donde}", $f));
     $wpdb->query($wpdb->prepare("delete from {$p}${tabla} ${donde} and impresiones = 0 and clics = 0", $f));`).join(' ')));
  const antes = cifras();
  const respuesta = await fetch(FRENTE + '/api/stats/registro', {
    method: 'POST',
    headers: { origin: FRENTE, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' },
    body: JSON.stringify({ t: 'anuncios', s: 'humo-escaparate', r: '/', a: [{ slot: 'escaparate', pieza: 'comercialvera50', impresiones: 1, clics: 1, vistasEmpresa: 1 }] }),
  });
  assert.equal(respuesta.status, 204);
  const hasta = Date.now() + 15_000;
  let despues = cifras();
  while (despues[0].i === antes[0].i && Date.now() < hasta) {
    await new Promise(r => setTimeout(r, 1000));
    despues = cifras();
  }
  sumado = despues[0].i > antes[0].i;
  const sumas = despues.map((x, i) => [x.i - antes[i].i, x.c - antes[i].c]);
  // En la web pública también cuentan los lectores de esos segundos: al menos una, y no exactamente una.
  if (PUBLICA) assert.ok(sumas.flat().every((n) => n >= 1), `empresa y pieza, al menos una vista y un clic: ${JSON.stringify(sumas)}`);
  else assert.deepEqual(sumas, [[1, 1], [1, 1]], 'empresa y pieza, una vista y un clic');
});

test('la noticia declara su sección y la analítica la lee', async () => {
  const [ultima] = await json(CMS + '/wp-json/wp/v2/posts?per_page=1&_fields=slug');
  const r = await pedir(`${FRENTE}/${ultima.slug}/`);
  assert.equal(r.status, 200, ultima.slug);
  assert.match(r.cuerpo, /<meta property="article:section" content="[^"]+"/);
  assert.ok(r.cuerpo.includes(`meta[property="article:section"]`), 'el guion de analítica lee article:section');
});

test('una noticia de la Mancomunidad solo dice «Mancomunidad», aunque lleve su pueblo (17-dic)', async () => {
  const todas = await json(CMS + '/wp-json/wp/v2/categories?per_page=100&_fields=id,slug');
  const id = (slug) => todas.find((c) => c.slug === slug)?.id;
  const antas = id('antas');
  const mancomunidad = id('mancomunidad-cat') ?? (await json(CMS + '/wp-json/wp/v2/categories?slug=mancomunidad-cat&_fields=id'))[0].id;
  const [noticia] = await json(`${CMS}/wp-json/wp/v2/posts?categories=${mancomunidad}&per_page=50&_fields=slug,categories`)
    .then((lista) => lista.filter((n) => n.categories.includes(antas)));
  assert.ok(noticia, 'alguna noticia lleva Mancomunidad y Antas');

  const ficha = (await pedir(`${FRENTE}/${noticia.slug}/`)).cuerpo;
  assert.match(ficha, /<meta property="article:section" content="Mancomunidad"/);
  assert.doesNotMatch(ficha, /href="\/seccion\/antas"[^>]*>\s*ANTAS/);

  const seccion = (await pedir(FRENTE + '/seccion/mancomunidad')).cuerpo;
  assert.doesNotMatch(seccion, />\s*Pueblos\s*</, 'sin índice de pueblos');
  const portada = (await pedir(FRENTE + '/')).cuerpo;
  assert.match(portada, /class="[^"]*banda-manco/);
  assert.doesNotMatch(portada, /pueblo-manco/);
});

test('la portada dice quién habla en las entrevistas y quién firma las columnas (17-dic)', async () => {
  const portada = (await pedir(FRENTE + '/')).cuerpo;
  const banda = (clase) => portada.split(`class="${clase} `)[1]?.split('</section>')[0] ?? '';
  const nombres = (html, clase) => [...html.matchAll(new RegExp(`class="${clase}">([^<]+)<`, 'g'))].map((m) => m[1]);
  assert.ok(nombres(banda('banda-charla'), 'nombre-charla').length > 0, 'alguna entrevista dice quién habla');
  const firmas = nombres(banda('banda-tribuna'), 'nombre-tribuna');
  assert.ok(firmas.length > 0, 'las columnas van firmadas');
  assert.ok(!firmas.every((f) => f === 'Redacción'), 'se lee la firma escrita en la columna');
});

test('las páginas legales dicen región y ciudad', async () => {
  for (const ruta of ['/legal/politica-privacidad/', '/legal/politica-de-cookies/']) {
    const r = await pedir(FRENTE + ruta);
    assert.equal(r.status, 200, ruta);
    assert.ok(r.cuerpo.replace(/\s+/g, ' ').includes('la región y la ciudad'), ruta);
  }
});

/** wp-cli del gestor por SSH. El PHP va entre comillas simples: dentro, solo comillas dobles. */
const wp = (codigo) => execFileSync('ssh', [SSH, '/root/migracion-almanzora/wp.sh', 'eval', `'${codigo}'`], { encoding: 'utf8' }).trim();

/** El día (AAAA-MM-DD) de una fecha en Madrid. */
const diaDeMadrid = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(iso));

// En la web pública lo para el control anti-robots, y si entrara escribiría a la redacción: solo en ensayos.
test('el formulario de contacto llega a «Mensajes» del gestor', { skip: !SSH || PUBLICA }, async (t) => {
  // En la copia no sale correo (WPMS_DO_NOT_SEND). Después del día D el gestor es el
  // de verdad y esta prueba escribiría a la redacción: entonces se salta.
  if (!wp('echo get_option("home");').includes('://cms.')) return t.skip('el gestor ya no es la copia de cms');
  const respuesta = await fetch(FRENTE + '/api/contacto', {
    method: 'POST',
    headers: { origin: FRENTE, 'content-type': 'application/json', 'user-agent': 'probar-frente' },
    body: JSON.stringify({
      intencion: 'redaccion', nombre: 'Prueba de humo', email: 'humo@example.org',
      mensaje: 'Mensaje de la prueba de humo del frente. Se borra solo.',
    }),
  });
  const cuerpo = await respuesta.json();
  if (Number.isInteger(cuerpo.id)) t.after(() => wp(`wp_delete_post(${cuerpo.id}, true);`));
  assert.equal(respuesta.status, 200, JSON.stringify(cuerpo));
  assert.equal(cuerpo.ok, true);
  assert.equal(wp(`echo get_post_type(${Number(cuerpo.id)});`), 'almanzora_mensaje');
});

test('el podcast del día sale en la noticia', async () => {
  const episodios = (await json(CMS + '/wp-json/wp/v2/podcast?per_page=20&search=Informativo&_fields=id,title,date_gmt,meta'))
    .filter((e) => /informativo/i.test(e.title.rendered) && e.meta?.audio_file);
  assert.ok(episodios.length, 'no hay ningún informativo en el gestor');
  // Hay días sin noticias y fichas sin audio: vale el último día que tenga las dos cosas.
  const noticias = await json(CMS + '/wp-json/wp/v2/posts?per_page=100&orderby=date&order=desc&_fields=slug,date_gmt');
  const delDia = new Map(noticias.map((n) => [diaDeMadrid(n.date_gmt + 'Z'), n]));
  const episodio = episodios.find((e) => delDia.has(diaDeMadrid(e.date_gmt + 'Z')));
  assert.ok(episodio, 'ningún informativo reciente coincide en día con una noticia');
  const noticia = delDia.get(diaDeMadrid(episodio.date_gmt + 'Z'));
  const pagina = await pedir(`${FRENTE}/${noticia.slug}/`);
  assert.equal(pagina.status, 200);
  assert.ok(pagina.cuerpo.includes(`/podcast-download/${episodio.id}/`), `la noticia ${noticia.slug} no lleva el informativo ${episodio.id}`);
});

/** Las páginas especiales de Elementor que se convierten en bloques (ver `wp almanzora paginas convertir`). */
const PAGINAS_CON_PDF = [
  'feria-de-cuevas-del-almanzora-2026', 'feria-huercal-overa2026', 'fiestas-de-turre-2026', 'fiestas-de-san-miguel-2026',
  'feria-de-vera-2026', 'feria-de-antas-2026', 'fiestas-patronales-antas-2026', 'fiestas-patronales-garrucha-2026',
  'fiestas-patronales-vera-2026', 'fotos-carnaval-2026', 'canteros-y-caciques-macael',
];

test('las páginas especiales salen en el frente', async () => {
  const listadas = new Set((await json(CMS + '/wp-json/almanzora/v1/paginas')).map((p) => p.slug));
  for (const slug of PAGINAS_CON_PDF) {
    assert.ok(listadas.has(slug), `${slug} no está entre las páginas de bloques del gestor`);
    const r = await pedir(`${FRENTE}/${slug}/`);
    assert.equal(r.status, 200, slug);
    assert.ok(/\.pdf\b/.test(r.cuerpo), `${slug} no enlaza ningún PDF`);
  }
  // El índice de cuadernillos no lleva PDF: lleva las tarjetas.
  assert.ok(listadas.has('fiestas-celebraciones-levante-almeriense'), 'el índice de cuadernillos no está entre las páginas de bloques');
  const indice = await pedir(`${FRENTE}/fiestas-celebraciones-levante-almeriense/`);
  assert.equal(indice.status, 200);
  assert.ok(indice.cuerpo.includes('class="almanzora-cuadernillo"'), 'el índice no pinta las tarjetas de los cuadernillos');
});

test('el libro de la feria de Cuevas se monta con su PDF a trozos', async () => {
  // Jorge puso el atajo [aal_flipbook id="23131"] en la página (16-dic) y el libro no se montaba.
  const r = await pedir(`${FRENTE}/feria-de-cuevas-del-almanzora-2026/`);
  assert.equal(r.status, 200);
  assert.match(r.cuerpo, /<div class="wp-block-file almanzora-flipbook" data-pdf="\/pdf\/2026\/11\/fiestascuevas2026\.pdf(?:\?v=\d+)?">/);
  assert.doesNotMatch(r.cuerpo, /Preparando cuadernillo/, 'queda el esqueleto del visor del plugin');
  // Debajo del título, solo el libro: la portada del cuadernillo no se repite encima (16-dic).
  const articulo = r.cuerpo.slice(r.cuerpo.indexOf('<article'), r.cuerpo.indexOf('almanzora-flipbook'));
  assert.doesNotMatch(articulo, /<img\b/, 'sale una foto entre el título y el libro');
  const trozo = await pedir(`${FRENTE}/pdf/2026/11/fiestascuevas2026.pdf`, { range: 'bytes=0-1023' });
  assert.equal(trozo.status, 206);
  assert.match(String(trozo.headers['content-range']), /^bytes 0-1023\/\d{6,}$/);
  assert.equal(trozo.headers['content-type'], 'application/pdf');
  assert.ok(trozo.cuerpo.startsWith('%PDF-'), 'no es un PDF');
  // Como lo pide un navegador: sin comprimir por el camino, o el visor no puede pedir trozos y se lo baja entero.
  const comoNavegador = { 'accept-encoding': 'gzip, deflate, br, zstd' };
  const entero = await pedir(`${FRENTE}/pdf/2026/11/fiestascuevas2026.pdf`, comoNavegador, { soloCabeceras: true });
  const trozoNavegador = await pedir(`${FRENTE}/pdf/2026/11/fiestascuevas2026.pdf`, { ...comoNavegador, range: 'bytes=0-1023' });
  for (const r of [entero, trozoNavegador]) assert.equal(r.headers['content-encoding'], 'identity');
  // PDF.js decide si pide trozos con la respuesta entera; en un 206, Cloudflare quita esta cabecera.
  assert.equal(entero.headers['accept-ranges'], 'bytes');
  assert.ok(Number(entero.headers['content-length']) > 1_000_000, 'el PDF entero no dice su tamaño');
  assert.equal(trozoNavegador.headers['content-length'], '1024');
  assert.equal((await pedir(`${FRENTE}/pdf/2026/11/no-es.php`)).status, 404);
});
