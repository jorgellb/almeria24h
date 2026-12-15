import { Bloque, Vacio } from './Comunes.jsx';
import { area, describirSerie, fechaCorta, fechaLarga, maximoComun, moverIndice, numero, trazado } from './logica.js';

// El dibujo se hace en estas unidades y el SVG se estira al ancho del bloque.
const ANCHO = 760;
const ALTO = 230;
const IZQUIERDA = 46;
const ARRIBA = 30;
const ABAJO = 24;
const W = ANCHO - IZQUIERDA - 8;
const H = ALTO - ARRIBA - ABAJO;

const recortar = (texto, largo) => (texto.length > largo ? texto.slice(0, largo - 1) + '…' : texto);

/** Las páginas vistas de cada día, con el periodo anterior detrás y el día más alto marcado. */
export function GraficoDias({ informe }) {
  const { useState } = wp.element;
  const [marcado, setMarcado] = useState(-1);
  const serie = informe.serie;
  const n = serie.length;
  if (!informe.resumen.visitas || !n) {
    return <Bloque titulo="Visitas por día" ancho><Vacio /></Bloque>;
  }

  const valores = serie.map((d) => d.visitas);
  const anteriores = informe.serieAnterior?.map((d) => d.visitas) ?? null;
  const maximo = maximoComun(valores, anteriores ?? []);
  const opciones = { ancho: W, alto: H, maximo };
  const x = (i) => (n === 1 ? W / 2 : (i * W) / (n - 1));
  const y = (v) => H - (v / maximo) * H;

  const iPico = informe.pico ? serie.findIndex((d) => d.fecha === informe.pico.fecha) : -1;
  let rotulo = null;
  if (iPico >= 0) {
    const px = x(iPico);
    const texto = recortar(`${fechaCorta(informe.pico.fecha)}${informe.pico.titulo ? ` · «${informe.pico.titulo}»` : ''}`, 56);
    const derecha = px > W / 2;
    rotulo = (
      <text className="aa-est-rotulo-pico" x={derecha ? px - 10 : px + 10} y={Math.max(12, y(serie[iPico].visitas) + 4)}
        textAnchor={derecha ? 'end' : 'start'}>{texto}</text>
    );
  }

  const elegir = (evento) => {
    const caja = evento.currentTarget.getBoundingClientRect();
    const relativo = ((evento.clientX - caja.left) / caja.width) * ANCHO - IZQUIERDA;
    setMarcado(Math.min(n - 1, Math.max(0, Math.round((relativo / W) * (n - 1)))));
  };
  // La primera flecha marca el último día; después se mueve de uno en uno.
  const teclas = (evento) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    setMarcado(marcado < 0 && evento.key.startsWith('Arrow') ? n - 1 : moverIndice(marcado, evento.key, n));
  };
  const dia = marcado >= 0 ? serie[marcado] : null;

  return (
    <Bloque titulo="Visitas por día" ancho>
      <div className="aa-est-grafico" tabIndex={0} onKeyDown={teclas} onMouseMove={elegir} onMouseLeave={() => setMarcado(-1)}
        aria-describedby="aa-est-dias-detalle">
        <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-labelledby="aa-est-dias-t aa-est-dias-d">
          <title id="aa-est-dias-t">Visitas por día</title>
          <desc id="aa-est-dias-d">{describirSerie(informe)}</desc>
          <g transform={`translate(${IZQUIERDA},${ARRIBA})`}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line className="aa-est-guia" x1={0} x2={W} y1={H - f * H} y2={H - f * H} />
                {f > 0 && <text className="aa-est-eje" x={-6} y={H - f * H + 4} textAnchor="end">{numero(Math.round(maximo * f))}</text>}
              </g>
            ))}
            <path className="aa-est-area" d={area(valores, opciones)} />
            {anteriores && <path className="aa-est-linea-anterior" d={trazado(anteriores, opciones)} />}
            <path className="aa-est-linea" d={trazado(valores, opciones)} />
            {iPico >= 0 && <circle className="aa-est-punto" cx={x(iPico)} cy={y(serie[iPico].visitas)} r={4.5} />}
            {rotulo}
            {dia && (
              <g>
                <line className="aa-est-marca" x1={x(marcado)} x2={x(marcado)} y1={0} y2={H} />
                <circle className="aa-est-punto-marcado" cx={x(marcado)} cy={y(dia.visitas)} r={4} />
              </g>
            )}
            {[0, Math.floor((n - 1) / 2), n - 1].filter((v, i, t) => t.indexOf(v) === i).map((i) => (
              <text key={i} className="aa-est-eje" x={x(i)} y={H + 17} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
                {fechaCorta(serie[i].fecha)}
              </text>
            ))}
          </g>
        </svg>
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
