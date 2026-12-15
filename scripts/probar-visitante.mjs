// Pruebas de lo que se sabe del lector en cada visita: su IP (src/lib/limitador.ts)
// y su lugar aproximado (src/lib/stats/agente.ts), con y sin Cloudflare delante.
// Uso: node --test scripts/probar-visitante.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esDeCloudflare } from '../src/lib/cloudflare.ts';
import { origenDe } from '../src/lib/limitador.ts';
import { geoDe } from '../src/lib/stats/agente.ts';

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
