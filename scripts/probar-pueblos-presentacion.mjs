// La presentación de los pueblos en su sección (26-dic): que los catorce tengan
// texto, mapa, papel y dibujos, y que los datos casen con lo medido.
// Uso: node --test scripts/probar-pueblos-presentacion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PUEBLOS } from '../src/data/categorias.ts';
import { FICHAS, PADRON } from '../src/data/pueblos/fichas.ts';
import { MINIATURAS } from '../src/data/pueblos/miniaturas.ts';
import {
  PAPELES,
  enlaceDelVecino,
  hojasDeAgua,
  hojasDeTierra,
  mezclar,
  miniatura,
  papelA,
} from '../src/lib/mapaDePueblo.ts';

const CARPETA = new URL('../src/data/pueblos/mapas/', import.meta.url);
const slugs = PUEBLOS.map((p) => p.slug).toSorted();
const mapas = Object.fromEntries(
  readdirSync(CARPETA).map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(new URL(f, CARPETA), 'utf8'))])
);

test('cada pueblo del gestor tiene ficha, mapa y papel, y no sobra ninguno', () => {
  assert.equal(slugs.length, 14);
  assert.deepEqual(Object.keys(FICHAS).toSorted(), slugs);
  assert.deepEqual(Object.keys(mapas).toSorted(), slugs);
  assert.deepEqual(Object.keys(PAPELES).toSorted(), slugs);
});

test('las fichas están completas y sus alturas casan con el relieve', () => {
  assert.ok(PADRON >= 2026);
  for (const [slug, f] of Object.entries(FICHAS)) {
    assert.ok(f.lema.length > 10 && f.lema.length <= 80 && f.lema.endsWith('.'), `${slug}: lema de ${f.lema.length}`);
    assert.equal(f.texto.length, 2, slug);
    for (const p of f.texto) assert.ok(p.length >= 120 && p.length <= 380 && p.endsWith('.'), `${slug}: párrafo de ${p.length}`);
    assert.ok(f.habitantes > 500 && f.superficie > 5 && f.gentilicio && f.mapa, slug);
    /* El mapa suaviza el terreno: la cumbre medida queda algo por encima y el valle, algo por debajo. */
    const m = mapas[slug];
    assert.ok(f.alturas[0] <= m.minimo + 10 && f.alturas[0] >= m.minimo - 30, `${slug}: ${f.alturas[0]} / ${m.minimo}`);
    assert.ok(f.alturas[1] >= m.maximo - 10 && f.alturas[1] <= m.maximo + 90, `${slug}: ${f.alturas[1]} / ${m.maximo}`);
    assert.equal((f.alturas[0] === 0), m.olas.length > 0, `${slug}: «del mar» solo si tiene mar`);
  }
});

test('los mapas traen lo que se pinta y no pesan de más', () => {
  for (const [slug, m] of Object.entries(mapas)) {
    assert.equal(m.slug, slug);
    assert.ok(m.hojas.length >= 6 && m.hojas.length <= 10, `${slug}: ${m.hojas.length} hojas`);
    assert.ok(JSON.stringify(m).length < 65_000, `${slug}: ${JSON.stringify(m).length} letras`);
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(m)), slug);
    assert.equal(m.lugares.filter((l) => l.nucleo).length, 1, `${slug}: un solo pueblo cabecera`);
    for (const l of m.lugares) assert.ok(l.x > 10 && l.x < 550 && l.y > 10 && l.y < 550, `${slug}: ${l.nombre} fuera`);
    if (m.olas.length) assert.ok(m.letrero && m.letreroEn > 10 && m.letreroEn < 90, `${slug}: letrero del mar`);
  }
});

test('cada dibujo existe con su borde y ninguno sobra', () => {
  const usados = new Set(Object.values(mapas).flatMap((m) => m.lugares.map((l) => l.mini).filter(Boolean)));
  assert.deepEqual([...usados].toSorted(), Object.keys(MINIATURAS).toSorted());
  for (const n of usados) {
    const m = miniatura(n);
    assert.ok(m?.silueta.startsWith('M'), n);
    assert.ok(m.izq > 3 && m.izq < 45 && m.der > 3 && m.der < 60, `${n}: ${m.izq}/${m.der}`);
  }
  assert.equal(miniatura('no-existe'), null);
});

test('las hojas llevan color de día y de noche, y el río en la suya', () => {
  for (const m of Object.values(mapas)) {
    const hojas = hojasDeTierra(m);
    assert.equal(hojas.length, m.hojas.length + 1);
    assert.equal(hojas.filter((h) => h.rio).length, m.rios.filter((r) => r.hoja >= 0).length, m.slug);
    for (const h of [...hojas, ...hojasDeAgua(m)]) {
      assert.match(h.estilo, /^--cara:#[0-9a-f]{6};--canto:#[0-9a-f]{6};--cara-noche:#[0-9a-f]{6};--canto-noche:#[0-9a-f]{6}$/);
    }
  }
});

test('la mezcla de colores respeta los extremos', () => {
  assert.equal(mezclar('#ff8800', '#003366', 0), '#ff8800');
  assert.equal(mezclar('#ff8800', '#003366', 1), '#003366');
  const papel = ['#ffffff', '#888888', '#000000'];
  assert.deepEqual([papelA(papel, 0), papelA(papel, 0.5), papelA(papel, 1)], papel);
});

test('los vecinos que cubrimos enlazan a su sección y los demás no', () => {
  assert.equal(enlaceDelVecino('Vera'), '/seccion/vera');
  assert.equal(enlaceDelVecino('Huércal-Overa'), '/seccion/huercal-overa');
  assert.equal(enlaceDelVecino('Cuevas del Almanzora'), '/seccion/cuevas-del-almanzora');
  for (const n of ['Albox', 'Sorbas', 'Lorca', 'Níjar']) assert.equal(enlaceDelVecino(n), null, n);
});
