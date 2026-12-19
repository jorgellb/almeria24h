/** El marco de la carta de Vera (src/data/mapaVera.ts). NO SE EDITA A MANO: sale de scripts/dibujar-carta-camaras.mjs. */
export const VISTA = {"ancho":1000,"alto":610} as const;
export const PROYECCION = {"lonMin":-1.915,"latMax":37.268,"k":0.7963504947972454,"escala":5979.659450223819,"metrosPorUnidad":18.616} as const;

/** Dónde cae en la carta un punto [longitud, latitud], en unidades del viewBox. */
export function proyectar([lon, lat]: readonly [number, number]): [number, number] {
  return [(lon - PROYECCION.lonMin) * PROYECCION.k * PROYECCION.escala, (PROYECCION.latMax - lat) * PROYECCION.escala];
}
