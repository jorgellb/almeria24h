import { medidasHueco, piezasQueSeVen } from './logica.js';
import { useEffect, useState } from '../comun/react-de-wordpress.js';

function Pieza({ pieza, tesela }) {
  // En el carrusel cada imagen guarda la forma del hueco pequeño y llena el alto de la caja.
  const estilo = tesela ? { aspectRatio: `${tesela.ancho} / ${tesela.alto}` } : undefined;
  if (pieza.tipo === 'youtube') {
    return <div className="aa-vp-pieza aa-vp-youtube" style={estilo}>Vídeo de YouTube</div>;
  }
  if (pieza.tipo === 'video') {
    return <video className="aa-vp-pieza" style={estilo} src={pieza.url} muted autoPlay loop playsInline />;
  }
  return <img className="aa-vp-pieza" style={estilo} src={pieza.url} alt={pieza.empresa} />;
}

/** Fundido: una pieza encima de otra; cada `rotacionMs` se enciende la siguiente. */
function Fundido({ piezas, rotacionMs }) {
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
          <Pieza pieza={pieza} />
        </div>
      ))}
    </div>
  );
}

/**
 * Carrusel: como en la web, la tira va dos veces seguidas y se mueve hasta la
 * mitad, así el bucle no da saltos. Con una sola pieza se queda quieta.
 */
function Carrusel({ piezas, vueltaS, tesela }) {
  const quieta = piezas.length < 2;
  return (
    <div className={`aa-vp-carrusel${quieta ? ' aa-vp-quieta' : ''}`}>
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

/** El hueco tal como lo vería hoy un lector, con lo que hay en el editor aunque no esté guardado. */
export function VistaPrevia({ campana, grupo, formato, hoy }) {
  const piezas = piezasQueSeVen(campana, hoy);
  const medida = medidasHueco(grupo, formato);
  const carrusel = grupo === 'centro' && formato === 'pequeno';
  // El carrusel ocupa el ancho de la columna central; cada imagen, 300×250.
  const caja = carrusel ? { ancho: 970, alto: medida.alto } : medida;
  return (
    <div className="aa-vp">
      <div className="aa-vp-caja" style={{ '--aa-ancho': caja.ancho, '--aa-alto': caja.alto }}>
        {piezas.length === 0 ? (
          <p className="aa-vp-vacio">Ahora mismo este hueco no enseña nada.</p>
        ) : carrusel ? (
          <Carrusel piezas={piezas} vueltaS={campana.vueltaS} tesela={medida} />
        ) : (
          <Fundido piezas={piezas} rotacionMs={campana.rotacionMs} />
        )}
      </div>
      <p className="aa-vp-pie">Aproximación: en la web puede variar el recorte según la pantalla.</p>
    </div>
  );
}
