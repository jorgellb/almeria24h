// El archivo sonoro como botonera de cabina (19-dic). Jorge pidió que se vieran
// claros los días y, sobre la fecha, «por el día del título»: un programa que la
// redacción sube a la mañana siguiente va al día que dice su título.
// Uso: node --test scripts/probar-archivo-sonoro.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  armarArchivo,
  audioDe,
  cartuchosDelDia,
  cuentaDelMes,
  diaDeEmision,
  duracionCorta,
  fechaDeEmisionLarga,
  fechaDePortada,
  fechaDelTitulo,
  leerAncla,
  nombreDelCartucho,
  nombreDelMes,
  ordenarDelDia,
  parteDeDosHoras,
  rotuloDelReloj,
  ultimosDias,
} from '../src/lib/podcast/calendario.ts';
import { CLAVE_RELEVO, crearRelevo, leerRelevo } from '../src/lib/podcast/relevo.ts';
import { caerNivel, LEDS_VU, ledsDeNivel } from '../src/lib/radio/vumetro.ts';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/* El tipo, como lo deduce la web (tipoDelTitulo, en episodios.ts). */
const tipoDe = (titulo) => {
  const t = titulo.toUpperCase();
  return t.includes('AGENDA') ? 'agenda' : t.includes('INFORMATIVO') ? 'informativo' : 'otro';
};

let siguienteId = 1;
const episodio = (titulo, publicadoEn, duracionS = 600) => ({
  id: siguienteId++,
  slug: titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  titulo,
  tipo: tipoDe(titulo),
  duracionS,
  publicadoEn,
});

/* Los 695 publicados con audio el 19-dic-2026, sacados del gestor en solo lectura. */
const reales = JSON.parse(leer('scripts/datos/podcast-2026-12-19.json')).map(([t, f]) => episodio(t, f, 3600));

test('la fecha del título: dd/mm/aaaa válida y nada más', () => {
  assert.equal(fechaDelTitulo('Informativo 01/12/2026'), '2026-12-01');
  assert.equal(fechaDelTitulo('Agenda Cultural 2/3/2026'), '2026-03-02');
  for (const t of [
    'Informativo 14-05-2025',
    'Informativo 22/12-/2025',
    'Informativo 15/05/25',
    'Agenda Cultural 13/10/026',
    'Agenda Cultural',
    'Informativo 31/02/2026',
    'Informativo 101/12/2026',
  ]) {
    assert.equal(fechaDelTitulo(t), null, t);
  }
});

test('el día de emisión: el del título si cae entre 7 días antes y el día de publicación (Madrid)', () => {
  assert.equal(diaDeEmision('Informativo 01/12/2026', '2026-12-02T08:45:00Z'), '2026-12-01');
  assert.equal(diaDeEmision('Agenda Cultural 23/10/2026', '2026-10-24T09:00:00Z'), '2026-10-23');
  assert.equal(diaDeEmision('Informativo 31/03/2025', '2025-04-01T09:30:48Z'), '2025-03-31');
  assert.equal(diaDeEmision('Informativo 18/12/2026', '2026-12-25T09:00:00Z'), '2026-12-18', 'siete días justos');
  assert.equal(diaDeEmision('Informativo 17/12/2026', '2026-12-25T09:00:00Z'), '2026-12-25', 'ocho días: errata');
  // Errata lejana: se queda el día de publicación.
  assert.equal(diaDeEmision('Informativo 14/11/2026', '2026-12-14T19:00:00Z'), '2026-12-14');
  assert.equal(diaDeEmision('Informativo 19/02/2025', '2025-05-20T18:00:00Z'), '2025-05-20');
  assert.equal(diaDeEmision('Informativo 24/06/2026', '2026-02-24T18:00:00Z'), '2026-02-24', 'título en el futuro');
  // Sin fecha legible.
  assert.equal(diaDeEmision('Informativo 14-05-2025', '2025-05-14T18:00:00Z'), '2025-05-14');
  // La medianoche de Madrid: las 23:30 UTC del 1-dic ya son el día 2 aquí.
  assert.equal(diaDeEmision('Agenda Cultural', '2026-12-01T23:30:00Z'), '2026-12-02');
  // En verano Madrid va dos horas por delante: las 22:30 UTC del 30 de junio ya son el 1 de julio.
  assert.equal(diaDeEmision('Agenda Cultural', '2026-06-30T22:30:00Z'), '2026-07-01');
  assert.equal(diaDeEmision('Agenda Cultural', '2026-06-30T21:30:00Z'), '2026-06-30');
  assert.equal(diaDeEmision('Informativo 18/12/2026', null), null);
  assert.equal(diaDeEmision('Informativo 18/12/2026', 'no es una fecha'), null);
});

test('el archivo real: 360 días, ninguno en fin de semana, del 31-mar-2025 al 18-dic-2026', () => {
  const a = armarArchivo(reales);
  assert.equal(a.total, 695);
  assert.equal(a.horas, 695);
  assert.equal(a.primerDia, '2025-03-31');
  assert.equal(a.ultimoDia, '2026-12-18');
  assert.equal(a.meses.length, 22);
  assert.equal(a.meses[0].clave, '2025-03');
  assert.equal(a.mesInicial, '2026-12');
  const encendidas = a.meses.flatMap((m) => m.semanas.flat()).filter((t) => t.estado === 'encendida');
  assert.equal(encendidas.length, 360);
  assert.ok(encendidas.every((t) => t.diaSemana <= 5), 'ningún programa en sábado ni domingo');
  assert.ok(a.meses.every((m) => m.columnas.join() === '1,2,3,4,5'));
  assert.deepEqual(a.meses.filter((m) => m.vacio).map((m) => m.clave), ['2025-08', '2026-08']);
  assert.equal(
    a.meses.reduce((n, m) => n + m.emisiones, 0),
    695,
    'ningún programa se pierde'
  );
  assert.equal(a.maxCartuchos, 3);
  // El 1-dic recupera su informativo, subido el 2 por la mañana.
  const dic = a.meses.at(-1);
  const uno = dic.semanas.flat().find((t) => t.dia === '2026-12-01');
  assert.deepEqual(uno.programas.map((p) => p.titulo), ['Informativo 01/12/2026']);
  // Marzo de 2025: solo el 31 está encendido; lo anterior, fuera del archivo.
  const marzo = a.meses[0].semanas.flat().filter((t) => t.estado !== 'fuera');
  assert.deepEqual(marzo.filter((t) => t.estado === 'encendida').map((t) => t.dia), ['2025-03-31']);
  assert.ok(marzo.filter((t) => t.dia < '2025-03-31').every((t) => t.estado === 'plana'));
});

/* Diciembre de 2026 de prueba: el 30-nov abre el archivo y el 18-dic lo cierra. */
const diciembre = () => [
  episodio('Informativo 30/11/2026', '2026-11-30T19:00:00Z'),
  episodio('Agenda Cultural 02/12/2026', '2026-12-02T17:00:00Z'),
  episodio('Informativo 02/12/2026', '2026-12-02T19:00:00Z'),
  episodio('Agenda Cultural 02/12/2026', '2026-12-02T08:44:00Z'),
  episodio('Informativo 09/12/2026', '2026-12-09T19:00:00Z'),
  episodio('Agenda Cultural 09/12/2026', '2026-12-09T18:00:00Z'),
  episodio('Agenda Cultural 16/12/2026', '2026-12-16T18:00:00Z'),
  episodio('Informativo 18/12/2026', '2026-12-18T19:00:00Z'),
  episodio('Agenda Cultural 18/12/2026', '2026-12-18T18:00:00Z'),
];

test('las teclas de diciembre de 2026', () => {
  const a = armarArchivo(diciembre());
  assert.deepEqual(a.meses.map((m) => m.clave), ['2026-11', '2026-12']);
  const dic = a.meses[1];
  assert.deepEqual(dic.columnas, [1, 2, 3, 4, 5]);
  assert.equal(dic.semanas.length, 5);
  assert.ok(dic.semanas.every((s) => s.length === 5));
  const tecla = (dia) => dic.semanas.flat().find((t) => t.dia === dia);
  assert.equal(dic.semanas[0][0].dia, '2026-11-30', 'la primera semana empieza el lunes 30-nov');
  assert.equal(tecla('2026-11-30').estado, 'fuera', 'el día del mes vecino no se enciende aquí');
  assert.equal(tecla('2026-12-01').estado, 'apagada');
  assert.equal(tecla('2026-12-01').diaSemana, 2);
  assert.equal(tecla('2026-12-02').estado, 'encendida');
  assert.equal(tecla('2026-12-02').programas.length, 3);
  assert.equal(tecla('2026-12-18').ultimo, true);
  assert.equal(tecla('2026-12-17').ultimo, false);
  assert.equal(tecla('2026-12-21').estado, 'plana', 'después del último episodio');
  assert.equal(tecla('2027-01-01').estado, 'fuera');
  assert.equal(dic.diasConEmision, 4);
  assert.equal(dic.emisiones, 8);
  assert.equal(dic.vacio, false);
  assert.deepEqual(
    dic.programas.map((p) => p.dia),
    ['2026-12-02', '2026-12-02', '2026-12-02', '2026-12-09', '2026-12-09', '2026-12-16', '2026-12-18', '2026-12-18'],
    'la lista del mes va por día'
  );
  assert.equal(a.ultimoDia, '2026-12-18');
  assert.equal(a.mesInicial, '2026-12');
  assert.equal(a.total, 9);
  assert.equal(a.maxCartuchos, 3);
});

test('un programa en sábado añade la columna del sábado solo en ese mes', () => {
  const a = armarArchivo([...diciembre(), episodio('Informativo 05/12/2026', '2026-12-05T18:00:00Z')]);
  assert.deepEqual(a.meses[0].columnas, [1, 2, 3, 4, 5]);
  assert.deepEqual(a.meses[1].columnas, [1, 2, 3, 4, 5, 6]);
  assert.ok(a.meses[1].semanas.every((s) => s.length === 6));
  const sabado = a.meses[1].semanas.flat().find((t) => t.dia === '2026-12-05');
  assert.equal(sabado.estado, 'encendida');
  assert.equal(sabado.diaSemana, 6);
});

test('un mes sin emisión entre dos que sí la tienen', () => {
  const a = armarArchivo([
    episodio('Informativo 31/07/2026', '2026-07-31T19:00:00Z'),
    episodio('Informativo 01/09/2026', '2026-09-01T19:00:00Z'),
  ]);
  assert.deepEqual(a.meses.map((m) => [m.clave, m.vacio]), [['2026-07', false], ['2026-08', true], ['2026-09', false]]);
  const agosto = a.meses[1];
  assert.equal(agosto.emisiones, 0);
  assert.ok(agosto.semanas.flat().filter((t) => t.estado !== 'fuera').every((t) => t.estado === 'apagada'));
});

test('un archivo vacío no rompe nada', () => {
  const a = armarArchivo([]);
  assert.deepEqual(a.meses, []);
  assert.equal(a.mesInicial, '');
  assert.equal(a.primerDia, null);
  assert.equal(a.total, 0);
  assert.equal(a.maxCartuchos, 2);
});

test('el orden de un día y sus cartuchos', () => {
  const [agenda, informativo, agendaTemprana] = diciembre()
    .slice(1, 4)
    .map((e) => ({ ...e, dia: '2026-12-02' }));
  assert.deepEqual(
    ordenarDelDia([agenda, informativo, agendaTemprana]).map((p) => p.publicadoEn),
    [informativo.publicadoEn, agendaTemprana.publicadoEn, agenda.publicadoEn],
    'informativo, agenda, otro; a igualdad, por hora de publicación'
  );
  assert.deepEqual(cartuchosDelDia([agenda]), [{ tipo: 'informativo', vacio: true }, agenda]);
  assert.deepEqual(cartuchosDelDia([informativo]), [informativo, { tipo: 'agenda', vacio: true }]);
  assert.deepEqual(cartuchosDelDia([agenda, informativo, agendaTemprana]), [informativo, agendaTemprana, agenda]);
  const otro = { ...episodio('Información 03/12/2026', '2026-12-03T18:00:00Z'), dia: '2026-12-03' };
  assert.deepEqual(cartuchosDelDia([otro]), [
    { tipo: 'informativo', vacio: true },
    { tipo: 'agenda', vacio: true },
    otro,
  ]);
});

test('los rótulos', () => {
  assert.equal(rotuloDelReloj('2026-12-18'), 'VIE 18 DIC 2026');
  assert.equal(rotuloDelReloj('2026-12-01'), 'MAR 01 DIC 2026');
  assert.equal(rotuloDelReloj('2026-12-16'), 'MIÉ 16 DIC 2026');
  assert.equal(fechaDeEmisionLarga('2026-12-01'), 'martes, 1 de diciembre de 2026');
  assert.equal(fechaDeEmisionLarga('2025-03-31'), 'lunes, 31 de marzo de 2025');
  assert.equal(nombreDelMes(1), 'enero');
  assert.equal(nombreDelMes(8), 'agosto');
  assert.equal(cuentaDelMes({ diasConEmision: 11, emisiones: 21, vacio: false }), '11 días · 21 emisiones');
  assert.equal(cuentaDelMes({ diasConEmision: 1, emisiones: 1, vacio: false }), '1 día · 1 emisión');
  assert.equal(cuentaDelMes({ diasConEmision: 0, emisiones: 0, vacio: true }), 'sin emisión');
  assert.equal(audioDe({ id: 24144, slug: 'informativo-18-12-2026' }), '/podcast-download/24144/informativo-18-12-2026.mp3');
});

test('las anclas del archivo', () => {
  assert.deepEqual(leerAncla('#2026-12-16'), { mes: '2026-12', dia: '2026-12-16' });
  assert.deepEqual(leerAncla('#2026-12'), { mes: '2026-12', dia: null });
  assert.deepEqual(leerAncla('#mes-2025-04'), { mes: '2025-04', dia: null });
  assert.deepEqual(leerAncla('#anio-2025'), { anio: 2025 });
  for (const h of ['', '#', '#2026-13', '#2026-02-30', '#seguir', '#anio-20x5', '#2026-12-16x']) {
    assert.equal(leerAncla(h), null, h);
  }
});

test('el relevo del archivo a la ficha: el mismo programa, por el mismo segundo', () => {
  assert.equal(CLAVE_RELEVO, 'archivo-sonoro:relevo');
  const r = crearRelevo(24144, 760.4, true, 1000);
  assert.deepEqual(leerRelevo(r, 24144, 2000), { t: 760.4, sonando: true });
  assert.deepEqual(leerRelevo(crearRelevo(24144, 12, false, 1000), 24144, 2000), { t: 12, sonando: false });
  assert.equal(leerRelevo(r, 24143, 2000), null, 'otro programa');
  assert.equal(leerRelevo(r, 24144, 61_001), null, 'caducado al minuto');
  for (const malo of [
    null,
    '',
    '{',
    'null',
    '{"id":24144,"t":-1,"sonando":true,"hasta":9e15}',
    '{"id":24144,"t":"x","sonando":true,"hasta":9e15}',
    '{"id":"24144","t":5,"sonando":true,"hasta":9e15}',
  ]) {
    assert.equal(leerRelevo(malo, 24144, 0), null, String(malo));
  }
});

test('la ficha dice el día de emisión y lleva a ese día del archivo', () => {
  const ficha = leer('src/pages/podcast/[slug].astro');
  assert.match(ficha, /diaDeEmision\(episodio\.titulo, episodio\.publicadoEn\)/);
  assert.match(ficha, /fechaDeEmisionLarga\(/);
  assert.match(ficha, /href=\{diaEmision \? `\/podcast#\$\{diaEmision\}` : '\/podcast'\}/);
  assert.doesNotMatch(ficha, /weekday: 'long'/, 'la fecha larga ya no se calcula sin zona horaria');
  assert.match(ficha, /<EstudioEmision\s+id=\{episodio\.id\}/);
  const estudio = leer('src/components/podcast/EstudioEmision.astro');
  assert.match(estudio, /data-id=\{id\}/);
  assert.match(leer('src/components/podcast/estudio.ts'), /leerRelevo\(/);
});

test('la página del archivo: cabina y botoneras, con la publicidad y la caché de siempre', () => {
  const p = leer('src/pages/podcast/index.astro');
  assert.match(p, /armarArchivo\(/);
  assert.match(p, /<Cabina /);
  assert.doesNotMatch(p, /data-filtro|id="mando"|Lo último|<script is:inline>/);
  assert.match(p, /s-maxage=60, stale-while-revalidate=600/);
  assert.match(p, /<AdRail side="left" client:load \/>\s*<AdRail side="right" client:load \/>/);
  assert.match(p, /<AdInlineTodos client:idle \/>/);
  assert.match(p, /href="\/feed\/podcast\/"/);
  const b = leer('src/components/podcast/Botonera.astro');
  const c = leer('src/components/podcast/Cabina.astro');
  assert.match(c + b, /:target/, 'sin JavaScript, el dial funciona con anclas');
  assert.doesNotMatch(c + b, /<style is:inline|set:html/, 'nada de estilos sueltos ni HTML sin escapar');
  assert.match(b, /id=\{`mes-\$\{mes\.clave\}`\}/, 'las anclas antiguas #mes-AAAA-MM siguen valiendo');
  assert.match(b, /id=\{`anio-\$\{mes\.anio\}`\}/, 'y las de #anio-AAAA');
});

test('el nombre de cada cartucho: el del programa, numerado si ese día hay dos iguales', () => {
  const dia = (e) => ({ ...e, dia: '2026-12-02' });
  const [agenda, informativo, agendaTemprana] = diciembre().slice(1, 4).map(dia);
  const dos = cartuchosDelDia([agenda, informativo, agendaTemprana]);
  // Las dos agendas del 2-dic se titulan igual: el título no las distingue, el orden de subida sí.
  assert.deepEqual(dos.map((c) => nombreDelCartucho(c, dos)), [
    'Informativo',
    'Agenda cultural (1)',
    'Agenda cultural (2)',
  ]);
  const hueco = cartuchosDelDia([agenda]);
  assert.deepEqual(hueco.map((c) => nombreDelCartucho(c, hueco)), ['Informativo', 'Agenda cultural']);
  const otro = dia(episodio('Información 03/12/2026', '2026-12-03T18:00:00Z'));
  const conOtro = cartuchosDelDia([otro]);
  assert.equal(nombreDelCartucho(conOtro[2], conOtro), 'Información 03/12/2026');
});

test('los LED del vúmetro de la cabina', () => {
  assert.equal(LEDS_VU, 12);
  assert.equal(ledsDeNivel(0), 0);
  assert.equal(ledsDeNivel(1), 12);
  assert.equal(ledsDeNivel(0.5), 6);
  assert.equal(ledsDeNivel(0.5, 10), 5);
  assert.equal(ledsDeNivel(2), 12);
  assert.equal(ledsDeNivel(-1), 0);
  assert.equal(ledsDeNivel(NaN), 0);
  assert.equal(caerNivel(0.2, 0.9, 0.016), 0.9, 'sube al momento');
  assert.ok(Math.abs(caerNivel(0.9, 0, 0.1) - 0.75) < 1e-9, 'baja a 1,5 por segundo');
  assert.equal(caerNivel(0.05, 0, 0.1), 0, 'no baja de cero');
  assert.equal(caerNivel(0.5, NaN, 0.1), 0.35, 'un nivel roto cuenta como silencio');
  assert.equal(caerNivel(0.5, 0, 10), 0, 'un salto largo entre fotogramas la deja en reposo');
});

test('la cabina: el texto de cms nunca entra como HTML, el directo se calla y se limpia al cambiar de página', () => {
  const c = leer('src/components/podcast/cabina.ts');
  assert.doesNotMatch(c, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  assert.match(c, /alCambiarLaRadio\(/);
  assert.match(c, /setRadioState\(\{ isPlaying: false \}\)/);
  assert.match(c, /astro:before-swap/);
  assert.match(c, /astro:page-load/);
  assert.match(c, /crearRelevo\(/);
  assert.match(c, /leerAncla\(/);
  assert.match(c, /dataset\.audio/, 'el audio sale del enlace de descarga que pinta el servidor');
  assert.match(leer('src/components/podcast/Cabina.astro'), /import '\.\/cabina';/);
});

/*
  Revisión final (19-dic). Un navegador sin :has() descarta una lista de selectores
  entera si uno lleva :has(), y Lightning CSS (sin navegadores objetivo, como lo
  compila Astro) junta reglas con la misma declaración en una sola lista. Así se
  perdía la botonera entera en un iPhone con iOS 15.3 o en Firefox ESR 115. Todo
  :has() escrito a mano va dentro de @supports selector(:has(*)), que no se junta.
*/
const sinBloquesHas = (css) => {
  let resto = css;
  for (;;) {
    const i = resto.indexOf('@supports selector(:has(*))');
    if (i < 0) return resto;
    let j = resto.indexOf('{', i) + 1;
    for (let nivel = 1; nivel > 0; j++) nivel += resto[j] === '{' ? 1 : resto[j] === '}' ? -1 : 0;
    resto = resto.slice(0, i) + resto.slice(j);
  }
};
const estiloDe = (ruta) => {
  const fuente = leer(ruta);
  return ruta.endsWith('.css') ? fuente : [...fuente.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
};

test(':has() siempre dentro de @supports, para que un navegador sin él no pierda reglas', () => {
  for (const ruta of [
    'src/components/podcast/Botonera.astro',
    'src/components/podcast/Cabina.astro',
    'src/components/InformativoDelDia.astro',
    'src/styles/entrevistas.css',
    'src/styles/mancomunidad.css',
    'src/styles/opinion-portada.css',
  ]) {
    const sinComentarios = estiloDe(ruta).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(sinBloquesHas(sinComentarios), /:has\(/, ruta);
  }
});

test('la cinta tiene su propia tecla para pausar lo que suena, aunque sea de otro día', () => {
  assert.match(leer('src/components/podcast/Cabina.astro'), /<button[^>]*data-cinta-boton/);
  assert.match(leer('src/components/podcast/cabina.ts'), /\[data-cinta-boton\]/);
});

test('los mandos de auriculares y pantalla de bloqueo se piden al sonar y se sueltan al irse o al poner el directo', () => {
  for (const ruta of ['src/components/podcast/cabina.ts', 'src/components/podcast/estudio.ts']) {
    const c = leer(ruta);
    assert.match(c, /setActionHandler\(accion, null\)/, ruta);
    assert.match(c, /mediaSession\.metadata = null/, ruta);
    assert.match(c, /return \(\) => \{[\s\S]*soltarMandos\(\);/, `${ruta}: se sueltan al cambiar de página`);
    assert.match(c, /radioSuena\(\)[\s\S]{0,200}soltarMandos\(\)/, `${ruta}: se sueltan al poner el directo`);
    assert.match(c, /'play'[\s\S]{0,300}tomarMandos\(\)/, `${ruta}: se piden al sonar`);
  }
});

test('un programa que no carga avisa y deja de pedirse en segundo plano', () => {
  for (const ruta of ['src/components/podcast/cabina.ts', 'src/components/podcast/estudio.ts']) {
    const c = leer(ruta);
    assert.match(c, /No se ha podido cargar/, ruta);
    assert.match(c, /removeAttribute\('src'\)/, `${ruta}: el audio que se deja no sigue bajando`);
  }
});

test('la cabecera del archivo deja un espacio antes de «· Seguir el podcast»', () => {
  // Astro se come el salto de línea entre una expresión y una etiqueta: el espacio va explícito.
  assert.match(leer('src/pages/podcast/index.astro'), /\{' '\}\s*<span class="whitespace-nowrap">/);
});

test('con la cabina viva, teclas y cartuchos se anuncian como botones y el dial dice que va con flechas', () => {
  const c = leer('src/components/podcast/cabina.ts');
  const cabina = leer('src/components/podcast/Cabina.astro');
  // Sin JavaScript son enlaces a la ficha; con la cabina viva, pulsarlos pone el día o suena: son botones.
  assert.match(c, /for \(const tecla of todos<HTMLElement>\('a\[data-tecla\]'\)\) \{[\s\S]{0,200}setAttribute\('role', 'button'\)/);
  assert.match(c, /for \(const hueco of huecos\) hueco\.setAttribute\('role', 'button'\)/);
  // Un enlace con papel de botón también tiene que responder a la barra espaciadora.
  assert.match(c, /ev\.key === ' '[\s\S]{0,300}\.click\(\)/);
  // El día puesto se marca como tecla pulsada, no como «fecha actual».
  assert.match(c, /setAttribute\('aria-pressed', 'true'\)/);
  assert.doesNotMatch(c, /tecla\.setAttribute\('aria-current', 'date'\)/);
  // El cartucho vacío no lleva nombre propio sobre un elemento sin papel: con el de botón, sí puede.
  assert.match(c, /hueco\.setAttribute\('aria-disabled', 'true'\)/);
  // El dial explica sus flechas a quien llega con el teclado o con lector de pantalla.
  assert.match(cabina, /<span id="dial-flechas" class="sr" hidden>[^<]*flechas[^<]*<\/span>/);
  assert.match(c, /setAttribute\('aria-describedby', 'dial-flechas'\)/);
  assert.match(c, /removeAttribute\('hidden'\)/);
});

test('las unidades de contenedor nunca van dentro del atajo `font`: sin ellas se perdería la letra entera', () => {
  /*
    Una declaración con var() se da por buena al leerla y solo falla al calcularse:
    un navegador sin cqi tiraría el `font` entero (peso, tamaño y familia) y no
    volvería a la declaración anterior. En su propio `font-size`, sin var(), el
    navegador viejo la descarta al leerla y se queda con el tamaño de antes.
  */
  for (const ruta of ['src/components/podcast/Cabina.astro', 'src/components/podcast/Botonera.astro', 'src/styles/global.css']) {
    const atajos = leer(ruta).match(/\bfont\s*:[^;]*;/g) ?? [];
    assert.deepEqual(atajos.filter((d) => /\d(cqi|cqw|cqh|cqb|cqmin|cqmax)\b/.test(d)), [], ruta);
  }
});

test('una unidad de contenedor junto a var() (o guardada en una variable) solo va donde el navegador la entiende', () => {
  /*
    La trampa del `font` vale para cualquier propiedad: con var() la declaración se da
    por buena al leerla y, en un navegador sin cqi (Safari 15, Firefox anterior al 110),
    se pierde al calcularse sin volver a la de antes. La pieza de la tira se quedaba en
    0×0 y aun así contaba vistas. Solo es seguro dentro de @supports (width: 1cqi) o de
    un @container, que esos navegadores se saltan enteros.
  */
  const CQ = /\d(cqi|cqw|cqh|cqb|cqmin|cqmax)\b/;
  const seguro = (marco) => /^@container\b/.test(marco) || /^@supports\b[^{]*\b1cq(i|w|h|b|min|max)\b/.test(marco);
  const peligrosas = (css) => {
    const sin = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const marcos = [];
    const fuera = [];
    let trozo = '';
    for (const c of sin) {
      if (c === '{') {
        marcos.push(trozo.trim());
        trozo = '';
      } else if (c === ';' || c === '}') {
        const d = trozo.trim();
        const arriesgada = CQ.test(d) && (d.includes('var(') || d.startsWith('--'));
        if (arriesgada && !marcos.some(seguro)) fuera.push(d.replace(/\s+/g, ' '));
        trozo = '';
        if (c === '}') marcos.pop();
      } else trozo += c;
    }
    return fuera;
  };
  const estilos = (ruta) => {
    const texto = leer(ruta);
    return ruta.endsWith('.css') ? texto : [...texto.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  };
  const rutas = execFileSync('git', ['ls-files', 'src/*.css', 'src/*.astro'], { encoding: 'utf8', cwd: new URL('..', import.meta.url) }).split('\n').filter(Boolean);
  assert.ok(rutas.length > 20, 'se leen las hojas y los componentes');
  // Comprobación de la propia prueba: lo que se coló en la tira.
  assert.deepEqual(peligrosas('.p { width: 300px; width: calc(100cqi / var(--v, 3)); }'), ['width: calc(100cqi / var(--v, 3))']);
  assert.deepEqual(peligrosas('@supports (width: 1cqi) { .p { width: calc(100cqi / var(--v)); } }'), []);
  assert.deepEqual(peligrosas('@container (min-width: 40rem) { .p { --lado: 4cqi; } }'), []);
  for (const ruta of rutas) assert.deepEqual(peligrosas(estilos(ruta)), [], ruta);
});

/* ---- La tarjeta de la portada (19-dic, propuesta C «Portada sonora») ---- */

test('la portada agrupa las últimas emisiones por día de emisión, la más reciente primero', () => {
  const lista = [
    episodio('Informativo 18/12/2026', '2026-12-18T19:34:03Z', 7576),
    episodio('Agenda Cultural 18/12/2026', '2026-12-18T18:49:39Z', 868),
    episodio('Agenda Cultural 16/12/2026', '2026-12-16T18:51:21Z', 463),
    // La errata real: publicado el 14-dic con el título del 14 de noviembre. Va al 14-dic.
    episodio('Informativo 14/11/2026', '2026-12-14T14:47:00Z', 5555),
    episodio('Agenda Cultural 14/12/2026', '2026-12-14T14:44:00Z', 848),
    // Subido a la mañana siguiente: va al día de su título.
    episodio('Informativo 11/12/2026', '2026-12-12T08:15:00Z', 6168),
    episodio('Programa sin fecha', null),
  ];
  const dias = ultimosDias(lista, 5);
  assert.deepEqual(dias.map((d) => d.dia), ['2026-12-18', '2026-12-16', '2026-12-14', '2026-12-11']);
  assert.deepEqual(dias[0].programas.map((p) => p.tipo), ['informativo', 'agenda'], 'el informativo delante');
  assert.deepEqual(dias[2].programas.map((p) => p.titulo), ['Informativo 14/11/2026', 'Agenda Cultural 14/12/2026']);
  assert.equal(dias[0].programas[0].dia, '2026-12-18');
  assert.deepEqual(ultimosDias(lista, 2).map((d) => d.dia), ['2026-12-18', '2026-12-16'], 'no pasa de los pedidos');
  assert.deepEqual(ultimosDias([], 5), []);
});

test('la fecha grande de la portada: número, día de la semana y mes, en español', () => {
  assert.deepEqual(fechaDePortada('2026-12-18'), { numero: 18, diaSemana: 'viernes', diaCorto: 'vie', mes: 'diciembre' });
  assert.deepEqual(fechaDePortada('2026-12-16'), { numero: 16, diaSemana: 'miércoles', diaCorto: 'mié', mes: 'diciembre' });
  assert.deepEqual(fechaDePortada('2026-03-01'), { numero: 1, diaSemana: 'domingo', diaCorto: 'dom', mes: 'marzo' });
});

test('la duración en corto: horas con minutos a dos cifras, o minutos', () => {
  assert.equal(duracionCorta(7576), '2 h 06');
  assert.equal(duracionCorta(5349), '1 h 29');
  assert.equal(duracionCorta(3599), '1 h 00');
  assert.equal(duracionCorta(868), '14 min');
  assert.equal(duracionCorta(20), '1 min');
  assert.equal(duracionCorta(0), '');
  assert.equal(duracionCorta(null), '');
});

test('la regla de la portada mide sobre dos horas fijas y no se pasa', () => {
  assert.equal(parteDeDosHoras(3600), 0.5);
  assert.equal(parteDeDosHoras(7200), 1);
  assert.equal(parteDeDosHoras(9000), 1);
  assert.equal(parteDeDosHoras(null), 0);
});
