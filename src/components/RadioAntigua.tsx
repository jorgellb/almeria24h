import React from 'react';

/**
 * Un receptor de válvulas, dibujado en SVG.
 *
 * Sustituye a tres intentos de tarjeta que no funcionaban: un rótulo con un
 * botón, un disco centrado y un dial plano. Todos decían «radio» con palabras;
 * éste lo es.
 *
 * LO QUE ESTÁ DIBUJADO ES UN APARATO DE VERDAD, con las piezas que tenía y en
 * el sitio donde iban: la caja de madera, la ventana del dial con su escala de
 * FM, la rejilla del altavoz, los dos mandos —sintonía y volumen—, la placa de
 * la marca y el ojo mágico. No es un icono de radio: es un receptor.
 *
 * Y LA ESCALA ES REAL. Va de 88 a 108 MHz, que es la banda de FM comercial, y
 * la aguja cae en el 105.6, que es donde emite. Quien compare esto con el dial
 * de su coche verá que cuadra; ésa es la diferencia entre dibujar un aparato y
 * dibujar un adorno con forma de aparato.
 *
 * TODO LO QUE SE MUEVE ES ESTADO, NO MEDIDA. Encendida, la bombilla del dial
 * calienta, la aguja brilla, el ojo mágico se abre y el cono del altavoz tiembla
 * un pelo. Nada de eso sube o baja con el sonido: de un `stream` remoto no se
 * puede leer el volumen sin meter el audio en Web Audio y arriesgarse a
 * cortarlo, y fingir que se mide sería dibujar un dato falso. Apagada, el
 * aparato está quieto y a oscuras, que es como está una radio apagada.
 */

const DESDE = 88;
const HASTA = 108;
const FRECUENCIA = 105.6;

/* La ventana del dial, en coordenadas del dibujo. */
const DIAL_X = 44;
const DIAL_ANCHO = 312;
const enDial = (mhz: number) => DIAL_X + ((mhz - DESDE) / (HASTA - DESDE)) * DIAL_ANCHO;

const ROTULADAS = [88, 92, 96, 100, 104, 108];

export const RadioAntigua: React.FC<{ encendida: boolean }> = ({ encendida }) => {
  return (
    <svg
      viewBox="0 0 400 268"
      className="radio-antigua block h-auto w-full"
      role="img"
      aria-label="Receptor de radio sintonizado en el 105.6 FM"
    >
      <defs>
        {/* La madera: nogal, con la veta más clara en el centro. */}
        <linearGradient id="ra-madera" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7b4b28" />
          <stop offset="45%" stopColor="#5e3720" />
          <stop offset="100%" stopColor="#3d2416" />
        </linearGradient>

        <linearGradient id="ra-bisel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a9763f" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#2a180e" stopOpacity="0.9" />
        </linearGradient>

        {/* El cristal del dial, encendido y apagado. */}
        <linearGradient id="ra-dial-on" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe9b0" />
          <stop offset="55%" stopColor="#f6cf7a" />
          <stop offset="100%" stopColor="#d9a94f" />
        </linearGradient>
        <linearGradient id="ra-dial-off" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3a3229" />
          <stop offset="100%" stopColor="#241e18" />
        </linearGradient>

        {/* Los mandos, de baquelita con reflejo. */}
        <radialGradient id="ra-mando" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#6b5642" />
          <stop offset="55%" stopColor="#3a2c20" />
          <stop offset="100%" stopColor="#1d1610" />
        </radialGradient>

        {/* La tela del altavoz: trama fina de verdad, no un color plano. */}
        <pattern id="ra-trama" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#2c2116" />
          <path d="M0 0h6M0 3h6" stroke="#a98a52" strokeWidth="1.1" opacity="0.55" />
          <path d="M0 0v6M3 0v6" stroke="#6d5531" strokeWidth="0.7" opacity="0.5" />
        </pattern>

        <filter id="ra-brillo" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <clipPath id="ra-ventana">
          <rect x={DIAL_X - 6} y="26" width={DIAL_ANCHO + 12} height="58" rx="7" />
        </clipPath>
      </defs>

      {/* ---------- la caja ---------- */}
      <rect x="6" y="6" width="388" height="240" rx="22" fill="url(#ra-madera)" />
      <rect
        x="6" y="6" width="388" height="240" rx="22"
        fill="none" stroke="url(#ra-bisel)" strokeWidth="2.5"
      />
      {/* Veta: unas pocas líneas, no un ruido que ensucie. */}
      <g opacity="0.16" stroke="#2a180e" fill="none">
        <path d="M14 60c90 14 200-10 372 6" strokeWidth="1.4" />
        <path d="M14 118c120 -16 210 18 372 -4" strokeWidth="1.1" />
        <path d="M14 196c140 12 190 -14 372 8" strokeWidth="1.2" />
      </g>

      {/* Los pies */}
      <rect x="52" y="246" width="46" height="12" rx="5" fill="#241509" />
      <rect x="302" y="246" width="46" height="12" rx="5" fill="#241509" />

      {/* ---------- la ventana del dial ---------- */}
      <rect x={DIAL_X - 10} y="22" width={DIAL_ANCHO + 20} height="66" rx="10" fill="#20160e" />
      <rect
        x={DIAL_X - 6} y="26" width={DIAL_ANCHO + 12} height="58" rx="7"
        fill={encendida ? 'url(#ra-dial-on)' : 'url(#ra-dial-off)'}
        style={encendida ? { animation: 'radio-luz 4s ease-in-out infinite' } : undefined}
      />

      <g clipPath="url(#ra-ventana)">
        {/* Las marcas de la escala */}
        <g stroke={encendida ? '#5a3a12' : '#5b5045'} strokeLinecap="round">
          {Array.from({ length: 41 }, (_, i) => {
            const mhz = DESDE + i * 0.5;
            const rotulada = ROTULADAS.includes(mhz);
            const entera = Number.isInteger(mhz);
            return (
              <line
                key={mhz}
                x1={enDial(mhz)}
                x2={enDial(mhz)}
                y1="66"
                y2={rotulada ? 46 : entera ? 54 : 59}
                strokeWidth={rotulada ? 1.8 : 1}
                opacity={rotulada ? 0.95 : entera ? 0.7 : 0.45}
              />
            );
          })}
        </g>

        {/* Los números de banda */}
        <g
          fill={encendida ? '#4a2f0e' : '#6b6055'}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="10"
        >
          {ROTULADAS.map((mhz) => (
            <text
              key={mhz}
              x={enDial(mhz)}
              y="42"
              /* Los de los extremos se anclan hacia dentro: centrados, el 88 y
                 el 108 se salían de la ventana y quedaban cortados por el
                 marco. */
              textAnchor={mhz === DESDE ? 'start' : mhz === HASTA ? 'end' : 'middle'}
            >
              {mhz}
            </text>
          ))}
        </g>

        <text
          x={DIAL_X + 4} y="78"
          fill={encendida ? '#6b4715' : '#5b5045'}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="8"
          letterSpacing="2"
        >
          FM · MHz
        </text>

        {/* La aguja, clavada en el 105.6 */}
        <g opacity={encendida ? 1 : 0.8}>
          {encendida && (
            <line
              x1={enDial(FRECUENCIA)} x2={enDial(FRECUENCIA)} y1="28" y2="82"
              stroke="#ff3b30" strokeWidth="5" filter="url(#ra-brillo)" opacity="0.55"
              style={{ animation: 'radio-aguja 2.6s ease-in-out infinite' }}
            />
          )}
          <line
            x1={enDial(FRECUENCIA)} x2={enDial(FRECUENCIA)} y1="28" y2="82"
            stroke="#d62b21" strokeWidth="2"
          />
        </g>
      </g>

      {/* El marco cromado de la ventana */}
      <rect
        x={DIAL_X - 10} y="22" width={DIAL_ANCHO + 20} height="66" rx="10"
        fill="none" stroke="#c9a86a" strokeWidth="2" opacity="0.55"
      />

      {/* ---------- la rejilla del altavoz ---------- */}
      <g style={encendida ? { animation: 'radio-cono 3.2s ease-in-out infinite', transformOrigin: '150px 168px' } : undefined}>
        <rect x="30" y="104" width="240" height="128" rx="12" fill="#1d1510" />
        <rect x="36" y="110" width="228" height="116" rx="9" fill="url(#ra-trama)" />
        <rect
          x="36" y="110" width="228" height="116" rx="9"
          fill="none" stroke="#c9a86a" strokeWidth="1.5" opacity="0.35"
        />
        {/* Los tres listones de madera que cruzaban la tela. */}
        <g fill="url(#ra-madera)" opacity="0.92">
          <rect x="36" y="140" width="228" height="8" rx="4" />
          <rect x="36" y="164" width="228" height="8" rx="4" />
          <rect x="36" y="188" width="228" height="8" rx="4" />
        </g>
      </g>

      {/* La placa de la marca */}
      <rect x="86" y="204" width="128" height="20" rx="4" fill="#1a120b" opacity="0.85" />
      <text
        x="150" y="218"
        textAnchor="middle"
        fill="#d9b877"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontSize="9"
        letterSpacing="2.4"
      >
        ACTUALIDAD
      </text>

      {/* ---------- los mandos ---------- */}
      {[
        { cx: 322, cy: 138, r: 30, etiqueta: 'sintonía' },
        { cx: 322, cy: 202, r: 22, etiqueta: 'volumen' },
      ].map((m) => (
        <g key={m.etiqueta}>
          <circle cx={m.cx} cy={m.cy + 2} r={m.r} fill="#150e08" opacity="0.6" />
          <circle cx={m.cx} cy={m.cy} r={m.r} fill="url(#ra-mando)" />
          <circle cx={m.cx} cy={m.cy} r={m.r - 5} fill="none" stroke="#c9a86a" strokeWidth="1" opacity="0.35" />
          {/* Las estrías del borde */}
          <g stroke="#c9a86a" strokeWidth="1" opacity="0.28">
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i / 16) * Math.PI * 2;
              return (
                <line
                  key={i}
                  x1={m.cx + Math.cos(a) * (m.r - 4)}
                  y1={m.cy + Math.sin(a) * (m.r - 4)}
                  x2={m.cx + Math.cos(a) * m.r}
                  y2={m.cy + Math.sin(a) * m.r}
                />
              );
            })}
          </g>
          {/* La muesca, girada según esté encendida o no: es lo que hace uno al
              encender la radio. */}
          <line
            x1={m.cx} y1={m.cy}
            x2={m.cx + (encendida ? 0.62 : -0.62) * m.r * 0.72}
            y2={m.cy - m.r * 0.72}
            stroke="#e6c98d" strokeWidth="2.4" strokeLinecap="round"
            style={{ transition: 'all .45s cubic-bezier(.2,.7,.3,1)' }}
          />
        </g>
      ))}

      {/* ---------- el ojo mágico ---------- */}
      <g>
        <circle cx="322" cy="96" r="13" fill="#0d1410" stroke="#c9a86a" strokeWidth="1.2" opacity="0.9" />
        <ellipse
          cx="322" cy="96" rx="8" ry="9"
          fill={encendida ? '#38f08a' : '#173a26'}
          opacity={encendida ? 0.95 : 0.5}
          style={
            encendida
              ? { animation: 'radio-ojo 2.8s ease-in-out infinite', transformOrigin: '322px 96px' }
              : undefined
          }
        />
        {encendida && (
          <ellipse cx="322" cy="96" rx="8" ry="9" fill="#38f08a" opacity="0.35" filter="url(#ra-brillo)" />
        )}
      </g>
    </svg>
  );
};
