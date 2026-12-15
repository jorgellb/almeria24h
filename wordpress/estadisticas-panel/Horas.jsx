import { Bloque, Vacio } from './Comunes.jsx';
import { fraseHoras, horasPunta, maximoComun, numero } from './logica.js';

const ALTO = 100;
const MARCAS = [0, 6, 12, 18, 23];

/**
 * Las vistas de cada hora del día, en hora de Madrid; las tres más altas en
 * azul fuerte. Las barras se estiran al bloque; las horas van en HTML debajo.
 */
export function Horas({ horas }) {
  const frase = fraseHoras(horas);
  if (!frase) return <Bloque titulo="A qué hora se lee"><Vacio /></Bloque>;
  const maximo = maximoComun(horas);
  const punta = new Set(horasPunta(horas, 3));
  return (
    <Bloque titulo="A qué hora se lee">
      <svg className="aa-est-horas" viewBox={`0 0 240 ${ALTO}`} preserveAspectRatio="none" role="img"
        aria-labelledby="aa-est-horas-t aa-est-horas-d">
        <title id="aa-est-horas-t">Páginas vistas por hora del día</title>
        <desc id="aa-est-horas-d">{frase}</desc>
        {horas.map((v, h) => {
          const alto = (v / maximo) * ALTO;
          return (
            <rect key={h} className={punta.has(h) ? 'aa-est-hora aa-est-hora-punta' : 'aa-est-hora'}
              x={h * 10 + 1} y={ALTO - alto} width={8} height={alto}>
              <title>{`${h} h: ${numero(v)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="aa-est-horas-eje" aria-hidden="true">
        {MARCAS.map((h) => (
          <span key={h} className="aa-est-eje" style={{ gridColumn: h + 1 }}>{h} h</span>
        ))}
      </div>
      <p className="aa-est-frase">{frase}</p>
    </Bloque>
  );
}
