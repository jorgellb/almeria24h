/**
 * «Pulpí, ahora mismo»: la cámara de SkylineWebcams en la playa de los
 * Cocedores sobre una carta de la costa de Pulpí, en /tiempo cuando el
 * municipio elegido es Pulpí. El bloque es CamarasSkyline; aquí, sus datos.
 */
import { CAMARAS_PULPI, VISTA } from '../../data/camarasPulpi';
import { type BloqueSkyline, CamarasSkyline } from './CamarasSkyline';
import { lazySinFallo } from './lazySinFallo';

export const MUNICIPIO_PULPI = '04075';

const BLOQUE: BloqueSkyline = {
  id: 'camaras-pulpi',
  titulo: 'Pulpí, ahora mismo',
  entradilla:
    'La playa de los Cocedores, en la costa de Pulpí, junto a la raya con Murcia. La cámara es de SkylineWebcams: púlsala para ver el directo en su web.',
  camaras: CAMARAS_PULPI,
  vista: VISTA,
  // Si el trozo no llega (una pestaña de antes de un despliegue), falta la carta y nada más.
  Carta: lazySinFallo(() => import('./CartaPulpi')),
};

export function CamarasPulpi({ quieto }: { quieto: boolean }) {
  return <CamarasSkyline bloque={BLOQUE} quieto={quieto} />;
}
