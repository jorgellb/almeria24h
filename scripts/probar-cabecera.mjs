// Pruebas de las dos «orejas» de la cabecera: el tiempo y la radio (src/lib/tiempoCabecera.ts).
// Uso: node --test scripts/probar-cabecera.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  colorTemperatura,
  degradadoTemperatura,
  enlaceTiempo,
  horaEnCurso,
  posicionEnDial,
  posicionEnRango,
  temperaturaAhora,
} from '../src/lib/tiempoCabecera.ts';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const H = 3_600_000;
const horas = (desde, grados) => grados.map((t, i) => ({ hora: new Date(desde + i * H).toISOString(), temperatura: t }));

test('la temperatura de ahora sale de la hora en curso, no de cuando se pidió la predicción', () => {
  const doce = Date.UTC(2026, 11, 19, 12);
  const t = { ahora: { temperatura: 21 }, horas: horas(doce, [21, 19, 17, 16]) };
  assert.equal(temperaturaAhora(t, doce + 10 * 60_000), 21);
  // Dos horas después la respuesta guardada sigue diciendo 21 en `ahora`; la hora en curso, 17.
  assert.equal(temperaturaAhora(t, doce + 2 * H + 5 * 60_000), 17);
  // Sin horas que cubran el momento, lo que diga `ahora`; sin nada, null.
  assert.equal(temperaturaAhora(t, doce + 9 * H), 21);
  assert.equal(temperaturaAhora({ horas: [] }, doce), null);
  assert.equal(temperaturaAhora({ ahora: null, horas: horas(doce, [null]) }, doce), null);
});

test('el punto de ahora va dentro de la regla de mínima a máxima', () => {
  assert.equal(posicionEnRango(15, 15, 22), 0);
  assert.equal(posicionEnRango(22, 15, 22), 100);
  assert.equal(Math.round(posicionEnRango(21, 15, 22)), 86);
  // Fuera de la predicción del día (pasa), el punto se queda en el extremo.
  assert.equal(posicionEnRango(25, 15, 22), 100);
  assert.equal(posicionEnRango(10, 15, 22), 0);
  assert.equal(posicionEnRango(18, 18, 18), 50);
});

test('el color de la regla dice la temperatura de verdad: frío azul, calor rojo', () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (const g of [-5, 0, 8, 15, 22, 30, 38, 45]) assert.match(colorTemperatura(g), /^#[0-9a-f]{6}$/);
  const [r5, , b5] = rgb(colorTemperatura(5));
  const [r35, , b35] = rgb(colorTemperatura(35));
  assert.ok(b5 > r5, 'a 5° domina el azul');
  assert.ok(r35 > b35, 'a 35° domina el rojo');
  assert.equal(colorTemperatura(-20), colorTemperatura(0), 'por debajo del primer tramo, el mismo azul');
});

test('la aguja del dial cae en su sitio de la banda de FM', () => {
  assert.equal(posicionEnDial(87.5), 0);
  assert.equal(posicionEnDial(108), 100);
  assert.equal(Math.round(posicionEnDial(105.6) * 10) / 10, 88.3);
});

test('el tiempo de la cabecera lleva a /tiempo con su municipio', () => {
  assert.equal(enlaceTiempo('04100'), '/tiempo?municipio=04100');
  assert.equal(enlaceTiempo(undefined), '/tiempo');
  assert.equal(enlaceTiempo('vera"><x'), '/tiempo');
});

test('encima del menú dice «Radio Actualidad», no «Noticias»', () => {
  const cabecera = leer('src/components/Header.tsx') + leer('src/components/IndicativoRadio.tsx');
  assert.doesNotMatch(cabecera, /Noticias · 105\.6 FM/);
  assert.match(cabecera, /Radio Actualidad/);
});

test('el icono y el cielo de ahora salen de la misma hora que la temperatura', () => {
  const doce = Date.UTC(2026, 11, 19, 12);
  const t = {
    ahora: { temperatura: 21, simbolo: 'clearsky', noche: false },
    horas: [
      { hora: new Date(doce).toISOString(), temperatura: 21, simbolo: 'clearsky', noche: false },
      { hora: new Date(doce + 6 * H).toISOString(), temperatura: 13, simbolo: 'cloudy', noche: true },
    ],
  };
  // Una respuesta guardada dos horas en la caché, leída al anochecer: ni sol ni el cielo de las doce.
  assert.deepEqual(horaEnCurso(t, doce + 6 * H + 60_000), { temperatura: 13, simbolo: 'cloudy', noche: true });
  assert.deepEqual(horaEnCurso(t, doce + 5 * 60_000), { temperatura: 21, simbolo: 'clearsky', noche: false });
  // Sin una hora que cubra el momento, lo que dijo «ahora».
  assert.deepEqual(horaEnCurso(t, doce + 3 * H), { temperatura: 21, simbolo: 'clearsky', noche: false });
  assert.equal(horaEnCurso({ horas: [] }, doce), null);
});

test('la regla pasa por los colores de cada temperatura, como el punto de ahora', () => {
  const tramo = (css) => [...css.matchAll(/(#[0-9a-f]{6}) ([\d.]+)%/g)].map(([, c, p]) => [c, Number(p)]);
  const regla = tramo(degradadoTemperatura(8, 25));
  assert.deepEqual(regla[0], [colorTemperatura(8), 0]);
  assert.deepEqual(regla.at(-1), [colorTemperatura(25), 100]);
  // Los colores de 14° y de 19°, en su sitio de la regla, y no una mezcla gris del 8 con el 25.
  for (const g of [14, 19]) {
    assert.ok(
      regla.some(([c, p]) => c === colorTemperatura(g) && Math.abs(p - posicionEnRango(g, 8, 25)) < 0.1),
      `el color de ${g}° en su sitio`
    );
  }
  assert.match(degradadoTemperatura(18, 18), new RegExp(colorTemperatura(18)));
});

test('el barrido de la aguja arranca en el principio de la banda, sea cual sea la frecuencia', () => {
  const frecuencia = Number(leer('src/components/IndicativoRadio.tsx').match(/const FRECUENCIA = ([\d.]+)/)[1]);
  const css = leer('src/styles/global.css');
  const desde = Number(css.match(/@keyframes sintonizar\s*{\s*from\s*{\s*transform: translateX\((-?[\d.]+)px\)/)[1]);
  assert.equal(desde, -Math.round(posicionEnDial(frecuencia) * 10) / 10);
});

