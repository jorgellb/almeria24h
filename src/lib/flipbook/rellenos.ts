/**
 * Lo que PDF.js usa y un navegador sin actualizar no tiene. Su versión «legacy» ya trae casi todo
 * (lib/flipbook/visor.ts); falta `Promise.withResolvers`, que da por hecho: iOS 17.4, Chrome 119.
 *
 * Se carga dos veces, en la página y en el trabajador, porque cada uno tiene su propio `Promise`.
 */
Promise.withResolvers ??= function conMandos<T>() {
  let resolve!: (valor: T | PromiseLike<T>) => void;
  let reject!: (motivo?: unknown) => void;
  const promise = new Promise<T>((si, no) => {
    resolve = si;
    reject = no;
  });
  return { promise, resolve, reject };
};
