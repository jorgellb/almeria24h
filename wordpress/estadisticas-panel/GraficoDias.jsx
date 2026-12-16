import { Bloque, Vacio } from './Comunes.jsx';
import { area, describirSerie, fechaCorta, fechaLarga, maximoComun, moverIndice, numero, trazado } from './logica.js';
import { useState } from '../comun/react-de-wordpress.js';

// Las líneas se dibujan en estas unidades y el SVG se estira al bloque (sin
// guardar la proporción, con el trazo de grosor fijo). Los textos y los puntos
// van en HTML encima, colocados en porcentajes: así se leen igual en el móvil
// que en una pantalla ancha.
const ANCHO = 1000;
const ALTO = 200;

const recortar = (texto, largo) => (texto.length > largo ? texto.slice(0, largo - 1) + '…' : texto);

/** Las páginas vistas de cada día, con el periodo anterior detrás y el día más alto marcado. */
export function GraficoDias({ informe }) {
  const [marcado, setMarcado] = useState(-1);
  const serie = informe.serie;
  const n = serie.length;
  if (!informe.resumen.visitas || !n) {
    return <Bloque titulo="Visitas por día" ancho><Vacio /></Bloque>;
  }

  const valores = serie.map((d) => d.visitas);
  const anteriores = informe.serieAnterior?.map((d) => d.visitas) ?? null;
  const maximo = maximoComun(valores, anteriores ?? []);
  const opciones = { ancho: ANCHO, alto: ALTO, maximo };
  const x = (i) => (n === 1 ? 50 : (i * 100) / (n - 1));
  const y = (v) => 100 - (v / maximo) * 100;
  const en = (i, v) => ({ left: `${x(i).toFixed(2)}%`, top: `${y(v).toFixed(2)}%` });

  const iPico = informe.pico ? serie.findIndex((d) => d.fecha === informe.pico.fecha) : -1;
  const textoPico = iPico >= 0
    ? `${fechaCorta(informe.pico.fecha)}${informe.pico.titulo ? ` · «${recortar(informe.pico.titulo, 60)}»` : ''}`
    : '';

  const elegir = (evento) => {
    const caja = evento.currentTarget.getBoundingClientRect();
    const fraccion = (evento.clientX - caja.left) / caja.width;
    setMarcado(Math.min(n - 1, Math.max(0, Math.round(fraccion * (n - 1)))));
  };
  // La primera flecha marca el último día; después se mueve de uno en uno.
  const teclas = (evento) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    setMarcado(marcado < 0 && evento.key.startsWith('Arrow') ? n - 1 : moverIndice(marcado, evento.key, n));
  };
  const dia = marcado >= 0 ? serie[marcado] : null;
  const ejeX = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, t) => t.indexOf(v) === i);

  return (
    <Bloque titulo="Visitas por día" ancho>
      {textoPico && <p className="aa-est-pico-texto">Día más alto: {textoPico}</p>}
      {/* Con las flechas se elige un día: para el lector de pantalla es un deslizador
          por los días del periodo, y anuncia cuál queda marcado. */}
      <div
        className="aa-est-grafico"
        role="slider"
        tabIndex={0}
        onKeyDown={teclas}
        aria-label="Día marcado en el gráfico"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={marcado >= 0 ? marcado + 1 : n}
        aria-valuetext={dia ? `${fechaLarga(dia.fecha)}: ${numero(dia.visitas)} páginas vistas` : 'Ningún día marcado'}
        aria-describedby="aa-est-dias-detalle"
      >
        <div className="aa-est-lienzo" onMouseMove={elegir} onMouseLeave={() => setMarcado(-1)}>
          <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" role="img" aria-labelledby="aa-est-dias-t aa-est-dias-d">
            <title id="aa-est-dias-t">Visitas por día</title>
            <desc id="aa-est-dias-d">{describirSerie(informe)}</desc>
            {[0, 0.5, 1].map((f) => (
              <line key={f} className="aa-est-guia" x1={0} x2={ANCHO} y1={ALTO - f * ALTO} y2={ALTO - f * ALTO} vectorEffect="non-scaling-stroke" />
            ))}
            <path className="aa-est-area" d={area(valores, opciones)} />
            {anteriores && <path className="aa-est-linea-anterior" d={trazado(anteriores, opciones)} vectorEffect="non-scaling-stroke" />}
            <path className="aa-est-linea" d={trazado(valores, opciones)} vectorEffect="non-scaling-stroke" />
            {dia && (
              <line className="aa-est-marca" x1={(x(marcado) * ANCHO) / 100} x2={(x(marcado) * ANCHO) / 100} y1={0} y2={ALTO}
                vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          <div aria-hidden="true">
            {[0.5, 1].map((f) => (
              <span key={f} className="aa-est-eje aa-est-eje-y" style={{ top: `${100 - f * 100}%` }}>{numero(Math.round(maximo * f))}</span>
            ))}
            {ejeX.map((i) => (
              <span key={i} className={`aa-est-eje aa-est-eje-x${i === 0 ? ' aa-est-primero' : i === n - 1 ? ' aa-est-ultimo' : ''}`}
                style={{ left: `${x(i)}%` }}>{fechaCorta(serie[i].fecha)}</span>
            ))}
            {iPico >= 0 && (
              <>
                <span className="aa-est-punto" style={en(iPico, serie[iPico].visitas)} />
                <span className={x(iPico) > 50 ? 'aa-est-rotulo-pico aa-est-a-la-izquierda' : 'aa-est-rotulo-pico'}
                  style={en(iPico, serie[iPico].visitas)}>{textoPico}</span>
              </>
            )}
            {dia && <span className="aa-est-punto-marcado" style={en(marcado, dia.visitas)} />}
          </div>
        </div>
      </div>
      <p className="aa-est-detalle" id="aa-est-dias-detalle" aria-live="polite">
        {dia
          ? `${fechaLarga(dia.fecha)}: ${numero(dia.visitas)} páginas vistas · ${numero(dia.visitantes)} visitantes · ${numero(dia.sesiones)} sesiones`
          : 'Pasa el ratón por el gráfico, o usa las flechas, para ver cada día.'}
      </p>
      <p className="aa-est-leyenda">
        <span className="aa-est-leyenda-este">este periodo</span>
        {anteriores && <span className="aa-est-leyenda-anterior">periodo anterior</span>}
      </p>
    </Bloque>
  );
}
