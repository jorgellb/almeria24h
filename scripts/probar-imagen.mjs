// Pruebas de la imagen de Docker (Dockerfile): lo que tiene que cumplir para
// desplegarse en Coolify.
// Uso: node --test scripts/probar-imagen.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');

/*
  Primera versión de cada rama de Node con el arreglo del descompresor Brotli
  (CVE-2026-111497). Las ramas que no están aquí ya no reciben parches.
*/
const PRIMERA_CON_ARREGLO = { 22: [22, 23, 4], 24: [24, 22, 1], 26: [26, 12, 1] };

const noAntesDe = (version, minima) => {
  for (let i = 0; i < 3; i++) if (version[i] !== minima[i]) return version[i] > minima[i];
  return true;
};

test('las dos etapas usan la misma versión exacta de Node, ya con el arreglo de Brotli', () => {
  const versiones = [...dockerfile.matchAll(/^FROM node:(\S+?)-alpine AS \w+$/gm)].map((m) => m[1]);
  assert.equal(versiones.length, 2, 'construcción y servidor');
  assert.equal(versiones[0], versiones[1], 'la misma en las dos');
  // Exacta: con «26-alpine» la versión que se despliega depende del día y no se ve en el repo.
  assert.match(versiones[0], /^\d+\.\d+\.\d+$/);
  const version = versiones[0].split('.').map(Number);
  const minima = PRIMERA_CON_ARREGLO[version[0]];
  assert.ok(minima, `Node ${version[0]} ya no recibe parches`);
  assert.ok(noAntesDe(version, minima), `${versiones[0]} es anterior a ${minima.join('.')}`);
});
