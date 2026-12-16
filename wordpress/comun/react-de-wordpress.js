// Los enganches del React que pone WordPress (wp.element), para las pantallas del
// gestor (publicidad-panel, estadisticas-panel). Se leen al llamarlos, no al cargar
// el módulo: así las pruebas pueden poner `globalThis.wp` cuando quieran. Y al
// importarlos con su nombre, oxlint los reconoce como enganches y vigila que se
// llamen siempre en el mismo orden; sacados con `const { useState } = wp.element`
// no podía.
export const useEffect = (...argumentos) => wp.element.useEffect(...argumentos);
export const useRef = (...argumentos) => wp.element.useRef(...argumentos);
export const useState = (...argumentos) => wp.element.useState(...argumentos);
