/**
 * «Mojácar, ahora mismo»: las dos cámaras que enlaza el Ayuntamiento de
 * Mojácar sobre una carta de su término, en /tiempo cuando el municipio
 * elegido es Mojácar.
 *
 * Son de SkylineWebcams y van con el código de su botón «Embed», sin tocarlo:
 * su imagen, servida por ellos, enlazada a su página con el directo (ver
 * src/data/camarasMojacar.ts). Por eso aquí no hay visor propio ni hora: la
 * imagen se pone tal cual y lo nuestro, el número y el nombre, va debajo.
 *
 * El resto, como en Vera (CamarasVera.tsx): la carta llega aparte y solo
 * cuando el lector se acerca, y las imágenes también; en la pantalla ancha
 * cada tarjeta va encima de la carta, unida a su cámara por una línea, y en
 * el móvil, debajo.
 */
import React, { lazy, Suspense, useId, useRef, useState } from 'react';
import '../../styles/camaras.css';
import {
  ANCHO_TARJETA,
  CAMARAS_MOJACAR,
  imagenSkyline,
  PAGINA_CAMARAS_MOJACAR,
  VISTA,
  type CamaraMojacar,
} from '../../data/camarasMojacar';
import { useALaVista } from './useALaVista';
import { useMedia } from './useMedia';

const CartaMojacar = lazy(() => import('./CartaMojacar'));

export const MUNICIPIO_MOJACAR = '04064';

export function CamarasMojacar({ quieto }: { quieto: boolean }) {
  const titulo = useId();
  const escena = useRef<HTMLDivElement>(null);
  const cerca = useALaVista(escena, '900px 0px', true);
  const vista = useALaVista(escena, '0px 0px -20% 0px', true);
  const ancha = useMedia('(min-width: 1024px)');
  const [realzada, setRealzada] = useState<string | null>(null);

  return (
    <section id="camaras-mojacar" className="camaras-v" aria-labelledby={titulo}>
      <header className="cabecera-v">
        <p className="antetitulo-t">
          <span className="directo-v" aria-hidden="true" />
          Cámaras en directo
        </p>
        <h2 id={titulo}>Mojácar, ahora mismo</h2>
        <p className="entradilla-v">
          El mirador de la Plaza Nueva y la playa de Venta del Bancal, las dos cámaras que enlaza el Ayuntamiento. Son de
          SkylineWebcams: pulsa una para ver el directo en su web.
        </p>
      </header>

      <figure className={`carta-v${vista ? ' vista' : ''}${quieto ? ' quieta' : ''}`}>
        <div ref={escena} className="escena-v">
          <div className="lienzo-v">
            {cerca && (
              <Suspense fallback={null}>
                <CartaMojacar ancha={ancha} realzada={realzada} />
              </Suspense>
            )}
          </div>
          <ol className="tarjetas-v tarjetas-m">
            {CAMARAS_MOJACAR.map((c, i) => (
              <Tarjeta
                key={c.id}
                c={c}
                numero={i + 1}
                cargar={cerca}
                realzada={realzada === c.id}
                onRealzar={(si) => setRealzada((r) => (si ? c.id : r === c.id ? null : r))}
              />
            ))}
          </ol>
        </div>
        <figcaption className="creditos-v">
          Imágenes en directo de SkylineWebcams: las cámaras que enlaza la{' '}
          <a href={PAGINA_CAMARAS_MOJACAR} target="_blank" rel="noopener">
            página del Ayuntamiento de Mojácar
          </a>
          . Carta: © colaboradores de OpenStreetMap (ODbL); curvas de nivel, Copernicus.
        </figcaption>
      </figure>
    </section>
  );
}

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(3)}%`;

function Tarjeta({
  c,
  numero,
  cargar,
  realzada,
  onRealzar,
}: {
  c: CamaraMojacar;
  numero: number;
  cargar: boolean;
  realzada: boolean;
  onRealzar: (si: boolean) => void;
}) {
  const sitio = {
    '--x': pct(c.tarjeta[0], VISTA.ancho),
    '--y': pct(c.tarjeta[1], VISTA.alto),
    '--w': pct(ANCHO_TARJETA, VISTA.ancho),
  } as React.CSSProperties;

  return (
    <li style={sitio} className={realzada ? 'realzada' : undefined}>
      <div className="tarjeta-m">
        <div className="ventana-m">
          {/*
            El código «Embed» de SkylineWebcams, letra por letra: ni una clase
            ni un atributo de más. Lo que se le añade no va en el HTML: los
            avisos para realzar la cámara en la carta (el enlace cubre toda
            la tarjeta, ver .ventana-m a::after).
          */}
          {cargar && (
            <a
              href={c.pagina}
              target="_blank"
              onPointerEnter={() => onRealzar(true)}
              onPointerLeave={() => onRealzar(false)}
              onFocus={() => onRealzar(true)}
              onBlur={() => onRealzar(false)}
            >
              <img src={imagenSkyline(c)} alt={c.titulo} />
            </a>
          )}
        </div>
        <p className="pie-m">
          <span className="n-m" aria-hidden="true">
            {numero}
          </span>
          <span className="nombre-m">{c.nombre}</span>
          <span className="fuente-m" aria-hidden="true">
            En directo en SkylineWebcams ↗
          </span>
        </p>
      </div>
    </li>
  );
}
