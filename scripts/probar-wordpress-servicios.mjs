/**
 * Servicios del gestor que Astro usa desde su servidor: el formulario de contacto, la caché
 * del asistente, el podcast del día, los medios y las páginas. Va aparte de
 * probar-wordpress.mjs porque el build se importa una sola vez por proceso, con sus variables.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

const servidores = [];
async function local(atender) {
  const servidor = createServer(atender);
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  servidores.push(servidor);
  return 'http://127.0.0.1:' + servidor.address().port;
}
after(() => {
  for (const servidor of servidores) {
    servidor.closeAllConnections?.();
    servidor.close();
  }
});

function leerCuerpo(req) {
  return new Promise((resolver) => {
    let cuerpo = '';
    req.setEncoding('utf8');
    req.on('data', (trozo) => { cuerpo += trozo; });
    req.on('end', () => resolver(cuerpo));
  });
}

/** Lo que el gestor falso recibe y cómo se comporta en cada prueba. */
const gestor = { contactos: [], contacto: 'bien' };
const errores = [];
let origen;

before(async () => {
  const wp = await local(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    res.setHeader('content-type', 'application/json');
    const json = (valor, estado = 200) => { res.writeHead(estado); res.end(JSON.stringify(valor)); };
    if (pathname === '/wp-json/almanzora/v1/contacto' && req.method === 'POST') {
      const cuerpo = await leerCuerpo(req);
      gestor.contactos.push({ clave: req.headers['x-almanzora-clave'], cuerpo });
      if (gestor.contacto === 'roto') return json({ code: 'roto' }, 500);
      if (gestor.contacto === 'lento') return; // no contesta nunca
      return json({ id: 41 }, 201);
    }
    if (pathname === '/wp-json/almanzora/v1/portal') {
      return json({ ajustes: { contactoEmail: 'redaccion@example.org' }, videos: [], anuncios: {} });
    }
    res.writeHead(404).end();
  });

  process.env.WORDPRESS_URL = wp;
  process.env.WORDPRESS_PORTAL = '1';
  process.env.ALMANZORA_CLAVE = 'clave-de-prueba';
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  delete process.env.DATABASE_URL;
  const errorOriginal = console.error;
  console.error = (...partes) => {
    errores.push(partes.map(String).join(' '));
    errorOriginal(...partes);
  };
  const { handler } = await import('../dist/server/entry.mjs');
  origen = await local(handler);
});

const pedir = (ruta, opciones = {}) => fetch(origen + ruta, { redirect: 'manual', ...opciones });
const enviarJSON = (ruta, cuerpo, cabeceras = {}) => pedir(ruta, {
  method: 'POST',
  headers: { origin: origen, 'content-type': 'application/json', ...cabeceras },
  body: JSON.stringify(cuerpo),
});

test('contacto: el formulario guarda en el gestor y no da el correo como única vía', async () => {
  const valido = {
    intencion: 'anunciarse', nombre: 'Ana Prueba', email: 'ana@example.org', servicio: 'lateral',
    presupuesto: 'hasta-150', mensaje: 'Quiero anunciar mi tienda en Vera.', origen: 'https://www.google.com/', web: '',
  };
  // Cada envío desde una IP distinta: el límite es de tres por minuto y por IP.
  const r = await enviarJSON('/api/contacto', valido, { 'user-agent': 'navegador-de-prueba', 'x-forwarded-for': '198.51.100.23' });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, id: 41 });
  assert.equal(gestor.contactos.length, 1);
  assert.equal(gestor.contactos[0].clave, 'clave-de-prueba');
  assert.equal(JSON.parse(gestor.contactos[0].cuerpo).email, 'ana@example.org');
  assert.doesNotMatch(gestor.contactos[0].cuerpo, /198\.51\.100\.23|navegador-de-prueba/);

  // El señuelo: responde bien y no llega nada al gestor.
  const senuelo = await enviarJSON('/api/contacto', { ...valido, web: 'x' }, { 'x-forwarded-for': '198.51.100.24' });
  assert.equal(senuelo.status, 200);
  assert.equal(gestor.contactos.length, 1);

  // El gestor falla: el lector recibe el aviso del correo y el mensaje queda en el registro.
  gestor.contacto = 'roto';
  const roto = await enviarJSON('/api/contacto', { ...valido, mensaje: 'Mensaje que solo queda en el registro.' },
    { 'x-forwarded-for': '198.51.100.25' });
  assert.equal(roto.status, 503);
  assert.match((await roto.json()).error, /correo/);
  assert.ok(errores.some((linea) => linea.includes('NO SE PUDO GUARDAR') && linea.includes('Mensaje que solo queda en el registro.')));

  // El gestor no contesta: a los 10 s el lector tiene su respuesta.
  gestor.contacto = 'lento';
  const inicio = Date.now();
  const lento = await enviarJSON('/api/contacto', { ...valido, mensaje: 'Mensaje con el gestor colgado.' },
    { 'x-forwarded-for': '198.51.100.26' });
  assert.equal(lento.status, 503);
  assert.ok(Date.now() - inicio < 12_000, 'espera de más de 12 s');
  assert.ok(errores.some((linea) => linea.includes('NO SE PUDO GUARDAR') && linea.includes('Mensaje con el gestor colgado.')));
  gestor.contacto = 'bien';

  // La página ya no manda al lector a su programa de correo.
  const pagina = await (await pedir('/contacto')).text();
  const props = [...pagina.matchAll(/<astro-island[^>]*\sprops="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(props.length > 0, 'sin islas en /contacto');
  assert.ok(props.every((p) => !p.includes('redaccion@example.org')), 'el formulario sigue abriendo el correo');
});
