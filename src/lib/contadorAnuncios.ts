import { crearContador, type ContadorAnuncios } from './anunciosVistos';

/*
  El contador único de la pestaña. Lo usan los anuncios (`AdCreative`) para
  anotar vistas y clics, y la analítica (`Analitica.astro`, un script suelto)
  lo vacía al enviar lo de cada página. Por eso se cuelga en `window`: si el
  módulo llegara a evaluarse dos veces, las dos usarían el mismo.
*/
declare global {
  interface Window {
    almanzoraAnuncios?: ContadorAnuncios;
  }
}

const enNavegador = typeof window !== 'undefined';

export const contador: ContadorAnuncios = (enNavegador && window.almanzoraAnuncios) || crearContador();
if (enNavegador) window.almanzoraAnuncios = contador;
