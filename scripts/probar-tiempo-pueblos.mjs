// Las páginas «El tiempo en <pueblo>» (src/pages/tiempo/[pueblo].astro, 21-dic): qué
// pueblos tienen página, en qué dirección, con qué título y cómo se escribe la predicción.
// Uso: node --test scripts/probar-tiempo-pueblos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rutaDelTiempo, slugDelPueblo } from '../src/lib/tiempoRutas.ts';
import {
  PUEBLOS_DEL_TIEMPO,
  descripcionDelTiempo,
  fraseDelDia,
  horaLocal,
  nombreDelDia,
  puebloDelTiempo,
  textoLluvia,
  textoViento,
  tituloDelTiempo,
} from '../src/lib/tiempoPueblos.ts';
import { ANCHO_MAXIMO, anchoDeTitulo } from '../src/lib/seo/metadatos.ts';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

test('las direcciones: el nombre sin tildes, en minúsculas y con guiones', () => {
  assert.equal(slugDelPueblo('Huércal-Overa'), 'huercal-overa');
  assert.equal(slugDelPueblo('Cuevas del Almanzora'), 'cuevas-del-almanzora');
  assert.equal(slugDelPueblo('Los Gallardos'), 'los-gallardos');
  assert.equal(slugDelPueblo('Bédar'), 'bedar');
  assert.equal(slugDelPueblo('Mojácar'), 'mojacar');
  assert.equal(rutaDelTiempo('Pulpí'), '/tiempo/pulpi');
});

test('los catorce pueblos del mapa del tiempo tienen página, cada uno con su dirección', () => {
  assert.equal(PUEBLOS_DEL_TIEMPO.length, 14);
  const slugs = PUEBLOS_DEL_TIEMPO.map((p) => p.slug);
  assert.equal(new Set(slugs).size, 14, 'sin repetidas');
  for (const s of ['antas', 'bedar', 'carboneras', 'cuevas-del-almanzora', 'garrucha', 'huercal-overa', 'los-gallardos',
    'lubrin', 'mojacar', 'pulpi', 'sorbas', 'taberno', 'turre', 'vera']) {
    assert.ok(slugs.includes(s), `falta ${s}`);
  }
  assert.deepEqual(slugs, [...slugs].sort((a, b) => a.localeCompare(b, 'es')), 'por orden alfabético');
});

test('cada pueblo sabe su código del INE y, si lo hay, su sección de noticias', () => {
  assert.equal(puebloDelTiempo('vera')?.codigo, '04100');
  assert.equal(puebloDelTiempo('vera')?.nombre, 'Vera');
  assert.equal(puebloDelTiempo('vera')?.noticias, '/seccion/vera');
  assert.equal(puebloDelTiempo('huercal-overa')?.noticias, '/seccion/huercal-overa');
  // Sorbas y Taberno están en el mapa del tiempo pero no tienen sección de noticias.
  assert.equal(puebloDelTiempo('sorbas')?.noticias, null);
  assert.equal(puebloDelTiempo('taberno')?.noticias, null);
  assert.equal(puebloDelTiempo('madrid'), undefined);
  assert.equal(puebloDelTiempo('Vera'), undefined, 'solo la dirección en minúsculas');
  assert.equal(puebloDelTiempo(''), undefined);
});

test('el título dice «El tiempo en <pueblo>» y cabe en el resultado de Google', () => {
  for (const p of PUEBLOS_DEL_TIEMPO) {
    const titulo = tituloDelTiempo(p.nombre);
    assert.ok(titulo.startsWith(`El tiempo en ${p.nombre}`), titulo);
    assert.ok(anchoDeTitulo(titulo) <= ANCHO_MAXIMO, `${titulo}: ${anchoDeTitulo(titulo)} px`);
  }
  assert.match(tituloDelTiempo('Vera'), /\| Actualidad Almanzora$/, 'con la marca cuando cabe');
});

test('la descripción nombra el pueblo y lo que trae la página', () => {
  const d = descripcionDelTiempo('Garrucha');
  assert.match(d, /Garrucha/);
  assert.match(d, /por horas/);
  assert.ok(d.length <= 160, `${d.length} caracteres`);
});

test('las horas, en la hora de Madrid', () => {
  assert.equal(horaLocal('2026-12-21T07:00:00Z'), '08:00', 'invierno: UTC+1');
  assert.equal(horaLocal('2026-07-01T07:00:00Z'), '09:00', 'verano: UTC+2');
  assert.equal(horaLocal('2026-12-21T23:30:00Z'), '00:30', 'ya es el día siguiente');
});

test('los días: hoy, mañana y luego el día de la semana con su número', () => {
  assert.equal(nombreDelDia('2026-12-21', '2026-12-21'), 'Hoy');
  assert.equal(nombreDelDia('2026-12-22', '2026-12-21'), 'Mañana');
  assert.equal(nombreDelDia('2026-12-23', '2026-12-21'), 'Miércoles 23');
  assert.equal(nombreDelDia('2027-01-01', '2026-12-31'), 'Mañana', 'cambio de año');
});

test('la frase del día, con lo que haya', () => {
  assert.equal(
    fraseDelDia({ maxima: 18, minima: 9, cielo: 'Poco nuboso', lluviaMm: 0 }),
    'Poco nuboso, con máxima de 18 °C y mínima de 9 °C. Sin lluvia prevista.'
  );
  assert.equal(
    fraseDelDia({ maxima: 15, minima: 10, cielo: 'Lluvia', lluviaMm: 2.4 }),
    'Lluvia, con máxima de 15 °C y mínima de 10 °C. Se esperan 2,4 l/m².'
  );
  assert.equal(fraseDelDia({ maxima: 15, minima: 10, cielo: null, lluviaMm: null }), 'Máxima de 15 °C y mínima de 10 °C.');
  assert.equal(fraseDelDia({ maxima: null, minima: null, cielo: 'Nuboso', lluviaMm: null }), 'Nuboso.');
  assert.equal(fraseDelDia({ maxima: null, minima: null, cielo: null, lluviaMm: null }), '');
});

test('la lluvia y el viento, con las palabras de la página del tiempo', () => {
  assert.equal(textoLluvia(0), 'Sin lluvia');
  assert.equal(textoLluvia(0.4), '0,4 l/m²');
  assert.equal(textoLluvia(null), '—');
  // «Viento flojo de levante», como en los partes: la fuerza concuerda con «viento», también con la tramontana.
  assert.equal(textoViento(12, 90), 'Flojo de levante, 12 km/h');
  assert.equal(textoViento(45, 270), 'Fuerte de poniente, 45 km/h');
  assert.equal(textoViento(29, 0), 'Moderado de tramontana, 29 km/h');
  assert.equal(textoViento(3, 90), 'En calma');
  assert.equal(textoViento(null, null), '—');
  assert.equal(textoViento(20, null), '20 km/h');
});

test('la página del pueblo: 404 si no existe, predicción escrita en el HTML y la fuente citada', () => {
  const pagina = leer('src/pages/tiempo/[pueblo].astro');
  assert.match(pagina, /export const prerender = false/);
  assert.match(pagina, /puebloDelTiempo\(/);
  assert.match(pagina, /status: 404/);
  assert.match(pagina, /predecirLevante\(\)/, 'la misma predicción que el mapa');
  assert.doesNotMatch(pagina, /predecirMunicipio\(/, 'predecirMunicipio da otro pueblo si falta el pedido');
  assert.doesNotMatch(pagina, /client:(load|idle|visible)[^>]*\n?[^>]*Glifo/, 'los dibujos, sin JavaScript');
  assert.match(pagina, /MET Norway/);
  assert.match(pagina, /CC BY 4\.0/);
  assert.match(pagina, /migaDePan\(/);
  assert.match(pagina, /s-maxage=900/);
  assert.match(pagina, /'no-store'/, 'sin predicción no se guarda en Cloudflare');
});

test('el mapa del sitio lleva las catorce páginas del tiempo', () => {
  const mapa = leer('src/pages/sitemap.xml.ts');
  assert.match(mapa, /PUEBLOS_DEL_TIEMPO\.map\(/);
  assert.match(mapa, /rutaDelTiempo\(|`\/tiempo\/\$\{/);
});

test('/tiempo escribe la predicción de hoy de los catorce, con enlace a cada página', () => {
  const pagina = leer('src/pages/tiempo.astro');
  assert.match(pagina, /predecirLevante\(\)/);
  assert.match(pagina, /PUEBLOS_DEL_TIEMPO\.map\(/);
  assert.match(pagina, /href=\{rutaDelTiempo\(p\.nombre\)\}|href=\{`\/tiempo\/\$\{p\.slug\}`\}/);
});

test('la sección de un pueblo enlaza a su tiempo; la ficha del mapa, a la página del pueblo', () => {
  assert.match(leer('src/pages/seccion/[slug].astro'), /El tiempo en \{/);
  assert.match(leer('src/components/MapaTiempo.tsx'), /rutaDelTiempo\(municipio\.nombre\)/);
});
