import React, { useId } from 'react';
import { curvaSuave, esDeNoche, glifoDe } from '../../lib/cielo';
import { GlifoG } from './Glifo';

interface Hora {
  hora: string;
  temperatura: number | null;
  simbolo: string | null;
  noche: boolean;
  lluviaMm: number | null;
}

const HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' });

const ANCHO = 640;
const IZQ = 22;
const DER = ANCHO - 22;
const ARRIBA = 92;
const ABAJO = 168;
const SUELO = 206;

/**
 * Las próximas veinticuatro horas: la temperatura como una línea que se dibuja
 * al abrir la ficha, la lluvia en barras debajo y las horas sin sol en una
 * franja más oscura. Cada tres horas, el cielo y los grados.
 *
 * Empieza en la hora en curso según el reloj de quien mira, no según cuándo se
 * preparó la respuesta, que puede llevar media hora guardada.
 */
export const Curva24: React.FC<{ horas: Hora[]; ahora: number; lat: number; lon: number }> = ({ horas, ahora, lat, lon }) => {
  // Sin los signos que pone React en los id: dentro de url(#…) no todos los navegadores los tragan.
  const id = useId().replace(/[^\w-]/g, '');
  const serie = horas
    .filter((h) => Date.parse(h.hora) > ahora - 3_600_000 && h.temperatura != null)
    .slice(0, 24)
    // La noche, por el sol de ese sitio y no por el símbolo: la niebla no dice si es de día.
    .map((h) => ({ ...h, noche: esDeNoche(Date.parse(h.hora) + 1_800_000, lat, lon) })) as Array<
    Hora & { temperatura: number }
  >;
  if (serie.length < 4) return null;

  const temps = serie.map((h) => h.temperatura);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const margen = Math.max(1, (max - min) * 0.15);
  const paso = (DER - IZQ) / (serie.length - 1);
  const x = (i: number) => IZQ + i * paso;
  const y = (t: number) => ABAJO - ((t - (min - margen)) / (max - min + 2 * margen)) * (ABAJO - ARRIBA);
  const puntos = serie.map((h, i) => [x(i), y(h.temperatura)] as [number, number]);
  const linea = curvaSuave(puntos);
  const area = `${linea} L${x(serie.length - 1)},${SUELO - 26} L${x(0)},${SUELO - 26}Z`;

  const lluviaMax = Math.max(1, ...serie.map((h) => h.lluviaMm ?? 0));
  const lluviaTotal = serie.reduce((s, h) => s + (h.lluviaMm ?? 0), 0);

  // Las noches: tramos seguidos de horas con el sol bajo el horizonte.
  const noches: Array<[number, number]> = [];
  serie.forEach((h, i) => {
    if (!h.noche) return;
    const ultimo = noches.at(-1);
    if (ultimo && ultimo[1] === i - 1) ultimo[1] = i;
    else noches.push([i, i]);
  });

  const cadaTres = serie.map((_, i) => i).filter((i) => i % 3 === 0);
  const iMax = temps.indexOf(max);
  const iMin = temps.indexOf(min);

  return (
    <svg
      viewBox={`0 0 ${ANCHO} ${SUELO + 8}`}
      className="curva-t"
      role="img"
      aria-label={`Próximas horas: entre ${min} y ${max} grados${lluviaTotal > 0 ? `, ${lluviaTotal.toLocaleString('es-ES', { maximumFractionDigits: 1 })} litros de lluvia` : ', sin lluvia'}.`}
    >
      <defs>
        <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--ocre)" stopOpacity={0.28} />
          <stop offset="1" stopColor="var(--ocre)" stopOpacity={0} />
        </linearGradient>
      </defs>

      {noches.map(([a, b]) => (
        <rect
          key={a}
          className="noche"
          x={Math.max(0, x(a) - paso / 2)}
          y={0}
          width={Math.min(ANCHO, x(b) + paso / 2) - Math.max(0, x(a) - paso / 2)}
          height={SUELO - 20}
          rx={8}
        />
      ))}

      <path className="area" d={area} fill={`url(#${id}-area)`} />
      <path className="linea" d={linea} pathLength={1} />

      {/* La lluvia, de la base hacia arriba. */}
      {serie.map((h, i) =>
        h.lluviaMm && h.lluviaMm > 0 ? (
          <rect
            key={h.hora}
            className="gota"
            x={x(i) - paso * 0.32}
            width={paso * 0.64}
            y={SUELO - 26 - Math.max(2, (h.lluviaMm / lluviaMax) * 22)}
            height={Math.max(2, (h.lluviaMm / lluviaMax) * 22)}
            rx={2}
          />
        ) : null
      )}

      {cadaTres.map((i) => {
        const h = serie[i];
        const destacado = i === iMax || i === iMin;
        return (
          <g key={h.hora}>
            <GlifoG tipo={glifoDe(h.simbolo, null)} noche={h.noche} x={x(i)} y={26} tam={38} quieto />
            <text className="temp" x={x(i)} y={puntos[i][1] - 12} textAnchor="middle" fontWeight={destacado ? 800 : 600}>
              {h.temperatura}°
            </text>
            <circle className="punto" cx={x(i)} cy={puntos[i][1]} r={i === 0 ? 0 : 3.5} />
            <text className="hora" x={x(i)} y={SUELO} textAnchor="middle">
              {i === 0 ? 'Ahora' : `${HORA.format(new Date(h.hora))} h`}
            </text>
          </g>
        );
      })}

      <circle className="ahora-halo" cx={x(0)} cy={puntos[0][1]} r={6} />
      <circle className="ahora" cx={x(0)} cy={puntos[0][1]} r={6} />

      {lluviaTotal > 0 && (
        <text className="mm" x={DER} y={SUELO - 32} textAnchor="end">
          {lluviaTotal.toLocaleString('es-ES', { maximumFractionDigits: 1 })} l/m² en {serie.length} h
        </text>
      )}
    </svg>
  );
};
