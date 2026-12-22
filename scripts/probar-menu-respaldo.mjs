/*
  El menú de respaldo (22-dic). La barra sale del menú «Principal» del gestor;
  si un día no se puede leer, la web tira de la lista del código. Esa lista
  tiene que decir lo mismo que el gestor: Jorge quitó «Actividades» del menú
  principal, y no puede volver a salir porque el gestor tarde en contestar.

  Actividades sigue siendo sección: tiene su bloque en la portada y está en el
  desplegable «¿En qué sección va?» de la redacción.
*/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIAS, CATEGORIAS_MENU } from '../src/data/categorias.ts';
import { CATEGORIES } from '../src/data/newsData.ts';

const MENU_DEL_GESTOR = ['noticias', 'agricultura', 'turismo', 'sucesos', 'cultura', 'mancomunidad', 'opinion'];

test('la lista de respaldo de la barra tiene las secciones del menú del gestor, en su orden, sin Actividades', () => {
  assert.deepEqual(CATEGORIAS_MENU.map((c) => c.slug), MENU_DEL_GESTOR);
  const secciones = CATEGORIES.filter((c) => !c.href).map((c) => c.id);
  assert.deepEqual(secciones, MENU_DEL_GESTOR);
});

test('Actividades sigue siendo sección: bloque de portada y desplegable de la redacción', () => {
  const actividades = CATEGORIAS.find((c) => c.slug === 'actividades');
  assert.equal(actividades?.enMenu, true);
});
