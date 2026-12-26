// Pruebas de la predicción del tiempo (src/lib/tiempoMet.ts): cómo se resume la
// serie de MET Norway en días de Madrid y cómo se pide sin quedarse en blanco.
// Uso: node --test scripts/probar-tiempo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPrevision, diaLocal, fundirHoy, resumirAhora, resumirDias, resumirHoras, traducirSimbolo } from '../src/lib/tiempoMet.ts';

/* ---------------- Una serie de MET Norway hecha a mano ---------------- */

const HORA = 3600_000;

/**
 * Serie con la forma de la de MET: cada hora hasta `horarioHasta` y luego cada
 * seis, a las 0, 6, 12 y 18 UTC. `ajustes(t)` cambia lo que haga falta de un punto.
 */
function serie({ desde, horarioHasta, hasta, ajustes = () => ({}) }) {
  const puntos = [];
  for (let t = Date.parse(desde); t <= Date.parse(hasta); ) {
    const horario = t < Date.parse(horarioHasta);
    const iso = new Date(t).toISOString().replace('.000Z', 'Z');
    const base = {
      temperatura: 12, sensacion: 11, humedad: 70, viento: 2, rumbo: 90, uv: 1,
      simbolo1: 'fair_day', simbolo6: 'fair_day', lluvia1: 0, lluvia6: 0,
    };
    const v = { ...base, ...ajustes(iso) };
    const punto = {
      time: iso,
      data: {
        instant: {
          details: {
            air_temperature: v.temperatura, apparent_air_temperature: v.sensacion,
            relative_humidity: v.humedad, wind_speed: v.viento, wind_from_direction: v.rumbo,
            ultraviolet_index_clear_sky: v.uv,
          },
        },
        next_6_hours: { summary: { symbol_code: v.simbolo6 }, details: { precipitation_amount: v.lluvia6 } },
        next_12_hours: { summary: { symbol_code: v.simbolo6 }, details: {} },
        ...(horario ? { next_1_hours: { summary: { symbol_code: v.simbolo1 }, details: { precipitation_amount: v.lluvia1 } } } : {}),
      },
    };
    puntos.push(punto);
    t += horario ? HORA : 6 * HORA;
  }
  return puntos;
}

const invierno = (ajustes) =>
  serie({ desde: '2026-12-15T13:00:00Z', horarioHasta: '2026-12-18T00:00:00Z', hasta: '2026-12-24T18:00:00Z', ajustes });

/* ---------------------------- Las piezas ---------------------------- */

test('«ahora» es la hora en curso: su temperatura, su viento y su cielo, de noche si MET lo dice', () => {
  const datos = invierno((iso) =>
    iso === '2026-12-15T18:00:00Z'
      ? { temperatura: 9.6, sensacion: 7.2, humedad: 81, viento: 5, rumbo: 270, simbolo1: 'partlycloudy_night' }
      : {}
  );
  const ahora = resumirAhora(datos, Date.parse('2026-12-15T18:40:00Z'));
  assert.deepEqual(ahora, {
    temperatura: 10, sensacion: 7, humedad: 81, vientoKmh: 18, vientoGrados: 270,
    simbolo: 'partlycloudy', noche: true, cielo: 'Parcialmente nuboso', icono: 'nubes',
  });
  // Antes de que empiece la serie, el primer punto; sin serie, nada.
  assert.equal(resumirAhora(datos, Date.parse('2026-12-15T09:00:00Z')).temperatura, 12);
  assert.equal(resumirAhora([], Date.now()), null);
});

test('las próximas horas: una por hora desde la de ahora, con su lluvia y su viento', () => {
  const datos = invierno((iso) => (iso === '2026-12-15T20:00:00Z' ? { lluvia1: 0.6, simbolo1: 'lightrain', temperatura: 8.4 } : {}));
  const horas = resumirHoras(datos, Date.parse('2026-12-15T18:40:00Z'));
  assert.equal(horas.length, 24);
  assert.equal(horas[0].hora, '2026-12-15T18:00:00Z');
  assert.deepEqual(horas[2], {
    hora: '2026-12-15T20:00:00Z', temperatura: 8, simbolo: 'lightrain', noche: false, lluviaMm: 0.6, vientoKmh: 7, vientoGrados: 90,
  });
  // Donde la serie pasa a ser de seis en seis horas, se acaba: no se inventan horas.
  const tarde = resumirHoras(datos, Date.parse('2026-12-17T12:10:00Z'));
  assert.equal(tarde.length, 12);
  assert.equal(tarde.at(-1).hora, '2026-12-17T23:00:00Z');
});

test('cada día lleva el símbolo fino de su cielo y el rumbo del viento en grados', () => {
  const datos = invierno(() => ({ simbolo1: 'clearsky_day', simbolo6: 'clearsky_day', rumbo: 250 }));
  const [hoy] = resumirDias(datos, '2026-12-15');
  assert.equal(hoy.simbolo, 'clearsky');
  assert.equal(hoy.vientoGrados, 250);
  assert.equal(hoy.vientoDireccion, 'O');
});

test('el día de cada punto es el de Madrid: las 23:00 UTC de diciembre ya son el día siguiente', () => {
  assert.equal(diaLocal('2026-12-16T22:00:00Z'), '2026-12-16');
  assert.equal(diaLocal('2026-12-16T23:00:00Z'), '2026-12-17');
  assert.equal(diaLocal('2026-07-16T22:00:00Z'), '2026-07-17');
});

test('los símbolos de MET se dicen en español y caen en las seis familias del mapa', () => {
  assert.deepEqual(pick(traducirSimbolo('partlycloudy_day')), { cielo: 'Parcialmente nuboso', icono: 'nubes' });
  assert.deepEqual(pick(traducirSimbolo('clearsky_night')), { cielo: 'Despejado', icono: 'sol' });
  assert.deepEqual(pick(traducirSimbolo('lightrainshowers_day')), { cielo: 'Chubascos débiles', icono: 'lluvia' });
  assert.deepEqual(pick(traducirSimbolo('rainandthunder')), { cielo: 'Lluvia con tormenta', icono: 'tormenta' });
  assert.deepEqual(pick(traducirSimbolo('heavysnow')), { cielo: 'Nieve intensa', icono: 'nieve' });
  assert.deepEqual(pick(traducirSimbolo('fog')), { cielo: 'Niebla', icono: 'niebla' });
  // Lo desconocido no se inventa.
  assert.deepEqual(pick(traducirSimbolo('algo_nuevo')), { cielo: null, icono: 'nubes' });
  assert.ok(traducirSimbolo('rainandthunder').gravedad > traducirSimbolo('heavyrain').gravedad);
  assert.ok(traducirSimbolo('lightrain').gravedad > traducirSimbolo('fog').gravedad);
  assert.ok(traducirSimbolo('cloudy').gravedad > traducirSimbolo('fair_day').gravedad);
});
const pick = ({ cielo, icono }) => ({ cielo, icono });

test('cada día se resume con sus extremos, su lluvia y el viento más fuerte, en hora de Madrid', () => {
  const dias = resumirDias(
    invierno((t) => {
      if (t === '2026-12-16T14:00:00Z') return { temperatura: 19.4, sensacion: 18.6, humedad: 55, uv: 2.6 };
      if (t === '2026-12-16T06:00:00Z') return { temperatura: 6.6, sensacion: 4.2, humedad: 93 };
      // 00:00 de Madrid del 17: es del 17, no del 16.
      if (t === '2026-12-16T23:00:00Z') return { temperatura: 2 };
      if (t === '2026-12-16T09:00:00Z') return { lluvia1: 0.4, simbolo1: 'lightrain' };
      if (t === '2026-12-16T10:00:00Z') return { lluvia1: 0.35, simbolo1: 'lightrain' };
      if (t === '2026-12-16T16:00:00Z') return { viento: 7.5, rumbo: 225 };
      return {};
    }),
    '2026-12-15'
  );
  assert.deepEqual(dias.map((d) => d.fecha), ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']);
  const d16 = dias[1];
  assert.equal(d16.maxima, 19);
  assert.equal(d16.minima, 7);
  assert.equal(d16.sensacionMax, 19);
  assert.equal(d16.sensacionMin, 4);
  assert.equal(d16.humedadMax, 93);
  assert.equal(d16.humedadMin, 55);
  assert.equal(d16.uvMax, 3);
  assert.equal(d16.lluviaMm, 0.8);
  assert.equal(d16.vientoKmh, 27);
  assert.equal(d16.vientoDireccion, 'SO');
  assert.equal(d16.icono, 'lluvia');
  assert.equal(dias[2].minima, 2);
});

test('el cielo del día: la lluvia o la tormenta mandan; si no, el cielo de las horas de luz', () => {
  const dias = resumirDias(
    invierno((t) => {
      // Día 19 (cada seis horas): nuboso de 07 a 13, tormenta de 19 a 01.
      if (t === '2026-12-19T06:00:00Z') return { simbolo6: 'cloudy' };
      if (t === '2026-12-19T18:00:00Z') return { simbolo6: 'rainshowersandthunder_night', lluvia6: 3.2 };
      // Día 18: niebla de madrugada, nuboso por la tarde y nada de lluvia.
      if (t === '2026-12-18T00:00:00Z') return { simbolo6: 'fog' };
      if (t === '2026-12-18T12:00:00Z') return { simbolo6: 'partlycloudy_day' };
      return {};
    }),
    '2026-12-15'
  );
  const porFecha = Object.fromEntries(dias.map((d) => [d.fecha, d]));
  assert.equal(porFecha['2026-12-19'].icono, 'tormenta');
  assert.equal(porFecha['2026-12-19'].lluviaMm, 3.2);
  // La niebla de las cuatro de la madrugada no hace del día un día de niebla.
  assert.equal(porFecha['2026-12-18'].icono, 'nubes');
  assert.equal(porFecha['2026-12-18'].cielo, 'Parcialmente nuboso');
  assert.equal(porFecha['2026-12-17'].icono, 'sol');
});

test('a partir de mañana el resumen empieza por el día de hoy aunque la serie traiga horas de ayer', () => {
  const dias = resumirDias(invierno(), '2026-12-17');
  assert.equal(dias[0].fecha, '2026-12-17');
  assert.equal(dias.length, 5);
});

test('lo que ya pasó hoy no se pierde al volver a pedir: la máxima de la tarde sigue siendo la de hoy', () => {
  const manana = { fecha: '2026-12-15', maxima: 19, minima: 8, sensacionMax: 18, sensacionMin: 6, humedadMax: 90, humedadMin: 50,
    uvMax: 3, lluviaMm: 0.6, vientoKmh: 20, vientoDireccion: 'E', cielo: 'Lluvia débil', icono: 'lluvia', gravedad: 6 };
  const noche = { fecha: '2026-12-15', maxima: 14, minima: 9, sensacionMax: 13, sensacionMin: 8, humedadMax: 95, humedadMin: 70,
    uvMax: 0, lluviaMm: 0, vientoKmh: 25, vientoDireccion: 'N', cielo: 'Poco nuboso', icono: 'sol', gravedad: 1 };
  const hoy = fundirHoy(noche, manana);
  assert.equal(hoy.maxima, 19);
  assert.equal(hoy.minima, 8);
  assert.equal(hoy.humedadMax, 95);
  assert.equal(hoy.humedadMin, 50);
  assert.equal(hoy.uvMax, 3);
  assert.equal(hoy.lluviaMm, 0.6);
  assert.equal(hoy.vientoKmh, 25);
  assert.equal(hoy.vientoDireccion, 'N');
  assert.equal(hoy.icono, 'lluvia');
  // De otro día no se funde nada.
  assert.deepEqual(fundirHoy(noche, { ...manana, fecha: '2026-12-14' }), noche);
});

/* ------------------------- Cómo se pide ------------------------- */

const MUNICIPIOS = [
  { codigo: '04100', nombre: 'Vera', lat: 37.2454, lon: -1.8634 },
  { codigo: '04064', nombre: 'Mojácar', lat: 37.14013, lon: -1.85114 },
];

/** Un MET de mentira: cuenta las peticiones y responde lo que se le diga. */
function metFalso() {
  const peticiones = [];
  let responder = () => ({ estado: 200 });
  let puerta = null;
  let abrir = () => {};
  const pedir = async (url, opciones) => {
    const direccion = new URL(url);
    const cabeceras = new Headers(opciones?.headers);
    peticiones.push({ direccion, cabeceras });
    if (puerta) await puerta;
    const { estado, cuerpo = { properties: { timeseries: invierno() } }, expira = 30 * 60_000 } = responder(direccion);
    if (estado === 'red') throw new TypeError('fetch failed');
    return new Response(estado === 200 ? JSON.stringify(cuerpo) : null, {
      status: estado,
      headers: {
        'last-modified': 'Tue, 15 Dec 2026 13:32:57 GMT',
        expires: new Date(reloj.ahora + expira).toUTCString(),
      },
    });
  };
  return {
    peticiones,
    pedir,
    siResponde: (f) => (responder = f),
    // Deja las respuestas en espera, para ver qué pasa mientras MET tarda.
    retener: () => (puerta = new Promise((r) => (abrir = r))),
    soltar: () => { puerta = null; abrir(); },
  };
}
const reloj = { ahora: Date.parse('2026-12-15T13:40:00Z') };

test('se pide cada municipio a MET con nombre propio y coordenadas de cuatro decimales', async () => {
  reloj.ahora = Date.parse('2026-12-15T13:40:00Z');
  const met = metFalso();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'Prueba/1.0 (+https://e.example)' });
  const tiempos = await prevision.predecir();
  assert.equal(met.peticiones.length, 2);
  for (const { direccion, cabeceras } of met.peticiones) {
    assert.equal(direccion.origin + direccion.pathname, 'https://api.met.no/weatherapi/locationforecast/2.0/complete');
    assert.equal(cabeceras.get('user-agent'), 'Prueba/1.0 (+https://e.example)');
  }
  assert.equal(met.peticiones[1].direccion.searchParams.get('lat'), '37.1401');
  assert.equal(met.peticiones[1].direccion.searchParams.get('lon'), '-1.8511');
  assert.deepEqual(tiempos.map((t) => t.codigo), ['04100', '04064']);
  const vera = tiempos[0];
  assert.equal(vera.municipio, 'Vera');
  assert.equal(vera.maxima, 12);
  assert.equal(vera.icono, 'sol');
  assert.equal(vera.proximos.length, 4);
  assert.equal(vera.proximos[0].fecha, '2026-12-16');
  assert.equal(vera.proximos[0].simbolo, 'fair');
  assert.equal(vera.simbolo, 'fair');
  assert.equal(vera.ahora.temperatura, 12);
  assert.equal(vera.horas.length, 24);
  assert.equal(typeof vera.actualizado, 'string');
});

test('mientras dura la predicción no se vuelve a pedir, y luego se pregunta «¿ha cambiado?»', async () => {
  reloj.ahora = Date.parse('2026-12-15T13:40:00Z');
  const met = metFalso();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1' });
  await prevision.predecir();
  reloj.ahora += 10 * 60_000;
  await prevision.predecir();
  assert.equal(met.peticiones.length, 2, 'dentro de su vigencia no se pide nada');

  reloj.ahora += 40 * 60_000;
  met.siResponde(() => ({ estado: 304 }));
  const antes = met.peticiones.length;
  const tiempos = await prevision.predecir();
  await prevision.alTerminar();
  const nuevas = met.peticiones.slice(antes);
  assert.equal(nuevas.length, 2);
  for (const { cabeceras } of nuevas) assert.equal(cabeceras.get('if-modified-since'), 'Tue, 15 Dec 2026 13:32:57 GMT');
  // Con un 304 se sigue enseñando lo que había.
  assert.equal(tiempos.length, 2);
  assert.equal((await prevision.predecir())[0].maxima, 12);
});

test('con datos caducados se responde al momento con lo que hay y se actualiza por detrás', async () => {
  reloj.ahora = Date.parse('2026-12-15T13:40:00Z');
  const met = metFalso();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1' });
  await prevision.predecir();
  reloj.ahora += 60 * 60_000;
  met.retener();
  const tiempos = await prevision.predecir();
  assert.equal(tiempos.length, 2, 'no espera a MET: devuelve lo que tenía');
  assert.equal(met.peticiones.length, 4, 'pero ya le ha preguntado');
  met.soltar();
  await prevision.alTerminar();
});

test('si un municipio falla se queda con su predicción anterior y no se insiste hasta pasado un rato', async () => {
  reloj.ahora = Date.parse('2026-12-15T13:40:00Z');
  const met = metFalso();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1' });
  await prevision.predecir();
  reloj.ahora += 60 * 60_000;
  met.siResponde((d) => (d.searchParams.get('lat') === '37.1401' ? { estado: 'red' } : { estado: 503 }));
  await prevision.predecir();
  await prevision.alTerminar();
  const tiempos = await prevision.predecir();
  assert.deepEqual(tiempos.map((t) => t.maxima), [12, 12], 'los dos conservan lo de antes');
  const antes = met.peticiones.length;
  reloj.ahora += 60_000;
  await prevision.predecir();
  await prevision.alTerminar();
  assert.equal(met.peticiones.length, antes, 'un minuto después de un fallo no se vuelve a pedir');
  reloj.ahora += 10 * 60_000;
  met.siResponde(() => ({ estado: 200 }));
  await prevision.predecir();
  await prevision.alTerminar();
  assert.equal(met.peticiones.length, antes + 2, 'pasado el descanso, sí');
});

test('sin nada guardado y con MET caído, la respuesta es una lista vacía, no un error', async () => {
  reloj.ahora = Date.parse('2026-12-15T13:40:00Z');
  const met = metFalso();
  met.siResponde(() => ({ estado: 'red' }));
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1' });
  assert.deepEqual(await prevision.predecir(), []);
});

test('recién arrancada y con MET colgado, la página no espera medio minuto: sale sin tiempo y se carga por detrás (26-dic)', async () => {
  const met = metFalso();
  met.retener();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1', esperaMs: 30 });
  const antes = performance.now();
  assert.deepEqual(await prevision.predecir(), []);
  assert.ok(performance.now() - antes < 500);
  met.soltar();
  await prevision.alTerminar();
  assert.equal((await prevision.predecir()).length, MUNICIPIOS.length);
});

test('pasada la medianoche, el «hoy» es el día nuevo aunque MET diga que no ha cambiado nada', async () => {
  reloj.ahora = Date.parse('2026-12-15T22:40:00Z');
  const met = metFalso();
  const prevision = crearPrevision({ municipios: MUNICIPIOS, pedir: met.pedir, ahora: () => reloj.ahora, agente: 'P/1' });
  assert.equal((await prevision.predecir())[0].proximos[0].fecha, '2026-12-16');
  reloj.ahora = Date.parse('2026-12-16T00:30:00Z'); // 01:30 en Madrid del 16
  met.siResponde(() => ({ estado: 304 }));
  await prevision.predecir();
  await prevision.alTerminar();
  const [vera] = await prevision.predecir();
  assert.equal(vera.proximos[0].fecha, '2026-12-17');
});

/* -------------------- El municipio de la cabecera -------------------- */

import {
  MUNICIPIO_TIEMPO_POR_DEFECTO,
  MUNICIPIOS_TIEMPO,
  validarMunicipioTiempo,
} from '../src/data/municipiosTiempo.ts';
import { MUNICIPIOS_LEVANTE } from '../src/data/levante.ts';

test('el municipio de la cabecera sólo puede ser uno de los catorce del mapa, y de fábrica es Vera', () => {
  // Almería capital no está en el mapa: la cabecera enseñaba Antas sin avisar.
  assert.equal(validarMunicipioTiempo('04013'), null);
  assert.equal(validarMunicipioTiempo('04620'), null, 'el código postal de Vera no vale');
  assert.equal(validarMunicipioTiempo(' 04064 '), '04064');
  assert.equal(MUNICIPIO_TIEMPO_POR_DEFECTO, '04100');
  assert.deepEqual(
    MUNICIPIOS_TIEMPO.map((m) => m.codigo).sort(),
    MUNICIPIOS_LEVANTE.map((m) => m.codigo).sort(),
    'la lista para elegir es la del mapa'
  );
  for (const m of MUNICIPIOS_TIEMPO) {
    assert.equal(m.nombre, MUNICIPIOS_LEVANTE.find((l) => l.codigo === m.codigo).nombre);
  }
});
