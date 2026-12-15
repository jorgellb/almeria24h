// Lógica de la pantalla de publicidad, sin React: se prueba tal cual
// (scripts/probar-publicidad-panel.mjs) y la usan los componentes.

export const TEXTOS_ESTADO = {
  marcha: 'En marcha',
  pronto: 'Acaba en 7 días o menos',
  parada: 'Parada o caducada',
  libre: 'Libre',
};

/** Las empresas distintas de un hueco, en el orden de sus imágenes. */
export function empresasDe(campana) {
  return [...new Set((campana?.piezas ?? []).map((pieza) => (pieza.empresa ?? '').trim()).filter(Boolean))];
}

/** Lo que se lee en el hueco del mapa: su empresa, «N empresas» o el nombre del código de red. */
export function resumenEmpresas(campana) {
  if (!campana) return '';
  const empresas = empresasDe(campana);
  if (empresas.length === 1) return empresas[0];
  if (empresas.length > 1) return `${empresas.length} empresas`;
  if ((campana.html ?? '').trim()) return (campana.anunciante ?? '').trim() || 'Código de red';
  return '';
}

const numeroDe = (id) => Number(id.split('-')[1]);

/** Los huecos repartidos como en la web: izquierda, centro y derecha, por número. */
export function disposicion(huecos) {
  const de = (grupo) => huecos.filter((hueco) => hueco.grupo === grupo).sort((a, b) => numeroDe(a.id) - numeroDe(b.id));
  return { izq: de('izq'), centro: de('centro'), der: de('der') };
}
