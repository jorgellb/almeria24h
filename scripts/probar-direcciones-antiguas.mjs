// Pruebas de las direcciones de la web original (WordPress) que la nueva no
// sirve y redirige: src/lib/direccionesAntiguas.ts.
// Uso: node --test scripts/probar-direcciones-antiguas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redireccionAntigua, seccionDeCategoria } from '../src/lib/direccionesAntiguas.ts';

const GESTOR = 'https://cms.actualidadalmanzora.es';
const SECCIONES = new Map([
  ['actualidad', 'actualidad'],
  ['entrevista-cat', 'entrevistas'],
]);
const DIRECCIONES = new Map([
  [22476, '/sotomayor/'],
  [23660, '/podcast/informativo-14-11-2026/'],
  // Como la da de verdad el middleware: los episodios, sin barra final.
  [23661, '/podcast/agenda-cultural-10-04-2026'],
  [666, '//otra-web.example/'],
]);

function consultas() {
  const llamadas = [];
  return {
    llamadas,
    seccionDe: async (slug) => {
      llamadas.push(['seccion', slug]);
      return SECCIONES.get(slug) ?? null;
    },
    direccionDeId: async (id) => {
      llamadas.push(['direccion', id]);
      return DIRECCIONES.get(id) ?? null;
    },
  };
}

const a = async (direccion, c = consultas()) =>
  redireccionAntigua(new URL(direccion, 'https://www.actualidadalmanzora.es'), GESTOR, c);

test('las fotos subidas al WordPress de siempre se mandan al gestor, con su ruta tal cual', async () => {
  assert.deepEqual(await a('/wp-content/uploads/2026/12/WhatsApp-Image%20a.jpeg?ver=2'), {
    destino: `${GESTOR}/wp-content/uploads/2026/12/WhatsApp-Image%20a.jpeg?ver=2`,
    estado: 301,
  });
});

test('la redacción que entra por /wp-admin o /wp-login.php acaba en el escritorio del gestor', async () => {
  for (const ruta of ['/wp-admin', '/wp-admin/', '/wp-admin/post.php?post=1&action=edit', '/wp-login.php?redirect_to=%2Fwp-admin%2F']) {
    assert.deepEqual(await a(ruta), { destino: GESTOR + ruta, estado: 302 }, ruta);
  }
});

test('la API de WordPress se pide al gestor, conservando el método', async () => {
  assert.deepEqual(await a('/wp-json/wp/v2/posts?per_page=1'), {
    destino: `${GESTOR}/wp-json/wp/v2/posts?per_page=1`,
    estado: 308,
  });
});

test('los mapas del sitio de Rank Math llevan al mapa de la web; el de Google News se queda', async () => {
  for (const ruta of ['/sitemap_index.xml', '/post-sitemap.xml', '/post-sitemap2.xml', '/page-sitemap.xml', '/podcast-sitemap.xml', '/category-sitemap.xml', '/author-sitemap.xml', '/series-sitemap.xml']) {
    assert.deepEqual(await a(ruta), { destino: '/sitemap.xml', estado: 301 }, ruta);
  }
  assert.equal(await a('/news-sitemap.xml'), null);
  assert.equal(await a('/sitemap.xml'), null);
});

test('los mapas del propio WordPress (wp-sitemap) también, y /rss al feed general (Cloudflare, 20-dic)', async () => {
  for (const ruta of ['/wp-sitemap.xml', '/wp-sitemap-posts-post-1.xml', '/wp-sitemap-taxonomies-category-1.xml']) {
    assert.deepEqual(await a(ruta), { destino: '/sitemap.xml', estado: 301 }, ruta);
  }
  for (const ruta of ['/rss', '/rss/']) assert.deepEqual(await a(ruta), { destino: '/rss.xml', estado: 301 }, ruta);
  // El icono del iPhone con el nombre antiguo, al que hay.
  assert.deepEqual(await a('/apple-touch-icon-precomposed.png'), { destino: '/apple-touch-icon.png', estado: 301 });
  assert.equal(await a('/rss.xml'), null);
  assert.equal(await a('/apple-touch-icon.png'), null);
});

test('el feed de la serie del podcast lleva al feed del podcast; los demás feeds, al general', async () => {
  assert.deepEqual(await a('/podcasts/actualidad-almanzora/feed/'), {
    destino: '/feed/podcast/actualidad-almanzora/',
    estado: 301,
  });
  for (const ruta of ['/comments/feed/', '/actualidad/feed/', '/15-fallecidos-incendio/feed/', '/feed/atom/', '/feed/rss2/', '/e/vera/feed/', '/author/jorge/feed/']) {
    assert.deepEqual(await a(ruta), { destino: '/rss.xml', estado: 301 }, ruta);
  }
  // Los del podcast los sirve la web.
  for (const ruta of ['/feed/podcast', '/feed/podcast/', '/feed/podcast/actualidad-almanzora/']) assert.equal(await a(ruta), null, ruta);
});

test('la paginación vieja lleva a lo paginado: portada, sección o la propia noticia', async () => {
  assert.deepEqual(await a('/page/2/'), { destino: '/', estado: 301 });
  assert.deepEqual(await a('/actualidad/page/3/'), { destino: '/seccion/actualidad', estado: 301 });
  assert.deepEqual(await a('/entrevista-cat/page/2'), { destino: '/seccion/entrevistas', estado: 301 });
  assert.deepEqual(await a('/una-noticia/page/2/'), { destino: '/una-noticia/', estado: 301 });
  assert.deepEqual(await a('/pueblos-cat/pulpi/page/2/'), { destino: '/pueblos-cat/pulpi/', estado: 301 });
  assert.deepEqual(await a('/e/vera/page/2/'), { destino: '/', estado: 301 });
  assert.deepEqual(await a('/author/jorge/page/4/'), { destino: '/autor/jorge', estado: 301 });
});

test('un autor va a su página de firma (fase 8; allí da 404 si no la tiene)', async () => {
  assert.deepEqual(await a('/author/clemente-flores/'), { destino: '/autor/clemente-flores', estado: 301 });
  assert.deepEqual(await a('/author/editoractualidad'), { destino: '/autor/editoractualidad', estado: 301 });
  assert.deepEqual(await a('/author/Juan-Torrijos/page/2/'), { destino: '/autor/juan-torrijos', estado: 301 });
});

test('etiquetas, búsquedas y archivos por fecha van a la portada', async () => {
  for (const ruta of ['/e/clemente-flores-montoya/', '/search/vera/', '/search/vera%20playa/page/2/', '/2026/', '/2026/12/', '/2026/12/16/']) {
    assert.deepEqual(await a(ruta), { destino: '/', estado: 301 }, ruta);
  }
});

test('la versión AMP de una noticia lleva a la noticia', async () => {
  assert.deepEqual(await a('/15-fallecidos-incendio/amp/'), { destino: '/15-fallecidos-incendio/', estado: 301 });
  assert.deepEqual(await a('/15-fallecidos-incendio/amp'), { destino: '/15-fallecidos-incendio/', estado: 301 });
});

test('/category/<x>/ lleva a su sección, o a la portada si no existe', async () => {
  assert.deepEqual(await a('/category/actualidad/'), { destino: '/seccion/actualidad', estado: 301 });
  assert.deepEqual(await a('/category/no-existe/'), { destino: '/', estado: 301 });
  assert.deepEqual(await a('/category/actualidad/page/2/'), { destino: '/seccion/actualidad', estado: 301 });
});

test('la página de los trenes del original lleva a su sección de Astro (Jorge, 17-dic)', async () => {
  const seccion = { destino: '/seccion/accidentes-trenes', estado: 301 };
  assert.deepEqual(await a('/accidentes-de-trenes-y-responsabilidades/'), seccion);
  assert.deepEqual(await a('/accidentes-de-trenes-y-responsabilidades'), seccion);
  assert.equal(await a('/accidentes-de-trenes-y-responsabilidades-2/'), null);
});

test('/category/pueblos-cat/<pueblo>/ lleva al archivo de ese municipio, no a la portada', async () => {
  assert.deepEqual(await a('/category/pueblos-cat/vera/'), { destino: '/pueblos-cat/vera/', estado: 301 });
  assert.deepEqual(await a('/category/pueblos-cat/cuevas-del-almanzora/page/3/'), { destino: '/pueblos-cat/cuevas-del-almanzora/', estado: 301 });
  // Una sección de primer nivel sigue yendo a su sección.
  assert.deepEqual(await a('/category/actualidad/'), { destino: '/seccion/actualidad', estado: 301 });
});

test('el enlace corto ?p=<número> lleva a la noticia o al episodio; si no existe, no se toca', async () => {
  assert.deepEqual(await a('/?p=22476'), { destino: '/sotomayor/', estado: 301 });
  assert.deepEqual(await a('/?p=23660'), { destino: '/podcast/informativo-14-11-2026/', estado: 301 });
  assert.deepEqual(await a('/?p=23661'), { destino: '/podcast/agenda-cultural-10-04-2026', estado: 301 }, 'un episodio, sin barra final');
  assert.equal(await a('/?p=666'), null, 'una dirección que no es de esta web se descarta');
  assert.equal(await a('/?p=999'), null);
  assert.equal(await a('/?p=abc'), null);
  assert.equal(await a('/agenda?p=23660'), null);
});

test('nunca manda fuera de la web: lo copiado de la dirección es siempre un trozo de ruta', async () => {
  for (const ruta of ['//otra-web.example/page/2/', '//otra-web.example/amp/', '/%2F%2Fotra-web.example/page/2/', '/\\otra-web.example/amp/']) {
    const r = await a(ruta);
    if (r === null) continue;
    assert.ok(r.destino.startsWith(GESTOR + '/') || /^\/(?![/\\])/.test(r.destino), `${ruta} → ${r.destino}`);
    assert.ok(!r.destino.includes('otra-web.example') || r.destino.startsWith(GESTOR + '/'), `${ruta} → ${r.destino}`);
  }
});

test('las direcciones de la web nueva no se tocan ni hacen consultas al gestor', async () => {
  const c = consultas();
  for (const ruta of ['/', '/agenda', '/tiempo', '/seccion/opinion', '/podcast', '/podcast/informativo-27-10-2026/', '/foto/480/2026/12/a.png', '/foto/turismo/320/2026/08/a.jpg', '/rss.xml', '/15-fallecidos-incendio/', '/pagina/feria-de-vera-2026', '/legal/aviso-legal/', '/api/ads.json', '/medios/2025/a.jpg', '/pdf/1/a.pdf', '/audio/2026/12/a.mp3', '/radio', '/_astro/x.js', '/?s=vera', '/actualidad/']) {
    assert.equal(await a(ruta, c), null, ruta);
  }
  assert.deepEqual(c.llamadas, []);
});

test('el archivo de un municipio de la web de siempre, /pueblo/<pueblo>/, lleva a la sección del pueblo', async () => {
  assert.deepEqual(await a('/pueblo/los-gallardos/'), { destino: '/pueblos-cat/los-gallardos/', estado: 301 });
  assert.deepEqual(await a('/pueblo/vera'), { destino: '/pueblos-cat/vera/', estado: 301 });
  assert.deepEqual(await a('/pueblo/vera/page/2/'), { destino: '/pueblos-cat/vera/', estado: 301 });
  // Lo que no es un nombre de pueblo no se redirige.
  assert.equal(await a('/pueblo/'), null);
  assert.equal(await a('/pueblo/vera/otra-cosa/'), null);
});

// Las direcciones de cuando el periódico estaba en actualidadalmanzora.com (archivo de Internet,
// 2021-2025), que ahora llegan aquí por la redirección del .com (20-dic).
test('/noticia/<sección>/, la base antigua de las categorías, lleva a su sección como /category/', async () => {
  assert.deepEqual(await a('/noticia/actualidad/'), { destino: '/seccion/actualidad', estado: 301 });
  assert.deepEqual(await a('/noticia/entrevista-cat/'), { destino: '/seccion/entrevistas', estado: 301 });
  assert.deepEqual(await a('/noticia/actualidad/page/3/'), { destino: '/seccion/actualidad', estado: 301 });
  assert.deepEqual(await a('/noticia/pueblos-cat/vera/'), { destino: '/pueblos-cat/vera/', estado: 301 });
});

test('/noticia/<slug> de la web nueva (src/pages/noticia/[slug].ts) no se toca si no es una sección', async () => {
  // El ticker, el RSS y el asistente enlazan así las noticias que no traen su dirección.
  for (const ruta of ['/noticia/15-fallecidos-incendio', '/noticia/15-fallecidos-incendio/', '/noticia/no-existe/']) {
    assert.equal(await a(ruta), null, ruta);
  }
});

test('/noticias/<firma>/, la base antigua de los autores, lleva a su página de firma; /noticias/ sola no se toca', async () => {
  assert.deepEqual(await a('/noticias/enrique-fernandez-bolea/'), { destino: '/autor/enrique-fernandez-bolea', estado: 301 });
  assert.deepEqual(await a('/noticias/jose-ma-martinez-de-haro/page/2/'), { destino: '/autor/jose-ma-martinez-de-haro', estado: 301 });
  // Es la sección Noticias, que resuelve /<slug>/.
  assert.equal(await a('/noticias/'), null);
});

test('la página de una serie del podcast lleva al podcast; su feed sigue yendo al feed', async () => {
  // La de la serie de siempre la manda antes el middleware al mismo sitio.
  for (const ruta of ['/podcasts/actualidad-almanzora-2/', '/podcasts/actualidad-almanzora-2', '/podcasts/', '/podcasts/actualidad-almanzora/']) {
    assert.deepEqual(await a(ruta), { destino: '/podcast', estado: 301 }, ruta);
  }
  assert.deepEqual(await a('/podcasts/actualidad-almanzora-2/feed/'), { destino: '/feed/podcast/actualidad-almanzora-2/', estado: 301 });
});

test('la página antigua para personalizar las cookies lleva a la política de cookies', async () => {
  for (const ruta of ['/personalizar-cookies/', '/personalizar-cookies']) {
    assert.deepEqual(await a(ruta), { destino: '/legal/politica-de-cookies/', estado: 301 }, ruta);
  }
});

test('la sección de una categoría antigua: por su slug en la web, el de WordPress o este sin «-cat»; un municipio no', () => {
  const categorias = [
    { slug: 'politica', slugWP: 'politica-cat', padreId: null },
    { slug: 'entrevistas', slugWP: 'entrevista-cat', padreId: null },
    { slug: 'actualidad', slugWP: 'actualidad', padreId: null },
    { slug: 'pueblos', slugWP: 'pueblos-cat', padreId: null },
    { slug: 'vera', slugWP: 'vera', padreId: 7 },
  ];
  // Política no sale en el menú: antes /category/politica/ acababa en la portada.
  assert.equal(seccionDeCategoria(categorias, 'politica'), 'politica');
  assert.equal(seccionDeCategoria(categorias, 'politica-cat'), 'politica');
  assert.equal(seccionDeCategoria(categorias, 'entrevista'), 'entrevistas');
  assert.equal(seccionDeCategoria(categorias, 'Entrevista-Cat'), 'entrevistas');
  assert.equal(seccionDeCategoria(categorias, 'actualidad'), 'actualidad');
  assert.equal(seccionDeCategoria(categorias, 'vera'), null);
  assert.equal(seccionDeCategoria(categorias, 'no-existe'), null);
});

