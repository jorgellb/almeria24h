// Para las pruebas (`node --import`): lo que la web pide a la emisora va a RADIO_FALSA.
const real = globalThis.fetch;
globalThis.fetch = (direccion, opciones) => {
  const url = String(direccion?.url ?? direccion);
  return url.startsWith('http://94.177.245.40') ? real(process.env.RADIO_FALSA, opciones) : real(direccion, opciones);
};
