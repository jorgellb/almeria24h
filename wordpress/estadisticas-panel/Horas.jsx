import { Bloque, Vacio } from './Comunes.jsx';
import { fraseHoras, horasPunta, maximoComun, numero } from './logica.js';

const ANCHO = 480;
const ALTO = 140;
const H = 112;
const PASO = ANCHO / 24;

/** Las vistas de cada hora del día, en hora de Madrid; las tres más altas en azul fuerte. */
export function Horas({ horas }) {
  const frase = fraseHoras(horas);
  if (!frase) return <Bloque titulo="A qué hora se lee"><Vacio /></Bloque>;
  const maximo = maximoComun(horas);
  const punta = new Set(horasPunta(horas, 3));
  return (
    <Bloque titulo="A qué hora se lee">
      <svg className="aa-est-horas" viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-labelledby="aa-est-horas-t aa-est-horas-d">
        <title id="aa-est-horas-t">Páginas vistas por hora del día</title>
        <desc id="aa-est-horas-d">{frase}</desc>
        {horas.map((v, h) => {
          const alto = (v / maximo) * H;
          return (
            <rect key={h} className={punta.has(h) ? 'aa-est-hora aa-est-hora-punta' : 'aa-est-hora'}
              x={h * PASO + 2} y={H - alto} width={PASO - 4} height={alto}>
              <title>{`${h} h: ${numero(v)}`}</title>
            </rect>
          );
        })}
        <line className="aa-est-guia" x1={0} x2={ANCHO} y1={H} y2={H} />
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} className="aa-est-eje" x={h * PASO + PASO / 2} y={H + 18} textAnchor="middle">{h} h</text>
        ))}
      </svg>
      <p className="aa-est-frase">{frase}</p>
    </Bloque>
  );
}
