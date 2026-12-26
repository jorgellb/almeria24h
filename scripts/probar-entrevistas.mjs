// La sección de Entrevistas (17-dic, Jorge: «si» a poner quién habla en cada
// entrevista): el nombre y el cargo de la persona entrevistada, el primer
// intercambio de preguntas para la apertura y las entradillas sin estorbos.
// Uso: node --test scripts/probar-entrevistas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  entradillaDeEntrevista, indiceDeVoces, primerIntercambio, publicidadDeEntrevista, sinRepetidas, vozDe,
} from '../src/lib/entrevistas.ts';

test('el nombre y el cargo del gestor salen tal cual', () => {
  assert.deepEqual(vozDe('Juan Parra', 'Profesor de Filosofía'), { nombre: 'Juan Parra', cargo: 'Profesor de Filosofía' });
  assert.deepEqual(vozDe('  Rodrigo Valero ', '  '), { nombre: 'Rodrigo Valero', cargo: null });
});

test('sin nombre no hay voz, aunque haya cargo', () => {
  assert.equal(vozDe('  ', 'Fotógrafo'), null);
  assert.equal(vozDe(null, null), null);
});

test('un nombre escrito en mayúsculas se pone como se escribe un nombre', () => {
  // Así lo dejaba la redacción en la web de siempre, copiado del pie de foto.
  assert.deepEqual(vozDe('ÁLVARO RAMOS / CONCEJAL DE URBANISMO Y EX 1er TENIENTE', null), { nombre: 'Álvaro Ramos', cargo: null });
  assert.equal(vozDe('JUAN DE LA CRUZ BELMONTE', null).nombre, 'Juan de la Cruz Belmonte');
  assert.equal(vozDe('SALVADOR HERNÁNDEZ (Cs)', null).nombre, 'Salvador Hernández (Cs)');
  assert.equal(vozDe('JOSÉ FERNÁNDEZ TORRES ‘TOMATITO’', null).nombre, 'José Fernández Torres ‘Tomatito’');
});

test('el cargo detrás de la barra vale si no está en mayúsculas, y el del campo manda', () => {
  assert.deepEqual(vozDe('Ana Pérez / Alcaldesa de Turre', null), { nombre: 'Ana Pérez', cargo: 'Alcaldesa de Turre' });
  // En mayúsculas no se puede adivinar qué va con mayúscula: «Vera», «PSOE»…
  assert.equal(vozDe('DIEGO NÚÑEZ (UCIN)/ CANDIDATO ALCALDÍA DE VERA', null).cargo, null);
  assert.equal(vozDe('Ana Pérez / ALCALDESA', 'Alcaldesa de Turre').cargo, 'Alcaldesa de Turre');
});

const p = (html) => `<p>${html}</p>`;

test('el primer intercambio con rayas, guiones o entidades', () => {
  assert.deepEqual(
    primerIntercambio(p('Jorge Juan Jiménez es el delegado de Red Eléctrica.') + p('-¿Qué impulsó a su empresa?') + p('-El motivo principal fue el compromiso.')),
    { pregunta: '¿Qué impulsó a su empresa?', respuesta: 'El motivo principal fue el compromiso.' },
  );
  assert.deepEqual(
    primerIntercambio(p('&#8211; ¿Qué ha pretendido al escribir <em>‘El sueño de Aquiles’</em>?') + p('&#8211; Fundamentalmente, dar salida a las notas.')),
    { pregunta: '¿Qué ha pretendido al escribir ‘El sueño de Aquiles’?', respuesta: 'Fundamentalmente, dar salida a las notas.' },
  );
});

test('la pregunta puede no llevar signos: manda la raya', () => {
  const html = p('– Usted es neurocirujano. Ha cruzado a nado el Estrecho.') + p('– Fue por una causa solidaria.')
    + p('– ¿Qué tiempo tardó?') + p('– Cinco horas.');
  assert.deepEqual(primerIntercambio(html), {
    pregunta: 'Usted es neurocirujano. Ha cruzado a nado el Estrecho.', respuesta: 'Fue por una causa solidaria.',
  });
});

test('sin rayas, la pregunta es el párrafo que abre y cierra interrogación', () => {
  assert.deepEqual(
    primerIntercambio(p('¿Por qué ha renunciado a ser teniente de alcalde?') + p('Porque se han traspasado unas líneas.')),
    { pregunta: '¿Por qué ha renunciado a ser teniente de alcalde?', respuesta: 'Porque se han traspasado unas líneas.' },
  );
});

test('los pies y las citas de antes no cuentan como intercambio', () => {
  const html = p('Ha cumplido ya diez años en política, ¿no?') + p('ENTREVISTA A DOMINGO FERNÁNDEZ (PP)/ ALCALDE DE HUÉRCAL OVERA')
    + p('“Veo a los de Cs peleados”') + p('– ¿Cómo se presentan las próximas?') + p('– <strong>Con ganas.</strong>');
  assert.deepEqual(primerIntercambio(html), { pregunta: '¿Cómo se presentan las próximas?', respuesta: 'Con ganas.' });
  // Una raya sin otra raya detrás no es un intercambio: es la cita de un ladillo.
  assert.equal(primerIntercambio(p('– Amills respalda las cifras oficiales.') + p('Texto normal.')), null);
});

test('pregunta y respuesta en el mismo párrafo no se parten a ciegas', () => {
  assert.equal(primerIntercambio(p('Sorprende que Yale se fije en la comarca, ¿por qué ha decidido estudiar El Argar? Me interesa porque…') + p('Otro párrafo.')), null);
  assert.equal(primerIntercambio(''), null);
  // Una respuesta que empieza por «Él» o «Ésa» es una respuesta: el rango mal escrito la descartaba (26-dic).
  assert.deepEqual(primerIntercambio(p('¿Quién lo decidió?') + p('Él mismo, con su equipo.')), { pregunta: '¿Quién lo decidió?', respuesta: 'Él mismo, con su equipo.' });
  assert.equal(primerIntercambio(p('¿Quién lo decidió?') + p('¿Y cuándo?')), null);
});

test('una respuesta larga se corta en una palabra, con puntos suspensivos', () => {
  const larga = 'El motivo principal fue el compromiso de la compañía de dejar un valor añadido en los territorios '.repeat(4).trim();
  const { respuesta } = primerIntercambio(p('– ¿Por qué?') + p('– ' + larga));
  assert.ok(respuesta.length <= 241, String(respuesta.length));
  assert.match(respuesta, /\S…$/);
  assert.ok(larga.startsWith(respuesta.slice(0, -1)));
});

test('la entradilla sin el crédito de la foto ni el pregunta-respuesta', () => {
  assert.equal(entradillaDeEntrevista('Foto: Rodrigo Valero. Es uno de los mejores guitarristas.'), 'Es uno de los mejores guitarristas.');
  assert.equal(entradillaDeEntrevista('– ¿Cómo se trabaja por Carboneras? – La política no siempre es fácil.'), null);
  assert.equal(entradillaDeEntrevista('¿Por qué ha renunciado? Porque se han traspasado unas líneas.'), null);
  // El texto de ejemplo del campo, que alguien dejó sin cambiar.
  assert.equal(entradillaDeEntrevista('Esta es la entradilla de portada'), null);
  assert.equal(entradillaDeEntrevista('  Es filósofo y estudioso de la mente.  '), 'Es filósofo y estudioso de la mente.');
  assert.equal(entradillaDeEntrevista(null), null);
});

test('la misma entrevista publicada dos veces sale una vez, la más nueva', () => {
  const piezas = [
    { slug: 'nueva', title: '“Pedro Zamora no es el alcalde idóneo para Garrucha”' },
    { slug: 'otra', title: '“Otra cosa”' },
    { slug: 'vieja', title: '"Pedro Zamora no es el alcalde idóneo para Garrucha"' },
  ];
  assert.deepEqual(sinRepetidas(piezas).map((x) => x.slug), ['nueva', 'otra']);
});

test('el índice va por orden alfabético, con las tildes donde tocan', () => {
  const voces = ['Efrén Cuesta', 'Andrew Koh', 'Boris Gutiérrez Cimorra', 'Álvaro Ramos'].map((nombre) => ({ nombre }));
  assert.deepEqual(indiceDeVoces(voces).map((v) => v.nombre), ['Álvaro Ramos', 'Andrew Koh', 'Boris Gutiérrez Cimorra', 'Efrén Cuesta']);
});

test('la entrevista de WordPress trae quién habla y su cargo', async () => {
  const { build } = await import('esbuild');
  const salida = new URL('../node_modules/.cache/probar-entrevistas/conversion.mjs', import.meta.url);
  await build({
    stdin: {
      contents: "export { aEntrada } from './src/lib/wordpress/noticias';",
      resolveDir: new URL('..', import.meta.url).pathname,
      loader: 'ts',
    },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  const { aEntrada } = await import(`${salida.href}?${Date.now()}`);
  const post = {
    id: 20949, slug: 'ree-antas-cica-subestacion', status: 'publish', categories: [],
    date_gmt: '2026-07-30T08:00:00', modified_gmt: '2026-07-30T08:00:00',
    title: { rendered: '“Estamos muy satisfechos”' }, excerpt: { rendered: '' },
    almanzora: { entradilla: null, firma: null, entrevistado: 'Jorge Juan Jiménez', entrevistadoCargo: 'Delegado de Red Eléctrica',
      relacionadas: [], seo: { titulo: null, descripcion: null, noindex: false } },
  };
  const entrada = aEntrada(post, new Map(), true);
  assert.equal(entrada.entrevistado, 'Jorge Juan Jiménez');
  assert.equal(entrada.entrevistadoCargo, 'Delegado de Red Eléctrica');
  // Un gestor anterior, sin el cargo: no se inventa.
  const { entrevistadoCargo: _quitado, ...sinCargo } = post.almanzora;
  assert.equal(aEntrada({ ...post, almanzora: sinCargo }, new Map(), true).entrevistadoCargo, null);
});

// Dentro de una entrevista, la publicidad central va cada dos preguntas con sus
// respuestas (17-dic, Jorge). La pregunta es el párrafo en negrita: así la
// marcan las 28 de la web de siempre, con raya o sin ella.
const P = (t) => `<p class="wp-block-paragraph">${t}</p>`;
const Q = (t) => P(`&#8211; <strong>${t}</strong>`);
const R = (t) => P(`&#8211; ${t}`);

test('el anuncio va delante de la tercera pregunta, de la quinta…', () => {
  const bloques = [
    P('<strong>Ana Pérez</strong> presenta su libro en Antas.'),
    Q('¿Primera?'), R('Una.'),
    Q('¿Segunda?'), R('Dos.'),
    Q('¿Tercera?'), R('Tres.'),
    Q('¿Cuarta?'), R('Cuatro.'),
    Q('¿Quinta?'), R('Cinco.'),
  ];
  const r = publicidadDeEntrevista(bloques);
  // La posición N va detrás del bloque N-1: 5 es delante de «¿Tercera?».
  assert.deepEqual(r.posiciones, [5, 9]);
  assert.deepEqual(r.bloques, bloques);
});

test('una pregunta sin interrogación también es pregunta si va en negrita', () => {
  const bloques = [
    P('<strong>– Usted conoce el museo desde el principio.</strong>'), R('Así es.'),
    Q('¿Y?'), R('Nada.'),
    P('<b>Pero sigue siendo muy apoyado en las elecciones.</b>'), R('Quizás.'),
  ];
  assert.deepEqual(publicidadDeEntrevista(bloques).posiciones, [4]);
});

test('una respuesta de varios párrafos y una pregunta partida en dos cuentan una vez', () => {
  const bloques = [
    Q('¿Primera?'), R('Uno.'), P('Y sigo.'), P('Y acabo.'),
    Q('Segunda, en dos párrafos.'), Q('¿Lo ve?'), R('Dos.'),
    Q('¿Tercera?'), R('Tres.'),
  ];
  assert.deepEqual(publicidadDeEntrevista(bloques).posiciones, [7]);
});

test('el destacado que encabeza una pregunta se queda con ella: el anuncio va antes', () => {
  const bloques = [
    Q('¿Primera?'), R('Una.'),
    Q('¿Segunda?'), R('Dos.'),
    '<h3 class="wp-block-heading">“Hacen falta más refugios”</h3>',
    Q('¿Tercera?'), R('Tres.'),
  ];
  assert.deepEqual(publicidadDeEntrevista(bloques).posiciones, [4]);
});

test('la entrevista escrita como lista se parte en una lista por pregunta', () => {
  const lista = '<ul class="wp-block-list">\n<li><strong>¿Primera?</strong></li>\n\n<li>Una.</li>\n\n'
    + '<li><strong>¿Segunda?</strong></li>\n\n<li>Dos.</li>\n\n<li>Y sigo.</li>\n\n'
    + '<li><strong>¿Tercera?</strong></li>\n\n<li>Tres.</li>\n</ul>';
  const r = publicidadDeEntrevista([P('Antas acoge la presentación.'), lista]);
  assert.deepEqual(r.bloques, [
    P('Antas acoge la presentación.'),
    '<ul class="wp-block-list"><li><strong>¿Primera?</strong></li><li>Una.</li></ul>',
    '<ul class="wp-block-list"><li><strong>¿Segunda?</strong></li><li>Dos.</li><li>Y sigo.</li></ul>',
    '<ul class="wp-block-list"><li><strong>¿Tercera?</strong></li><li>Tres.</li></ul>',
  ]);
  assert.deepEqual(r.posiciones, [3]);
});

test('un nombre en negrita dentro de un párrafo no lo convierte en pregunta', () => {
  const bloques = [
    P('<strong>Juan Manuel Gil</strong> presenta su última novela, ‘<strong>Majareta</strong>’, este jueves.'),
    P('Un párrafo corriente.'),
    P('Otro con <strong>Antas</strong> en negrita.'),
  ];
  // Sin preguntas reconocibles no es una entrevista de preguntas: la ficha usa la regla de siempre.
  assert.equal(publicidadDeEntrevista(bloques), null);
});

test('con dos preguntas no hay sitio para el anuncio entre parejas', () => {
  const r = publicidadDeEntrevista([Q('¿Primera?'), R('Una.'), Q('¿Segunda?'), R('Dos.')]);
  assert.deepEqual(r.posiciones, []);
});
