import { APARATOS, medidasHueco, piezasQueSeVen, visiblesDe } from './logica.js';
import { useEffect, useState } from '../comun/react-de-wordpress.js';

/** Lo que separa dos imágenes del carrusel: 1,5rem en la web. */
const HUECO = 24;

function Pieza({ pieza, tesela, movil }) {
  // En el carrusel cada imagen guarda la forma del hueco pequeño; el ancho lo pone el CSS.
  const estilo = tesela ? { aspectRatio: `${tesela.ancho} / ${tesela.alto}` } : undefined;
  if (pieza.tipo === 'youtube') {
    return <div className="aa-vp-pieza aa-vp-youtube" style={estilo}>Vídeo de YouTube</div>;
  }
  if (pieza.tipo === 'video') {
    return <video className="aa-vp-pieza" style={estilo} src={pieza.url} muted autoPlay loop playsInline />;
  }
  // En el móvil, la imagen de móvil de la pieza si la tiene (huecos anchos).
  const url = movil && pieza.urlMovil ? pieza.urlMovil : pieza.url;
  return <img className="aa-vp-pieza" style={estilo} src={url} alt={pieza.empresa} />;
}

/** Fundido: una pieza encima de otra; cada `rotacionMs` se enciende la siguiente. */
function Fundido({ piezas, rotacionMs, movil }) {
  const [actual, setActual] = useState(0);
  useEffect(() => {
    if (piezas.length < 2) return undefined;
    const reloj = setInterval(() => setActual((i) => (i + 1) % piezas.length), rotacionMs);
    return () => clearInterval(reloj);
  }, [piezas.length, rotacionMs]);
  return (
    <div className="aa-vp-fundido" data-fundido={rotacionMs}>
      {piezas.map((pieza, i) => (
        <div key={pieza.id} className={`aa-vp-capa${i === actual ? ' aa-vp-visible' : ''}`}>
          <Pieza pieza={pieza} movil={movil} />
        </div>
      ))}
    </div>
  );
}

/**
 * Carrusel: como en la web, la tira va dos veces seguidas y se mueve hasta la
 * mitad, así el bucle no da saltos. Se ven `n` a la vez, cada una del ancho justo
 * para llenar la caja; si caben todas, se queda quieta y centrada.
 */
function Carrusel({ piezas, vueltaS, tesela, n }) {
  const quieta = piezas.length <= n;
  return (
    <div className={`aa-vp-carrusel${quieta ? ' aa-vp-quieta' : ''}`} style={{ '--aa-n': n }}>
      <div className="aa-vp-pista" style={quieta ? undefined : { animationDuration: `${vueltaS}s` }}>
        {[0, 1].map((copia) => (
          <div className="aa-vp-grupo" key={copia} aria-hidden={copia === 1 ? 'true' : undefined}>
            {piezas.map((pieza) => (
              <Pieza key={`${copia}-${pieza.id}`} pieza={pieza} tesela={tesela} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * La caja de un hueco central en un aparato, con las reglas de la web: el ancho
 * de la columna; en el carrusel, el alto de una imagen de las `n` que se ven; en
 * un ancho del móvil con alguna imagen de móvil, la caja de 300×250 (hasta 360).
 */
function cajaCentral({ piezas, formato, aparato, n }) {
  const columna = APARATOS.find(([id]) => id === aparato)[2];
  if (formato === 'pequeno') return { ancho: columna, alto: Math.round(((columna - HUECO * (n - 1)) / n) * 250 / 300) };
  if (aparato === 'movil' && piezas.some((pieza) => pieza.tipo === 'image' && pieza.urlMovil)) {
    const ancho = Math.min(columna, 360);
    return { ancho, alto: Math.round(ancho * 250 / 300) };
  }
  return { ancho: columna, alto: Math.round(columna * 330 / 970) };
}

/** El hueco tal como lo vería hoy un lector, con lo que hay en el editor aunque no esté guardado. */
export function VistaPrevia({ campana, grupo, formato, hoy, aparatoInicial = 'escritorio' }) {
  const [aparato, setAparato] = useState(aparatoInicial);
  const piezas = piezasQueSeVen(campana, hoy);
  const medida = medidasHueco(grupo, formato);
  const central = grupo === 'centro';
  const carrusel = central && formato === 'pequeno';
  const n = visiblesDe(campana?.visibles)[aparato];
  // Los laterales solo salen en el escritorio: su caja es la de siempre.
  const caja = central ? cajaCentral({ piezas, formato, aparato, n }) : medida;
  return (
    <div className="aa-vp">
      {central && (
        <div className="aa-vp-aparatos" role="group" aria-label="Ver en">
          {APARATOS.map(([id, rotulo]) => (
            <button key={id} type="button" className="button button-small" aria-pressed={aparato === id} onClick={() => setAparato(id)}>
              {rotulo}
            </button>
          ))}
        </div>
      )}
      <div className="aa-vp-caja" style={{ '--aa-ancho': caja.ancho, '--aa-alto': caja.alto }}>
        {piezas.length === 0 ? (
          <p className="aa-vp-vacio">Ahora mismo este hueco no enseña nada.</p>
        ) : carrusel ? (
          <Carrusel piezas={piezas} vueltaS={campana.vueltaS} tesela={medida} n={n} />
        ) : (
          <Fundido piezas={piezas} rotacionMs={campana.rotacionMs} movil={aparato === 'movil'} />
        )}
      </div>
      <p className="aa-vp-pie">Aproximación: en la web puede variar el recorte según la pantalla.</p>
    </div>
  );
}
