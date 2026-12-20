/**
 * «Mojácar, ahora mismo»: las tres cámaras de SkylineWebcams en Mojácar
 * sobre una carta de su término, en /tiempo cuando el municipio elegido es
 * Mojácar. El bloque es CamarasSkyline; aquí, sus datos.
 */
import { lazy } from 'react';
import { CAMARAS_MOJACAR, VISTA } from '../../data/camarasMojacar';
import { type BloqueSkyline, CamarasSkyline } from './CamarasSkyline';

export const MUNICIPIO_MOJACAR = '04064';

const BLOQUE: BloqueSkyline = {
  id: 'camaras-mojacar',
  titulo: 'Mojácar, ahora mismo',
  entradilla:
    'La playa en Marina de la Torre, el mirador de la Plaza Nueva y la playa de Venta del Bancal. Las cámaras son de SkylineWebcams: pulsa una para ver el directo en su web.',
  camaras: CAMARAS_MOJACAR,
  vista: VISTA,
  Carta: lazy(() => import('./CartaMojacar')),
};

export function CamarasMojacar({ quieto }: { quieto: boolean }) {
  return <CamarasSkyline bloque={BLOQUE} quieto={quieto} />;
}
