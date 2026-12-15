/**
 * Los catorce municipios del Levante almeriense, con su geometría real.
 *
 * Los trazados salen de los límites municipales oficiales (TopoJSON de es-atlas,
 * derivado del IGN), recortados a la comarca y proyectados a un lienzo de
 * 1000 unidades de ancho. No están dibujados a mano ni son un esquema: son las
 * lindes de verdad, con sus islas y sus entrantes.
 *
 * El `codigo` es el del INE, que es también el que usa AEMET para pedir la
 * predicción. Que coincidan no es casualidad —AEMET usa la codificación del
 * INE— y es lo que permite cruzar mapa y tiempo sin una tabla de traducción.
 *
 * `cx` y `cy` son el centroide del anillo exterior, donde va la etiqueta. Para
 * los términos con la forma muy irregular puede caer descentrado a la vista;
 * corregirlo a ojo aquí es más honrado que inventar un algoritmo.
 */

export interface MunicipioMapa {
  /** Código INE, el mismo que pide AEMET. */
  codigo: string;
  /**
   * Coordenadas del núcleo, para pedir la predicción.
   *
   * NO están puestas de memoria: salen del geocodificador público de
   * Open-Meteo, filtrando por provincia de Almería y comprobando una a una.
   * Hizo falta: «Los Gallardos» devuelve primero un homónimo de la provincia de
   * Granada, a setenta kilómetros, y con esa coordenada el mapa habría enseñado
   * el tiempo de otro pueblo sin que nadie lo notara.
   *
   * La predicción ya no sale de Open-Meteo sino de MET Norway, con estas
   * mismas coordenadas.
   */
  lat: number;
  lon: number;
  nombre: string;
  /** Trazado SVG en el lienzo de VISTA. */
  d: string;
  /**
   * Dónde va la etiqueta: el punto interior más alejado de cualquier linde
   * —el «polo de inaccesibilidad»—, no el centroide.
   *
   * El centroide de un término con forma de gancho puede caer fuera de él, o
   * en un cuello estrecho. Le pasaba a Bédar y a Los Gallardos, que encajan
   * uno en otro: sus centroides quedaban a treinta unidades y los dos nombres
   * se pisaban. El polo los separa a cien y cada etiqueta cae donde su término
   * es más ancho, que es justo donde hay sitio para escribirla.
   */
  cx: number;
  cy: number;
  /**
   * Etiqueta fuera del término, con una guía que la une a él.
   *
   * Sólo la lleva quien no cabe. Garrucha son dos kilómetros de costa —el
   * término más pequeño de la provincia— y en el lienzo mide cincuenta y una
   * unidades de ancho cuando su nombre necesita setenta y cuatro: escrito
   * dentro se derramaba sobre Vera y Mojácar y parecía que la temperatura era
   * de ellos. Sacarla al mar, que es donde hay sitio, y tirar una guía es lo
   * que se hace en cualquier mapa impreso desde siempre.
   */
  etiqueta?: { x: number; y: number; ancla: 'start' | 'middle' | 'end' };
}

/** Lienzo al que están proyectados los trazados. */
export const VISTA = { ancho: 1000, alto: 1327 };

export const MUNICIPIOS_LEVANTE: MunicipioMapa[] = [
  { codigo: '04016', lat: 37.2454, lon: -1.9176, nombre: 'Antas', cx: 459.1, cy: 646.1, d: 'M276.7,549.2 308.3,538.5 403.2,517.1 442.7,524.3 466.4,552.8 541.5,592.0 549.4,702.6 494.1,763.2 426.9,731.1 379.4,691.9 336.0,620.5 296.4,592.0 276.7,549.2Z' },
  { codigo: '04022', lat: 37.1939, lon: -1.9817, nombre: 'Bédar', cx: 372.2, cy: 789.2, d: 'M280.6,834.5 316.2,759.6 379.4,691.9 426.9,731.1 434.8,798.9 419.0,841.7 351.8,855.9 316.2,880.9 339.9,909.4 336.0,923.7 300.4,891.6 280.6,834.5Z' },
  { codigo: '04032', lat: 36.9967, lon: -1.8965, nombre: 'Carboneras', cx: 455.1, cy: 1162.1, d: 'M320.2,1234.0 343.9,1223.3 367.6,1134.1 359.7,1091.3 426.9,1073.5 498.0,1073.5 533.6,1102.0 588.9,1087.7 565.2,1112.7 565.2,1155.5 525.7,1216.1 533.6,1301.7 517.8,1326.7 482.2,1326.7 466.4,1269.6 422.9,1244.7 383.4,1255.4 316.2,1241.1 320.2,1234.0Z' },
  { codigo: '04035', lat: 37.2968, lon: -1.8822, nombre: 'Cuevas del Almanzora', cx: 687.5, cy: 475.4, d: 'M660.1,260.3 837.9,381.6 893.3,445.8 865.6,510.0 774.7,606.3 747.0,659.8 707.5,681.2 628.5,617.0 541.5,592.0 466.4,552.8 442.7,524.3 525.7,388.7 624.5,335.2 620.6,303.1 660.1,260.3Z' },
  { codigo: '04049', lat: 37.1814, lon: -1.8225, nombre: 'Garrucha', cx: 650.4, cy: 778.0, etiqueta: { x: 706, y: 776, ancla: 'start' }, d: 'M675.9,773.9 660.1,813.1 624.5,798.9 628.5,773.9 644.3,727.5 675.9,773.9Z' },
  { codigo: '04053', lat: 37.3892, lon: -1.943, nombre: 'Huércal-Overa', cx: 489.5, cy: 240.7, d: 'M292.5,132.0 304.3,53.5 328.1,28.5 446.6,3.6 505.9,0.0 596.8,128.4 616.6,171.2 687.7,231.8 660.1,260.3 620.6,303.1 624.5,335.2 525.7,388.7 442.7,524.3 403.2,517.1 308.3,538.5 328.1,513.6 347.8,417.3 336.0,374.5 351.8,349.5 347.8,271.0 324.1,235.4 300.4,206.8 292.5,132.0Z' },
  { codigo: '04048', lat: 37.1683, lon: -1.9403, nombre: 'Los Gallardos', cx: 473.5, cy: 821.0, d: 'M339.9,909.4 316.2,880.9 351.8,855.9 419.0,841.7 434.8,798.9 426.9,731.1 494.1,763.2 509.9,773.9 521.7,841.7 462.5,880.9 442.7,863.1 403.2,895.2 339.9,909.4Z' },
  { codigo: '04059', lat: 37.2154, lon: -2.0668, nombre: 'Lubrín', cx: 218.1, cy: 669.4, d: 'M79.1,713.3 106.7,674.0 110.7,627.7 142.3,570.6 162.1,559.9 225.3,535.0 276.7,549.2 296.4,592.0 336.0,620.5 379.4,691.9 316.2,759.6 280.6,834.5 241.1,834.5 162.1,798.9 173.9,770.3 126.5,748.9 122.5,724.0 79.1,713.3Z' },
  { codigo: '04064', lat: 37.1402, lon: -1.851, nombre: 'Mojácar', cx: 603.4, cy: 872.2, d: 'M498.0,1073.5 569.2,923.7 553.4,880.9 561.3,834.5 549.4,766.8 628.5,773.9 624.5,798.9 660.1,813.1 644.3,923.7 624.5,948.6 612.6,1037.8 588.9,1087.7 533.6,1102.0 498.0,1073.5Z' },
  { codigo: '04075', lat: 37.4115, lon: -1.745, nombre: 'Pulpí', cx: 794.5, cy: 277.5, d: 'M869.6,260.3 936.8,303.1 1000.0,360.2 964.4,399.4 928.9,399.4 893.3,445.8 837.9,381.6 660.1,260.3 687.7,231.8 679.8,192.6 810.3,210.4 869.6,260.3Z' },
  { codigo: '04086', lat: 37.0976, lon: -2.1235, nombre: 'Sorbas', cx: 159.0, cy: 938.0, d: 'M0.0,891.6 59.3,841.7 75.1,813.1 79.1,713.3 122.5,724.0 126.5,748.9 173.9,770.3 162.1,798.9 241.1,834.5 280.6,834.5 300.4,891.6 336.0,923.7 359.7,1023.5 343.9,1044.9 359.7,1091.3 367.6,1134.1 343.9,1223.3 320.2,1234.0 229.2,1094.9 154.2,1094.9 130.4,1062.8 63.2,1052.1 4.0,977.2 0.0,891.6Z' },
  { codigo: '04089', lat: 37.4688, lon: -2.0774, nombre: 'Taberno', cx: 243.4, cy: 149.6, d: 'M177.9,10.7 233.2,28.5 268.8,60.6 292.5,132.0 300.4,206.8 324.1,235.4 296.4,238.9 249.0,214.0 205.5,185.4 170.0,124.8 193.7,139.1 197.6,82.0 177.9,10.7Z' },
  { codigo: '04093', lat: 37.1522, lon: -1.895, nombre: 'Turre', cx: 442.6, cy: 977.5, d: 'M336.0,923.7 339.9,909.4 403.2,895.2 442.7,863.1 462.5,880.9 521.7,841.7 509.9,773.9 549.4,766.8 561.3,834.5 553.4,880.9 569.2,923.7 498.0,1073.5 426.9,1073.5 359.7,1091.3 343.9,1044.9 359.7,1023.5 336.0,923.7Z' },
  { codigo: '04100', lat: 37.2435, lon: -1.8591, nombre: 'Vera', cx: 608.4, cy: 678.7, d: 'M494.1,763.2 549.4,702.6 541.5,592.0 628.5,617.0 707.5,681.2 675.9,773.9 644.3,727.5 628.5,773.9 549.4,766.8 509.9,773.9 494.1,763.2Z' },
];

/** Índice por código, que es como llegan los datos de AEMET. */
export const POR_CODIGO = new Map(MUNICIPIOS_LEVANTE.map((m) => [m.codigo, m]));
