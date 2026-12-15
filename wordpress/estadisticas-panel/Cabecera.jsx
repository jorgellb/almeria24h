import { lineaHoy, lineaPeriodo } from './logica.js';

export const PERIODOS = [7, 30, 90, 365];

/** Rótulo, titular, fechas del periodo, lo de hoy y el selector de periodo. */
export function Cabecera({ dias, informe, alCambiarDias }) {
  return (
    <header className="aa-est-cabecera">
      <div className="aa-est-cabecera-texto">
        <p className="aa-est-rotulo">ACTUALIDAD ALMANZORA · AUDIENCIA</p>
        <h1 className="aa-est-titular">Los últimos {dias} días</h1>
        {informe && <p className="aa-est-periodo">{lineaPeriodo(informe)}</p>}
        {informe && <p className="aa-est-hoy">{lineaHoy(informe)}</p>}
      </div>
      <div className="aa-est-selector" role="group" aria-label="Periodo">
        {PERIODOS.map((n) => (
          <button
            key={n}
            type="button"
            className="aa-est-periodo-boton"
            onClick={() => alCambiarDias?.(n)}
            aria-pressed={n === dias ? 'true' : 'false'}
          >
            {n} días
          </button>
        ))}
      </div>
    </header>
  );
}
