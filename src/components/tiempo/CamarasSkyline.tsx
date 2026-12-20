/**
 * El bloque «<Pueblo>, ahora mismo» de las cámaras de SkylineWebcams en
 * /tiempo, sobre la carta de su término: el de Mojácar (CamarasMojacar) y el
 * de Pulpí (CamarasPulpi) son este con sus datos.
 *
 * Van con el código de su botón «Embed», sin tocarlo: su imagen, servida por
 * ellos, enlazada a su página con el directo (ver src/data/camarasSkyline.ts).
 * Por eso aquí no hay visor propio ni hora: la imagen se pone tal cual y lo
 * nuestro, el número y el nombre, va debajo.
 *
 * El resto, como en Vera (CamarasVera.tsx): la carta llega aparte y solo
 * cuando el lector se acerca, y las imágenes también; en la pantalla ancha
 * cada tarjeta va encima de la carta, unida a su cámara por una línea, y en
 * el móvil, debajo.
 */
import React, { type ComponentType, type LazyExoticComponent, Suspense, useId, useRef, useState } from 'react';
import '../../styles/camaras.css';
import { ANCHO_TARJETA, type CamaraSkyline, imagenSkyline } from '../../data/camarasSkyline';
import { useALaVista } from './useALaVista';
import { useMedia } from './useMedia';

export type CartaDeCamaras = LazyExoticComponent<ComponentType<{ ancha: boolean; realzada: string | null }>>;

export interface BloqueSkyline {
  /** El id de la sección (#camaras-mojacar), al que apuntan los enlaces. */
  id: string;
  titulo: string;
  entradilla: string;
  camaras: readonly CamaraSkyline[];
  /** El viewBox de la carta grande, en el que van las tarjetas. */
  vista: { readonly ancho: number; readonly alto: number };
  /** Con lazySinFallo, no con lazy a secas: si el trozo no llega, sin él se queda en blanco toda la isla. */
  Carta: CartaDeCamaras;
}

export function CamarasSkyline({ bloque, quieto }: { bloque: BloqueSkyline; quieto: boolean }) {
  const { Carta, vista: v } = bloque;
  const titulo = useId();
  const escena = useRef<HTMLDivElement>(null);
  const cerca = useALaVista(escena, '900px 0px', true);
  const vista = useALaVista(escena, '0px 0px -20% 0px', true);
  const ancha = useMedia('(min-width: 1024px)');
  const [realzada, setRealzada] = useState<string | null>(null);

  return (
    <section id={bloque.id} className="camaras-v" aria-labelledby={titulo}>
      <header className="cabecera-v">
        <p className="antetitulo-t">
          <span className="directo-v" aria-hidden="true" />
          Cámaras en directo
        </p>
        <h2 id={titulo}>{bloque.titulo}</h2>
        <p className="entradilla-v">{bloque.entradilla}</p>
      </header>

      <figure className={`carta-v${vista ? ' vista' : ''}${quieto ? ' quieta' : ''}`}>
        <div ref={escena} className="escena-v">
          <div className="lienzo-v">
            {cerca && (
              <Suspense fallback={null}>
                <Carta ancha={ancha} realzada={realzada} />
              </Suspense>
            )}
          </div>
          <ol className="tarjetas-v tarjetas-m">
            {bloque.camaras.map((c, i) => (
              <Tarjeta
                key={c.id}
                c={c}
                numero={i + 1}
                vista={v}
                cargar={cerca}
                realzada={realzada === c.id}
                onRealzar={(si) => setRealzada((r) => (si ? c.id : r === c.id ? null : r))}
              />
            ))}
          </ol>
        </div>
        <figcaption className="creditos-v">
          Imágenes en directo de SkylineWebcams. Carta: © colaboradores de OpenStreetMap (ODbL); curvas de nivel,
          Copernicus.
        </figcaption>
      </figure>
    </section>
  );
}

const pct = (valor: number, total: number) => `${((valor / total) * 100).toFixed(3)}%`;

function Tarjeta({
  c,
  numero,
  vista,
  cargar,
  realzada,
  onRealzar,
}: {
  c: CamaraSkyline;
  numero: number;
  vista: BloqueSkyline['vista'];
  cargar: boolean;
  realzada: boolean;
  onRealzar: (si: boolean) => void;
}) {
  const sitio = {
    '--x': pct(c.tarjeta[0], vista.ancho),
    '--y': pct(c.tarjeta[1], vista.alto),
    '--w': pct(ANCHO_TARJETA, vista.ancho),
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
            <span className="largo-m">En directo en </span>SkylineWebcams ↗
          </span>
        </p>
      </div>
    </li>
  );
}
