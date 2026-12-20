/** El marco de la carta de Pulpí (src/data/mapaPulpi.ts). NO SE EDITA A MANO: sale de scripts/dibujar-carta-camaras.mjs. */
export const VISTA = {"ancho":1000,"alto":616} as const;
export const PROYECCION = {"lonMin":-1.8,"latMax":37.43,"k":0.7947325328702571,"escala":5135.857013830795,"metrosPorUnidad":21.675} as const;

/** Dónde cae en la carta un punto [longitud, latitud], en unidades del viewBox. */
export function proyectar([lon, lat]: readonly [number, number]): [number, number] {
  return [(lon - PROYECCION.lonMin) * PROYECCION.k * PROYECCION.escala, (PROYECCION.latMax - lat) * PROYECCION.escala];
}
