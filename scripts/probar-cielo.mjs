// Las piezas de la página del tiempo que no dependen de MET: vientos, sol, luna, resumen y dibujos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curvaSuave, esDeNoche, faseLunar, fuerzaViento, glifoDe, resumenComarca, rutaLuna, solDelDia, vientoLocal, vientoMedio, vistaDe } from '../src/lib/cielo.ts';

const MIN = 60_000;
const cerca = (real, esperado, margen, que) =>
  assert.ok(Math.abs(real - esperado) <= margen, `${que}: ${new Date(real).toISOString()} frente a ${new Date(esperado).toISOString()}`);

test('el viento se llama como en la costa: levante, poniente, lebeche…', () => {
  assert.equal(vientoLocal(90).nombre, 'levante');
  assert.equal(vientoLocal(270).nombre, 'poniente');
  assert.equal(vientoLocal(225).nombre, 'lebeche');
  assert.equal(vientoLocal(0).nombre, 'tramontana');
  assert.equal(vientoLocal(359).nombre, 'tramontana');
  assert.equal(vientoLocal(45).nombre, 'gregal');
  assert.equal(vientoLocal(135).nombre, 'siroco');
  assert.equal(vientoLocal(180).nombre, 'mediodía');
  assert.equal(vientoLocal(315).nombre, 'mistral');
  assert.equal(vientoLocal(100).rumbo, 'E');
  assert.equal(vientoLocal(null), null);
});

test('la fuerza del viento con las palabras de AEMET', () => {
  assert.equal(fuerzaViento(3), 'en calma');
  assert.equal(fuerzaViento(14), 'flojo');
  assert.equal(fuerzaViento(32), 'moderado');
  assert.equal(fuerzaViento(55), 'fuerte');
  assert.equal(fuerzaViento(90), 'muy fuerte');
});

test('el viento de la comarca es la media de sus vientos como flechas, no de sus grados', () => {
  // Media de 350° y 10° es el norte, no el sur (180°) que daría sumar grados.
  const norte = vientoMedio([{ kmh: 20, grados: 350 }, { kmh: 20, grados: 10 }]);
  assert.equal(norte.grados, 0);
  assert.equal(norte.kmh, 20);
  const poniente = vientoMedio([{ kmh: 30, grados: 270 }, { kmh: 10, grados: 250 }, { kmh: null, grados: 90 }]);
  assert.ok(poniente.grados > 260 && poniente.grados < 270, String(poniente.grados));
  assert.equal(poniente.kmh, 20);
  assert.equal(vientoMedio([]), null);
});

test('la salida y la puesta del sol: Londres en el solsticio de verano', () => {
  const { salida, puesta } = solDelDia(Date.parse('2026-06-21T12:00:00Z'), 51.5074, -0.1278);
  cerca(salida, Date.parse('2026-06-21T03:43:00Z'), 3 * MIN, 'salida');
  cerca(puesta, Date.parse('2026-06-21T20:21:00Z'), 3 * MIN, 'puesta');
});

test('en Vera, a mediados de diciembre, el sol sale a las ocho y cuarto y se pone a las seis menos diez', () => {
  // A mano: mediodía solar 12:03 UTC (longitud y ecuación del tiempo) y medio arco diurno de 4 h 48 min.
  const { salida, puesta } = solDelDia(Date.parse('2026-12-16T12:00:00Z'), 37.2435, -1.8591);
  cerca(salida, Date.parse('2026-12-16T07:15:00Z'), 4 * MIN, 'salida');
  cerca(puesta, Date.parse('2026-12-16T16:51:00Z'), 4 * MIN, 'puesta');
});

test('la luna: nueva con el eclipse del 12 de agosto de 2026, llena con el del 3 de marzo', () => {
  const nueva = faseLunar(Date.parse('2026-08-12T17:40:00Z'));
  assert.ok(nueva.fraccion < 0.03 || nueva.fraccion > 0.97, String(nueva.fraccion));
  assert.equal(nueva.nombre, 'Luna nueva');
  const llena = faseLunar(Date.parse('2026-03-03T11:40:00Z'));
  assert.ok(Math.abs(llena.fraccion - 0.5) < 0.03, String(llena.fraccion));
  assert.equal(llena.nombre, 'Luna llena');
  assert.ok(llena.iluminada > 0.98);
  const creciente = faseLunar(Date.parse('2026-08-16T12:00:00Z'));
  assert.equal(creciente.nombre, 'Creciente');
});

test('el resumen de la comarca dice el cielo que manda y dónde hace más frío y más calor', () => {
  const filas = [
    { nombre: 'Vera', temperatura: 16, icono: 'sol' },
    { nombre: 'Taberno', temperatura: 11, icono: 'sol' },
    { nombre: 'Garrucha', temperatura: 17, icono: 'sol' },
    { nombre: 'Lubrín', temperatura: 12, icono: 'nubes' },
  ];
  assert.deepEqual(resumenComarca(filas), {
    cielo: 'Sol en casi toda la comarca',
    frio: { nombre: 'Taberno', temperatura: 11 },
    calor: { nombre: 'Garrucha', temperatura: 17 },
  });
  assert.equal(resumenComarca(filas.map((f) => ({ ...f, icono: 'sol' }))).cielo, 'Sol en toda la comarca');
  assert.equal(
    resumenComarca([...filas, { nombre: 'Turre', temperatura: 13, icono: 'lluvia' }, { nombre: 'Mojácar', temperatura: 14, icono: 'lluvia' }]).cielo,
    'Lluvia en Turre y Mojácar'
  );
  assert.equal(resumenComarca([]), null);
});

test('cada cielo tiene su dibujo, también cuando sólo llega la familia', () => {
  assert.equal(glifoDe('clearsky', 'sol'), 'despejado');
  assert.equal(glifoDe('fair', 'sol'), 'pocasNubes');
  assert.equal(glifoDe('partlycloudy', 'nubes'), 'entreNubes');
  assert.equal(glifoDe('cloudy', 'nubes'), 'nuboso');
  assert.equal(glifoDe('lightrainshowers', 'lluvia'), 'chubascos');
  assert.equal(glifoDe('lightrain', 'lluvia'), 'llovizna');
  assert.equal(glifoDe('heavyrain', 'lluvia'), 'lluvia');
  assert.equal(glifoDe('rainandthunder', 'tormenta'), 'tormenta');
  assert.equal(glifoDe('sleet', 'nieve'), 'nieve');
  assert.equal(glifoDe('fog', 'niebla'), 'niebla');
  assert.equal(glifoDe(null, 'lluvia'), 'lluvia');
  assert.equal(glifoDe(undefined, 'sol'), 'despejado');
});

const TIEMPO = {
  maxima: 17, minima: 9, cielo: 'Poco nuboso', icono: 'sol', simbolo: 'fair', lluviaMm: 0, vientoKmh: 22, vientoGrados: 270,
  ahora: { temperatura: 11, sensacion: 9, humedad: 80, vientoKmh: 14, vientoGrados: 250, simbolo: 'clearsky', noche: true, cielo: 'Despejado', icono: 'sol' },
  horas: [{ hora: '2026-12-16T19:00:00Z', temperatura: 11, simbolo: 'clearsky', noche: true, lluviaMm: 0.4, vientoKmh: 14, vientoGrados: 250 }],
  proximos: [{ fecha: '2026-12-17', maxima: 15, minima: 8, cielo: 'Lluvia', icono: 'lluvia', simbolo: 'rain', lluviaMm: 6.2, vientoKmh: 30, vientoGrados: 90 }],
};

test('lo que se pinta de un municipio depende del día elegido: ahora, hoy o uno de los próximos', () => {
  assert.deepEqual(vistaDe(TIEMPO, 'ahora'), {
    principal: 11, secundaria: null, glifo: 'despejado', noche: true, cielo: 'Despejado', vientoKmh: 14, vientoGrados: 250, lluviaMm: 0.4,
  });
  assert.deepEqual(vistaDe(TIEMPO, 'hoy'), {
    principal: 17, secundaria: 9, glifo: 'pocasNubes', noche: false, cielo: 'Poco nuboso', vientoKmh: 22, vientoGrados: 270, lluviaMm: 0,
  });
  assert.deepEqual(vistaDe(TIEMPO, '2026-12-17'), {
    principal: 15, secundaria: 8, glifo: 'lluvia', noche: false, cielo: 'Lluvia', vientoKmh: 30, vientoGrados: 90, lluviaMm: 6.2,
  });
  // Una respuesta guardada de antes, sin «ahora», enseña el día; un día que no está, nada.
  assert.equal(vistaDe({ ...TIEMPO, ahora: undefined }, 'ahora').principal, 17);
  assert.equal(vistaDe(TIEMPO, '2026-12-30'), null);
  assert.equal(vistaDe(null, 'hoy'), null);
});

test('la curva pasa por cada punto y no se inventa picos entre dos horas', () => {
  const puntos = [[0, 50], [10, 40], [20, 10], [30, 10], [40, 30]];
  const d = curvaSuave(puntos);
  assert.ok(d.startsWith('M0,50'), d);
  for (const [x, y] of puntos.slice(1)) assert.ok(d.includes(`${x},${y}`), `falta ${x},${y} en ${d}`);
  // Cada tramo es una Bézier cúbica: sus puntos de control quedan entre los dos extremos del tramo.
  const tramos = [...d.matchAll(/C([^C]+)/g)].map((m) => m[1].trim().split(/\s+/).map((p) => p.split(',').map(Number)));
  assert.equal(tramos.length, puntos.length - 1);
  tramos.forEach(([c1, c2], i) => {
    const [y0, y1] = [puntos[i][1], puntos[i + 1][1]].sort((a, b) => a - b);
    for (const c of [c1, c2]) assert.ok(c[1] >= y0 - 1e-9 && c[1] <= y1 + 1e-9, `tramo ${i}: ${c} fuera de [${y0}, ${y1}]`);
  });
  assert.equal(curvaSuave([[0, 1]]), 'M0,1');
  assert.equal(curvaSuave([]), '');
});

test('la luna se dibuja con su parte iluminada: a la derecha creciendo, a la izquierda menguando', () => {
  assert.equal(rutaLuna(0.005, 10), null);
  assert.match(rutaLuna(0.5, 10), /^M0,-10 A10,10 0 1 1 0,10 A10,10 0 1 1 0,-10Z$/);
  // Cuarto creciente: medio disco a la derecha, terminador recto.
  assert.equal(rutaLuna(0.25, 10), 'M0,-10 A10,10 0 0 1 0,10 A0,10 0 0 0 0,-10Z');
  // Cuarto menguante: medio disco a la izquierda.
  assert.equal(rutaLuna(0.75, 10), 'M0,-10 A10,10 0 0 0 0,10 A0,10 0 0 1 0,-10Z');
  // Creciente fina: el terminador se curva hacia la derecha (barrido 0); gibosa, hacia la izquierda (1).
  assert.match(rutaLuna(0.1, 10), /A[\d.]+,10 0 0 0 0,-10Z$/);
  assert.match(rutaLuna(0.4, 10), /A[\d.]+,10 0 0 1 0,-10Z$/);
});

test('de noche, el cielo sin nubes no se llama «sol»', () => {
  const filas = [{ nombre: 'Vera', temperatura: 9, icono: 'sol' }, { nombre: 'Turre', temperatura: 8, icono: 'sol' }];
  assert.equal(resumenComarca(filas, { noche: true }).cielo, 'Cielo despejado en toda la comarca');
  assert.equal(resumenComarca(filas).cielo, 'Sol en toda la comarca');
});

test('es de noche cuando el sol está bajo el horizonte, diga lo que diga el símbolo de MET', () => {
  // La niebla y el nublado no tienen variante de noche: por el símbolo no se sabe.
  const vera = [37.2435, -1.8591];
  assert.equal(esDeNoche(Date.parse('2026-12-16T22:00:00Z'), ...vera), true);
  assert.equal(esDeNoche(Date.parse('2026-12-16T12:00:00Z'), ...vera), false);
  assert.equal(esDeNoche(Date.parse('2026-12-17T07:00:00Z'), ...vera), true);
  assert.equal(esDeNoche(Date.parse('2026-12-17T07:30:00Z'), ...vera), false);
});
