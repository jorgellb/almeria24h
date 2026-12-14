/**
 * Prueba de humo del frente de pruebas (Astro leyendo del gestor). Solo lee.
 *
 *   FRENTE   web de Astro (por defecto https://almerianoticias24h.es)
 *   CMS      gestor WordPress (por defecto https://cms.actualidadalmanzora.es)
 *   CMS_IP   fuerza la IP del gestor, para cuando el DNS de este equipo va retrasado
 *   CMS_SSH  servidor por SSH con la base Postgres antigua (para las rutas -aa);
 *            sin él se salta esa prueba
 *
 *   FRENTE=https://almerianoticias24h.es CMS_IP=93.93.117.206 CMS_SSH=galeon \
 *     node --test scripts/probar-frente.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { request } from 'node:https';
import test from 'node:test';

const FRENTE = (process.env.FRENTE ?? 'https://almerianoticias24h.es').replace(/\/+$/, '');
const CMS = (process.env.CMS ?? 'https://cms.actualidadalmanzora.es').replace(/\/+$/, '');
const IP = process.env.CMS_IP;
const SSH = process.env.CMS_SSH;

/** Una petición sin seguir redirecciones. */
function pedir(url) {
  const destino = new URL(url);
  const forzar = IP && destino.hostname === new URL(CMS).hostname;
  return new Promise((resolver, rechazar) => {
    const peticion = request(destino, {
      headers: { 'user-agent': 'probar-frente' },
      timeout: 30_000,
      lookup: forzar ? (_h, o, listo) => (o?.all ? listo(null, [{ address: IP, family: 4 }]) : listo(null, IP, 4)) : undefined,
    }, (respuesta) => {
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

test('la portada sale, sin indexar y con el menú', async () => {
  const r = await pedir(FRENTE + '/');
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow');
  assert.match(r.cuerpo, /\/seccion\/noticias/);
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

test('una dirección -aa de la época Postgres acaba en la noticia actual', { skip: !SSH }, async () => {
  // Solo lectura en la base antigua: unas cuantas direcciones «/entrada/<x>-aa<id>».
  // La consulta va por la entrada estándar: así no hay comillas anidadas entre ssh, docker y sh.
  const salida = execFileSync('ssh', [SSH, `docker exec -i vodcs07vf0l4suoriusvgjis sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'`], {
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

test('la publicidad responde', async () => {
  assert.equal((await pedir(FRENTE + '/api/ads.json')).status, 200);
});
