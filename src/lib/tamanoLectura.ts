/**
 * El tamaño de letra que elige el lector para leer una pieza.
 *
 * Cinco pasos y el de siempre EN MEDIO (Jorge, 16-dic): antes era el primero de
 * tres, así que el control arrancaba con «menos» apagado y parecía que la letra
 * ya estaba al mínimo. Ahora se puede bajar o subir desde el principio.
 *
 * Los nombres de siempre (normal, grande, enorme) mantienen su tamaño: quien ya
 * lo había elegido lo encuentra igual.
 *
 * Se guarda en localStorage y lo aplica el guion del tema en Layout.astro
 * antes de pintar, como `data-tamano-lectura` en <html>; las reglas están en
 * global.css. Sin importaciones: lo usan una isla de React y la prueba tal cual.
 */
export const TAMANOS = ['menuda', 'pequena', 'normal', 'grande', 'enorme'] as const;
export type Tamano = (typeof TAMANOS)[number];

export const TAMANO_POR_DEFECTO: Tamano = 'normal';
export const CLAVE_TAMANO = 'a24h:tamano-lectura';

export const ROTULO_TAMANO: Record<Tamano, string> = {
  menuda: 'Muy pequeña',
  pequena: 'Pequeña',
  normal: 'Normal',
  grande: 'Grande',
  enorme: 'Muy grande',
};

export function tamanoGuardado(valor: string | null | undefined): Tamano {
  return (TAMANOS as readonly string[]).includes(valor ?? '') ? (valor as Tamano) : TAMANO_POR_DEFECTO;
}

export function moverTamano(actual: Tamano, hacia: 'mas' | 'menos'): Tamano {
  const i = TAMANOS.indexOf(actual) + (hacia === 'mas' ? 1 : -1);
  return TAMANOS[Math.min(TAMANOS.length - 1, Math.max(0, i))];
}
