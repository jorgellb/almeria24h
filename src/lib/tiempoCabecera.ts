/*
  Las cuentas de las dos «orejas» de la cabecera (el tiempo a un lado del título,
  la radio al otro), sin dependencias para poder probarlas tal cual
  (scripts/probar-cabecera.mjs).
*/

const HORA_MS = 3_600_000;

interface HoraDePrediccion {
  hora: string;
  temperatura: number | null;
  simbolo?: string | null;
  noche?: boolean;
}

/** Lo que se enseña como «ahora»: los grados y el cielo de una misma hora. */
export interface HoraEnCurso {
  temperatura: number;
  simbolo: string | null;
  noche: boolean;
}

/**
 * La hora de este momento. Sale de la predicción hora a hora y no de su campo
 * `ahora`, que es el de cuando se pidió: la respuesta puede llevar hasta un par de
 * horas en la caché y la página, otro rato abierta. Los grados, el icono y el cielo
 * salen de la misma hora, para que no haya un sol a las siete de la tarde de
 * diciembre. Sin una hora que cubra el momento, lo que diga `ahora`; sin nada, null.
 */
export function horaEnCurso(
  tiempo: {
    horas?: HoraDePrediccion[];
    ahora?: { temperatura: number | null; simbolo?: string | null; noche?: boolean } | null;
  },
  ahoraMs: number
): HoraEnCurso | null {
  for (const h of tiempo.horas ?? []) {
    const desde = Date.parse(h.hora);
    if (desde <= ahoraMs && ahoraMs < desde + HORA_MS && typeof h.temperatura === 'number') {
      return { temperatura: h.temperatura, simbolo: h.simbolo ?? null, noche: h.noche ?? false };
    }
  }
  const a = tiempo.ahora;
  return typeof a?.temperatura === 'number'
    ? { temperatura: a.temperatura, simbolo: a.simbolo ?? null, noche: a.noche ?? false }
    : null;
}

/** Solo los grados de este momento (ver `horaEnCurso`). */
export function temperaturaAhora(tiempo: Parameters<typeof horaEnCurso>[0], ahoraMs: number): number | null {
  return horaEnCurso(tiempo, ahoraMs)?.temperatura ?? null;
}

/** Dónde cae un valor en la regla de mínima a máxima, de 0 a 100. */
export function posicionEnRango(valor: number, minima: number, maxima: number): number {
  if (maxima <= minima) return 50;
  return Math.min(100, Math.max(0, ((valor - minima) / (maxima - minima)) * 100));
}

/*
  Los colores de la regla dicen la temperatura de verdad, no «frío a un lado y
  calor al otro»: un día de invierno de 8 a 15 sale entero azul y uno de agosto de
  25 a 38, naranja y rojo. Entre dos tramos, mezcla lineal.
*/
const TRAMOS: Array<[number, [number, number, number]]> = [
  [0, [0x2f, 0x5f, 0xd0]], // azul
  [8, [0x2e, 0x9b, 0xdc]], // celeste
  [14, [0x2a, 0xb0, 0x8f]], // verde mar
  [19, [0xe9, 0xc0, 0x3c]], // templado
  [25, [0xef, 0x8a, 0x2b]], // naranja
  [32, [0xd9, 0x44, 0x2b]], // rojo
  [40, [0xa9, 0x20, 0x3a]], // granate
];

export function colorTemperatura(grados: number): string {
  const [primero] = TRAMOS;
  const ultimo = TRAMOS[TRAMOS.length - 1];
  let rgb = grados <= primero[0] ? primero[1] : ultimo[1];
  for (let i = 1; i < TRAMOS.length; i++) {
    const [g0, c0] = TRAMOS[i - 1];
    const [g1, c1] = TRAMOS[i];
    if (grados > g0 && grados <= g1) {
      const f = (grados - g0) / (g1 - g0);
      rgb = [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
      break;
    }
  }
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * La regla de mínima a máxima, pasando por el color de cada tramo que cae dentro:
 * un degradado de dos colores mezclaría, por ejemplo, el azul de 8° y el naranja
 * de 25° en un gris que no es ninguna temperatura ni el color del punto de ahora.
 */
export function degradadoTemperatura(minima: number, maxima: number): string {
  if (maxima <= minima) {
    const color = colorTemperatura(minima);
    return `linear-gradient(90deg, ${color} 0%, ${color} 100%)`;
  }
  const grados = [minima, ...TRAMOS.map(([g]) => g).filter((g) => g > minima && g < maxima), maxima];
  const paradas = grados.map((g) => `${colorTemperatura(g)} ${Math.round(posicionEnRango(g, minima, maxima) * 10) / 10}%`);
  return `linear-gradient(90deg, ${paradas.join(', ')})`;
}

/** La banda de FM de un receptor de aquí, de 87,5 a 108 MHz. */
export const BANDA_FM = { desde: 87.5, hasta: 108 } as const;

/** Dónde cae una frecuencia en el dial, de 0 a 100. */
export function posicionEnDial(mhz: number): number {
  return ((mhz - BANDA_FM.desde) / (BANDA_FM.hasta - BANDA_FM.desde)) * 100;
}

/** La página del tiempo con el municipio de la cabecera elegido; sin código válido, la página sin más. */
export function enlaceTiempo(codigo: string | undefined): string {
  return codigo && /^\d{5}$/.test(codigo) ? `/tiempo?municipio=${codigo}` : '/tiempo';
}
