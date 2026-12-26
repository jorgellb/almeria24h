// Pruebas de la agenda (src/lib/eventos.ts): qué se pide a la fuente, cómo se
// limpian sus textos y cómo se reparte lo que ya ha empezado.
// Uso: node --test scripts/probar-agenda.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aEvento,
  atributosDeFotoDeEvento,
  fechaConZona,
  hoyEnEspana,
  limpiar,
  obtenerAgenda,
  repartirAgenda,
  vaciaPorFallo,
} from '../src/lib/eventos.ts';

test('los textos de la fuente salen con sus símbolos, no con «&#8211;» a la vista', () => {
  assert.equal(limpiar('Patinaje en Mojácar &#8211; mes de diciembre'), 'Patinaje en Mojácar – mes de diciembre');
  assert.equal(
    limpiar('<p>Ruta &#8220;Las Huertas&#8221;&hellip; &amp; m&aacute;s&nbsp;</p>'),
    'Ruta “Las Huertas”… & más'
  );
  assert.equal(limpiar('L&#x2019;Aube &laquo;Noche&raquo; &ndash; 20&nbsp;&euro;'), 'L’Aube «Noche» – 20 €');
});

test('lo que llega escapado dos veces se descodifica una sola vez, y lo desconocido se deja', () => {
  assert.equal(limpiar('Tres &amp;#8211; cuatro'), 'Tres &#8211; cuatro');
  assert.equal(limpiar('a &inventada; b'), 'a &inventada; b');
  assert.equal(limpiar('<b> </b>'), null);
});

test('una ficha de la fuente pasa a evento con el título limpio y el municipio', () => {
  const evento = aEvento({
    id: 7,
    title: 'Patinaje en Mojácar &#8211; mes de diciembre',
    url: 'https://www.turismolevantealmeriense.es/event/patinaje/',
    start_date: '2026-11-07 10:00:00',
    end_date: '2027-03-27 20:00:00',
    all_day: false,
    categories: [{ name: 'Moj&aacute;car' }],
    venue: [],
    cost: '',
    excerpt: '<p>Pista &#8220;sobre hielo&#8221;</p>',
  });
  assert.equal(evento.titulo, 'Patinaje en Mojácar – mes de diciembre');
  assert.equal(evento.municipio, 'Mojácar');
  assert.equal(evento.dia, '2026-11-07');
  assert.equal(evento.diaFin, '2027-03-27');
  assert.equal(evento.resumen, 'Pista “sobre hielo”');
  assert.equal(evento.lugar, null);
});

const ev = (id, dia, diaFin = null, hora = '18:00') => ({
  id, titulo: id, url: 'https://e.example/', imagen: null, copias: [], dia, hora, diaFin, todoElDia: false,
  municipio: 'Mojácar', lugar: null, direccion: null, coste: null, resumen: null,
});

test('lo empezado que sigue abierto va a «Ya en marcha», y lo que empieza hoy o después, a los meses', () => {
  const hoy = '2026-12-15';
  const { enMarcha, proximos } = repartirAgenda(
    [
      ev('temporada-larga', '2026-11-08', '2027-05-30'),
      ev('teatro-otono', '2026-10-09', '2027-01-02'),
      ev('hoy', '2026-12-15'),
      ev('mercado', '2026-12-18', '2026-12-20'),
      ev('acabo-ayer', '2026-12-01', '2026-12-14'),
    ],
    hoy
  );
  // Primero lo que acaba antes: es lo que hay que darse prisa en ver.
  assert.deepEqual(enMarcha.map((e) => e.id), ['teatro-otono', 'temporada-larga']);
  assert.deepEqual(proximos.map((e) => e.id), ['hoy', 'mercado']);
});

test('la hora de los datos para Google lleva la zona de Madrid: +01:00 en invierno, +02:00 en verano', () => {
  assert.equal(fechaConZona('2026-12-18', '18:00'), '2026-12-18T18:00:00+01:00');
  assert.equal(fechaConZona('2026-08-11', '11:00'), '2026-08-11T11:00:00+02:00');
  // El día del cambio de hora de primavera (29 de marzo de 2026, a las 2 pasan a ser las 3).
  assert.equal(fechaConZona('2026-03-29', '01:30'), '2026-03-29T01:30:00+01:00');
  assert.equal(fechaConZona('2026-03-29', '12:00'), '2026-03-29T12:00:00+02:00');
  assert.equal(fechaConZona('2026-12-18', null), '2026-12-18');
});

test('recién arrancada y con la fuente caída, no se la llama en cada visita (26-dic)', async () => {
  const original = globalThis.fetch;
  const avisos = console.error;
  const real = Date.now;
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas += 1;
    throw new Error('fuente caída');
  };
  console.error = () => {};
  try {
    for (let i = 0; i < 5; i++) assert.equal(vaciaPorFallo(await obtenerAgenda()), true);
    assert.equal(llamadas, 1);
    // Pasado el minuto se vuelve a intentar. Con la fuente colgada tampoco se espera a que acabe.
    Date.now = () => real() + 61_000;
    globalThis.fetch = () => {
      llamadas += 1;
      return new Promise((_, mal) => setTimeout(() => mal(new Error('colgada')), 4000));
    };
    const antes = performance.now();
    assert.equal(vaciaPorFallo(await obtenerAgenda()), true);
    assert.ok(performance.now() - antes < 3500, 'no espera a la fuente colgada');
    assert.equal(llamadas, 2);
    await new Promise((r) => setTimeout(r, 1500));
  } finally {
    globalThis.fetch = original;
    console.error = avisos;
    Date.now = real;
  }
  // Y deja el minuto de pausa atrás para las pruebas siguientes.
  Date.now = () => real() + 130_000;
});

test('a la fuente se le piden también las citas que siguen en marcha, y todas sus páginas', async () => {
  const hoy = hoyEnEspana();
  const pedidas = [];
  const crudo = (id, inicio, fin) => ({
    id, title: `Evento ${id}`, url: `https://www.turismolevantealmeriense.es/event/${id}/`,
    start_date: inicio, end_date: fin, all_day: false, categories: [{ name: 'Turre' }], venue: [],
  });
  const paginas = {
    1: { total: 3, total_pages: 2, events: [crudo(1, '2020-01-01 10:00:00', '2099-01-02 20:00:00'), crudo(2, '2099-02-01 18:00:00', '2099-02-01 20:00:00')] },
    2: { total: 3, total_pages: 2, events: [crudo(3, '2020-01-01 10:00:00', '2020-01-02 10:00:00')] },
  };
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const direccion = new URL(String(url));
    pedidas.push(direccion);
    const pagina = paginas[direccion.searchParams.get('page') ?? '1'];
    return new Response(JSON.stringify(pagina), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const agenda = await obtenerAgenda();
    assert.equal(pedidas.length, 2);
    for (const direccion of pedidas) assert.equal(direccion.searchParams.get('ends_after'), hoy);
    assert.deepEqual(pedidas.map((d) => d.searchParams.get('page')), ['1', '2']);
    // La 3 acabó en 2020: no sale. La 1 empezó en 2020 pero sigue abierta: sí.
    assert.deepEqual(agenda.eventos.map((e) => e.id), ['1', '2']);
    assert.equal(agenda.falloOrigen, false);
  } finally {
    globalThis.fetch = original;
  }
});

test('con la fuente caída no se la vuelve a llamar en cada visita: se espera un minuto', async () => {
  // La prueba anterior dejó una agenda en memoria; se hace caducar adelantando el reloj.
  const real = Date.now;
  Date.now = () => real() + 16 * 60_000;
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas += 1;
    throw new Error('fuente caída');
  };
  const avisos = console.error;
  console.error = () => {};
  try {
    const primera = await obtenerAgenda();
    assert.ok(primera.eventos.length > 0, 'se sirve la copia que había');
    await new Promise((r) => setTimeout(r, 20));
    for (let i = 0; i < 5; i++) await obtenerAgenda();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(llamadas, 1, 'una sola llamada a la fuente caída, no una por visita');
  } finally {
    globalThis.fetch = original;
    console.error = avisos;
    Date.now = real;
  }
});

test('una agenda vacía por un fallo de la fuente se reconoce (para no guardarla en caché); una vieja con eventos, no', () => {
  const base = { municipios: [], actualizado: '2026-12-20T10:00:00.000Z' };
  assert.equal(vaciaPorFallo({ ...base, eventos: [], falloOrigen: true }), true);
  assert.equal(vaciaPorFallo({ ...base, eventos: [{ id: '1' }], falloOrigen: true }), false);
  assert.equal(vaciaPorFallo({ ...base, eventos: [], falloOrigen: false }), false);
});

test('una cita a las 00:00 que no es «todo el día» es que la fuente no puso hora', () => {
  const evento = aEvento({
    id: 9, title: 'Programación teatro', url: 'https://e.example/', start_date: '2026-10-09 00:00:00',
    end_date: '2027-01-02 23:59:00', all_day: false, categories: [], venue: [],
  });
  assert.equal(evento.hora, null);
  assert.equal(evento.todoElDia, false);
  assert.equal(aEvento({ id: 10, title: 'Mercado', start_date: '2026-12-18 18:00:00', all_day: false }).hora, '18:00');
});

test('la foto del evento trae sus copias reducidas, de menor a mayor, para que el navegador elija', () => {
  // 17-dic: la agenda bajaba 14 MB de carteles enteros para enseñarlos a 176 px.
  const B = 'https://www.turismolevantealmeriense.es/wp-content/uploads/2026/08/cartel';
  const evento = aEvento({
    id: 8,
    title: 'Cartel',
    start_date: '2026-12-18 18:00:00',
    image: {
      url: `${B}.jpg`,
      width: 1145,
      height: 1600,
      sizes: {
        medium: { width: 215, height: 300, url: `${B}-215x300.jpg` },
        large: { width: 733, height: 1024, url: `${B}-733x1024.jpg` },
        // Recortada en cuadrado: es otra imagen, no una copia más pequeña.
        thumbnail: { width: 150, height: 150, url: `${B}-150x150.jpg` },
        medium_large: { width: 768, height: 1073, url: `${B}-768x1073.jpg` },
        '1536x1536': { width: 1099, height: 1536, url: `${B}-1099x1536.jpg` },
      },
    },
  });
  // La original se queda: es la que va en los datos para Google.
  assert.equal(evento.imagen, `${B}.jpg`);
  assert.deepEqual(evento.copias, [
    { url: `${B}-215x300.jpg`, ancho: 215 },
    { url: `${B}-733x1024.jpg`, ancho: 733 },
    { url: `${B}-768x1073.jpg`, ancho: 768 },
    { url: `${B}-1099x1536.jpg`, ancho: 1099 },
    { url: `${B}.jpg`, ancho: 1145 },
  ]);
});

test('sin copias reducidas, o con copias raras, la foto va sola', () => {
  const base = { id: 9, title: 'Sin copias', start_date: '2026-12-18 18:00:00' };
  assert.deepEqual(aEvento({ ...base }).copias, []);
  assert.deepEqual(aEvento({ ...base, image: 'https://e.example/a.jpg' }).copias, []);
  assert.deepEqual(
    aEvento({
      ...base,
      image: {
        url: 'https://e.example/a.jpg',
        sizes: {
          rara: { width: 'ancho', height: 300, url: 'https://e.example/a-x.jpg' },
          mala: { width: 200, height: 300, url: 'javascript:alert(1)' },
        },
      },
    }).copias,
    []
  );
});

test('la foto de la tarjeta se pide reducida y en WebP a la web; si no es de turismo, con las copias de la fuente', () => {
  // 17-dic: en el móvil el navegador elegía la copia PNG de 768 px de la fuente (1 MB el cartel de Mojácar).
  const B = 'https://www.turismolevantealmeriense.es/wp-content/uploads/2026/12/MYC27';
  const deTurismo = aEvento({
    id: 10,
    title: 'Mojácar',
    start_date: '2026-12-18 18:00:00',
    image: { url: `${B}.png`, width: 1145, height: 1600, sizes: { medium: { width: 215, height: 300, url: `${B}-215x300.png` } } },
  });
  const { srcset, sizes } = atributosDeFotoDeEvento(deTurismo);
  assert.match(srcset, /^\/foto\/turismo\/160\/2026\/12\/MYC27\.png 160w, /);
  assert.match(srcset, /\/foto\/turismo\/800\/2026\/12\/MYC27\.png 800w/);
  assert.equal(sizes, '(min-width: 640px) 11rem, 256px');

  const deFuera = aEvento({
    id: 11,
    title: 'Otro sitio',
    start_date: '2026-12-18 18:00:00',
    image: { url: 'https://e.example/a.jpg', width: 1000, height: 1000, sizes: { m: { width: 300, height: 300, url: 'https://e.example/a-300x300.jpg' } } },
  });
  assert.deepEqual(atributosDeFotoDeEvento(deFuera), {
    srcset: 'https://e.example/a-300x300.jpg 300w, https://e.example/a.jpg 1000w',
    sizes: '(min-width: 640px) 11rem, 256px',
  });
  assert.deepEqual(atributosDeFotoDeEvento(aEvento({ id: 12, title: 'Sin foto', start_date: '2026-12-18 18:00:00' })), {});
});
