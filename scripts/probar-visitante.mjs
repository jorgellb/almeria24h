// Pruebas de lo que se sabe del lector en cada visita: su IP (src/lib/limitador.ts)
// y su lugar aproximado (src/lib/stats/agente.ts), con y sin Cloudflare delante.
// Uso: node --test scripts/probar-visitante.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esDeCloudflare } from '../src/lib/cloudflare.ts';
import { origenDe } from '../src/lib/limitador.ts';
import { geoDe, leerAgente } from '../src/lib/stats/agente.ts';

const h = (o) => new Headers(o);

test('reconoce las direcciones de Cloudflare y nada más', () => {
  for (const ip of ['162.158.1.1', '104.16.0.1', '2a06:98c0::1', '2606:4700::6810:84e5', '::ffff:172.64.1.2']) {
    assert.equal(esDeCloudflare(ip), true, ip);
  }
  for (const ip of ['203.0.113.9', '10.0.1.5', '2001:db8::5', 'hola', '', '162.158.1']) {
    assert.equal(esDeCloudflare(ip), false, ip);
  }
});

test('sin Cloudflare manda el último salto, como hoy', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9' })), '203.0.113.9');
  assert.equal(origenDe(h({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9', 'cf-connecting-ip': '9.9.9.9' })), '203.0.113.9');
});

test('si el último salto es de Cloudflare manda CF-Connecting-IP', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '198.51.100.7, 162.158.1.1', 'cf-connecting-ip': '198.51.100.7' })), '198.51.100.7');
  assert.equal(origenDe(h({ 'x-forwarded-for': '2a06:98c0::1', 'cf-connecting-ip': '2001:db8::5' })), '2001:db8::5');
});

test('una CF-Connecting-IP que no es IP no cuela', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '162.158.1.1', 'cf-connecting-ip': 'hola' })), '162.158.1.1');
  assert.equal(origenDe(h({ 'x-forwarded-for': '162.158.1.1' })), '162.158.1.1');
});

test('sin cabeceras', () => assert.equal(origenDe(h({})), 'desconocido'));

test('geoDe lee Cloudflare, descodifica y descarta XX y T1', () => {
  assert.deepEqual(geoDe(h({ 'cf-ipcountry': 'ES', 'cf-region': 'Andalusia', 'cf-ipcity': 'Hu%C3%A9rcal-Overa' })),
    { pais: 'ES', region: 'Andalusia', ciudad: 'Huércal-Overa' });
  assert.equal(geoDe(h({ 'cf-ipcountry': 'XX' })).pais, null);
  assert.equal(geoDe(h({ 'cf-ipcountry': 'T1' })).pais, null);
});

test('geoDe arregla el UTF-8 que Cloudflare manda tal cual y Node lee como latin1', () => {
  // Cloudflare manda «Huércal» en UTF-8; Node da cada byte como un carácter.
  const enCrudo = Buffer.from('Huércal-Overa', 'utf8').toString('latin1');
  assert.equal(geoDe(h({ 'cf-ipcity': enCrudo })).ciudad, 'Huércal-Overa');
  assert.equal(geoDe(h({ 'cf-region': Buffer.from('Región de Murcia', 'utf8').toString('latin1') })).region, 'Región de Murcia');
});

test('geoDe sigue aceptando las de Vercel', () => {
  assert.deepEqual(geoDe(h({ 'x-vercel-ip-country': 'FR', 'x-vercel-ip-city': 'Paris' })), { pais: 'FR', region: null, ciudad: 'Paris' });
});

test('quien lee dentro de la app de Facebook o de Instagram no cuenta como Chrome ni como «Otro»', () => {
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.6422.165 Mobile Safari/537.36';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  const ver = (ua) => { const a = leerAgente(ua); return [a.navegador, a.sistema, a.dispositivo, a.esBot]; };
  assert.deepEqual(ver(`${android} [FB_IAB/FB4A;FBAV/466.0.0.55.85;]`), ['Facebook', 'Android', 'Móvil', false]);
  assert.deepEqual(ver(`${iphone} [FBAN/FBIOS;FBAV/465.0.0.41.104;FBDV/iPhone14,5]`), ['Facebook', 'iOS', 'Móvil', false]);
  assert.deepEqual(ver(`${iphone} Instagram 333.0.0.35.90 (iPhone14,5; iOS 17_5)`), ['Instagram', 'iOS', 'Móvil', false]);
  assert.deepEqual(ver(android), ['Chrome', 'Android', 'Móvil', false]);
  // El robot que Facebook manda a por la foto del enlace sigue sin contar.
  assert.equal(leerAgente('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)').esBot, true);
});
