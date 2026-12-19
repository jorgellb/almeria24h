/** El marco de la carta de Mojácar (src/data/mapaMojacar.ts). NO SE EDITA A MANO: sale de scripts/dibujar-carta-camaras.mjs. */
export const VISTA = {"ancho":1000,"alto":609} as const;
export const PROYECCION = {"lonMin":-1.945,"latMax":37.183,"k":0.7972469095535359,"escala":5972.935993657804,"metrosPorUnidad":18.637} as const;

/** Dónde cae en la carta un punto [longitud, latitud], en unidades del viewBox. */
export function proyectar([lon, lat]: readonly [number, number]): [number, number] {
  return [(lon - PROYECCION.lonMin) * PROYECCION.k * PROYECCION.escala, (PROYECCION.latMax - lat) * PROYECCION.escala];
}
