/**
 * Las miniaturas que se levantan sobre los mapas de los pueblos (26-dic): un
 * dibujo de papel recortado por hito, hecho a mano para esta web.
 *
 * Todas pisan en (0, 0) y crecen hacia arriba (y negativa), en las unidades del
 * mapa. El borde blanco de la tijera y la sombra se calculan del propio dibujo
 * (`scripts/dibujar-pueblos.mjs` → siluetas.json): al cambiar uno, hay que volver
 * a correrlo. La luz viene de la izquierda, como en las hojas del
 * relieve: el lado derecho de cada cosa es el oscuro.
 */

export interface Miniatura {
  /** El dibujo, sin el borde. */
  dibujo: string;
  /** Lo que no pisa el suelo (una gamba en el agua) no echa sombra de pie. */
  tumbada?: boolean;
}

const p = (d: string, fill: string, resto = '') => `<path d="${d}" fill="${fill}"${resto}/>`;
const l = (d: string, color: string, grosor = 1) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round"/>`;
const c = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
/** Una fila de ventanas iguales. */
const ventanas = (xs: number[], y: number, w: number, h: number, fill: string) =>
  p(xs.map((x) => `M${x} ${y}h${w}v${h}h-${w}z`).join(''), fill);

export const MINIATURAS: Record<string, Miniatura> = {
  /* Antas: la copa de El Argar. */
  copa: {
    dibujo:
      p('M-18-46h36c1 12-5 20-13 22-1 8 2 16 9 21v3h-28v-3c7-5 10-13 9-21-8-2-14-10-13-22z', '#7b553c') +
      p('M4-46h14c1 12-5 20-13 22-1 8 2 16 9 21v3h-12c-2-10-2-18-2-25 5-4 6-12 4-21z', '#553624') +
      '<ellipse cx="0" cy="-46" rx="18" ry="3.600" fill="#3d2618"/>' +
      l('M-13-39c1 5 4 9 7 11M-3-19c0 6-2 10-5 14', '#c1936c', 2),
  },
  /* Antas: la ermita de la Virgen de la Cabeza, en lo alto del Cabezo María. */
  ermita: {
    dibujo:
      p('M-6-23l5-6 5 6v23h-10z', '#ffffff') +
      p('M-13-12l7-6v18h-7z', '#f3ede0') +
      p('M4-20l9 8v12h-9z', '#d8cdb8') +
      p('M-3-22a2 2 0 0 1 4 0v3h-4z', '#8a6a3b') +
      p('M-4 0v-8a3 3 0 0 1 6 0v8z', '#6b4a2c') +
      l('M-1-29v-5M-3-32h4', '#6b4a2c', 1.200),
  },
  /* Arboleas: el olivo, la madera de Pedro Gilabert. */
  olivo: {
    dibujo:
      p('M-7 0c4-6 3-12-1-18l5-1 3 5 4-6 5 2c-4 6-4 12 0 18z', '#8b6848') +
      p('M3-14l3-5 3 1c-4 6-4 12 0 18h-6c-2-5-2-9 0-14z', '#644630') +
      c(-12, -25, 9, '#93a375') + c(-4, -34, 11, '#a5b487') + c(9, -34, 11, '#8a9b6c') + c(13, -24, 8.500, '#738658') +
      c(1, -24, 9, '#93a375') + c(-7, -38, 5, '#bcc99f') + c(-15, -28, 4, '#adbb8f') +
      [[-9, -24], [-1, -29], [7, -26], [13, -31], [3, -38], [-14, -21], [15, -21]].map(([x, y]) => c(x, y, 1.500, '#4b3a52')).join(''),
  },
  /* Bédar: el caserío, blanco y en cuesta. */
  casas: {
    dibujo:
      p('M-7-24h7v24h-7z', '#ffffff') + p('M0-24h11v24h-11z', '#dfe4ea') +
      p('M0-29h5v5h-5z', '#ffffff') +
      p('M-15-16h12v16h-12z', '#f6f7f8') + p('M4-15h13v15h-13z', '#cdd5de') +
      p('M-22-9h13v9h-13z', '#ffffff') + p('M7-7h15v7h-15z', '#e9edf1') +
      ventanas([-19, -13], -6, 2.400, 3, '#57687c') + ventanas([-12, 7], -13, 2.400, 3, '#57687c') +
      ventanas([-5, 3], -21, 2.400, 3, '#57687c') + ventanas([11, 17], -5, 2.400, 3, '#57687c'),
  },
  /* Bédar: el cable minero que bajaba el hierro hasta Garrucha. */
  vagoneta: {
    dibujo:
      l('M-30-47Q0-37 38-33', '#4a525c', 1.300) +
      l('M-7 0l6-40M7 0l-6-40M-4-13h8M-5-13l7-12M5-13l-7-12M-3-25h6', '#8a6a4c', 2.600) +
      p('M-11-42h22v4h-22z', '#6d5039') +
      c(-9, -42, 2, '#3f464f') + c(9, -40, 2, '#3f464f') +
      l('M18-37v5M13-30l5-4 5 4', '#4a525c', 1.300) +
      p('M10-31h16l-2.500 10h-11z', '#7e4b3a') + p('M19-31h7l-2.500 10h-5z', '#5d3528') +
      p('M11-31c3-5 11-5 14 0z', '#a9695a'),
  },
  /* Carboneras: el castillo de San Andrés. */
  castillo: {
    dibujo:
      p('M-11-16h22v16h-22z', '#e2c59a') +
      p('M-25-22h3v3h3v-3h3v3h3v-3h3v22h-15z', '#f0d9b5') + p('M-15-19h3v-3h3v22h-6z', '#d9bb8d') +
      p('M10-22h3v3h3v-3h3v3h3v-3h3v22h-15z', '#e2c59a') + p('M18-19h4v-3h3v22h-7z', '#bd9b6d') +
      p('M-4 0v-7a4 4 0 0 1 8 0v7z', '#6b4d38') +
      ventanas([-19, 15], -13, 2, 4, '#6b4d38') + l('M-9-13h18', '#bd9b6d', 1),
  },
  /* Carboneras: el faro de Mesa Roldán. */
  faro: {
    dibujo:
      p('M-13-11h28v11h-28z', '#ffffff') + p('M4-11h11v11h-11z', '#d9dee3') +
      p('M-5-11l2-27h8l2 27z', '#ffffff') + p('M2-38h3l2 27h-4z', '#cfd6dc') +
      l('M-4.300-20h10.600M-3.600-29h9.200', '#b9c2ca', 1.200) +
      p('M-5-41h12v3h-12z', '#4b5560') + p('M-3-48h8v7h-8z', '#ffe08a') + p('M-4-48l5-5 5 5z', '#4b5560') +
      ventanas([-9, 9], -7, 2.500, 3.500, '#4b5560') + p('M-1 0v-5h4v5z', '#4b5560'),
  },
  /* Cuevas: el castillo del Marqués de los Vélez. */
  alcazaba: {
    dibujo:
      p('M-32-23h4v3h4v-3h4v3h4v-3h4v3h4v20h-24z', '#ecc98f') +
      p('M-8-31h3v3h4v-3h4v3h4v-3h4v3h4v-3h3v31h-26z', '#d9ae6d') + p('M8-28h3v-3h4v3h0v-3h3v31h-10z', '#b78748') +
      p('M18-13h6v-3h4v3h4v13h-14z', '#c99a59') +
      p('M-3-22h4v5h-4zM10-22h3v5h-3zM-26-14h3v4h-3zM-17-14h3v4h-3z', '#6b4628') +
      p('M-2 0v-7a3.500 3.500 0 0 1 7 0v7z', '#6b4628') + l('M-30-5h20M19-6h11', '#b78748', 1),
  },
  /* Cuevas: las chimeneas de las fundiciones de la plata. */
  chimenea: {
    dibujo:
      p('M-10-8h24v8h-24z', '#c98a5e') + p('M4-8h10v8h-10z', '#9b6340') +
      p('M-5-8l2-38h6l2 38z', '#dc9d70') + p('M1-46h2l2 38h-4z', '#a96c46') +
      p('M-4-49h8v3h-8z', '#8a5636') +
      l('M-4.500-16h9M-4-25h8M-3.500-34h7', '#8a5636', 0.900) +
      p('M-7 0v-4a2 2 0 0 1 4 0v4z', '#5c3a26'),
  },
  /* Garrucha: la gamba roja, saltando del agua. */
  gamba: {
    tumbada: true,
    dibujo:
      l('M31-30c12-3 19-10 21-20M31-28c13 1 20 7 25 17', '#d8584a', 1.300) +
      l('M20-20l5 9M14-19l3 10M8-17l0 10M2-13l-3 9M26-21l7 6', '#c9473b', 1.700) +
      p('M-17-3c-6 5-13 3-12-2 3-1 5-2 6-4-4-1-6-6-3-9 5-1 8 2 9 7z', '#e0604f') +
      p('M-20-4c-1-19 10-33 28-33 7 0 14 3 20 7l9 1-9 3c-3 5-9 7-16 7-10 0-16 5-18 14-2 7-12 8-14 1z', '#ec6a58') +
      p('M12-36c6 1 11 3 16 6l9 1-9 3c-3 5-9 7-16 7 4-5 4-11 0-17z', '#d14a3e') +
      l('M12-36c4 5 4 12 0 17M3-35c4 5 5 10 2 17M-6-31c4 4 6 8 5 14M-13-24c5 2 8 5 8 11M-18-15c5 0 9 2 11 7', '#b53a30', 1.300) +
      l('M-14-20c4-8 11-13 20-14', '#ffb1a0', 2) +
      c(27, -29, 2.300, '#2a1518') + c(26.300, -29.700, 0.700, '#ffffff'),
  },
  /* Huércal-Overa: la torre nazarí. */
  nazari: {
    dibujo:
      p('M-15-39h4v4h4v-4h5v4h5v-4h0v39h-18z', '#e6c391') +
      p('M3-39h4v4h4v-4h4v39h-12z', '#ba8f5a') +
      p('M-8-28a2.500 2.500 0 0 1 5 0v5h-5zM7-28a2 2 0 0 1 4 0v5h-4z', '#6d4a2c') +
      p('M-8 0v-9a3.500 3.500 0 0 1 7 0v9z', '#6d4a2c') +
      l('M-15-31h30M-15-17h30', '#cda873', 1.200) + l('M3-31h12M3-17h12', '#9d7443', 1.200),
  },
  /* Los Gallardos: la iglesia de San José. */
  iglesia: {
    dibujo:
      p('M-18-19l12-10 12 10v19h-24z', '#ffffff') +
      p('M12-25l8 6v19h-8z', '#cfdad6') +
      p('M0-39h12v39h-12z', '#fbfaf4') + p('M7-39h5v39h-5z', '#d3ddd8') +
      p('M-1-38l7-9 7 9z', '#77685a') + p('M6-47l7 9h-5z', '#594d42') +
      l('M6-47v-5M4-50h4', '#3b4a48', 1.200) +
      p('M4-32a2 2 0 0 1 4 0v5h-4z', '#3b4a48') +
      p('M-12 0v-8a4 4 0 0 1 8 0v8z', '#77685a') + c(-8, -18, 2.600, '#77685a'),
  },
  /* Lubrín: un rosco de los que llueven el día de San Sebastián. */
  rosco: {
    dibujo:
      p('M0-43c12 0 21 9 21 21.500S12 0 0 0-21-9-21-21.500-12-43 0-43zm0 14.500a7.200 7.200 0 1 0 0 14.400 7.200 7.200 0 0 0 0-14.400z', '#d58f45', ' fill-rule="evenodd"') +
      p('M4-42.600C14-40.500 21-32 21-21.500 21-9 12 0 0 0c-5 0-9.500-1.500-13-4.200 14 2.700 26-4.300 26-17.800 0-9-3-15.800-9-20.600z', '#ad672b') +
      p('M0-28.500a7.200 7.200 0 0 0-7.200 7.200c0 2 .8 3.800 2 5.100-.3-5 3-9.600 9.300-11a7 7 0 0 0-4.100-1.300z', '#8a4d1f') +
      l('M-15.500-28.500q1.500-5 6-8M-3.500-39.500q5-.8 9 1M12.500-34q4 4 4.500 9.500M16-15q-2 5-6 8M2.500-3.500q-5 .5-9-1.500M-13-8.500q-3.500-4-4-9', '#f6d9a4', 2.600),
  },
  /* Lubrín: el mármol de El Tranco, blanco y verde. */
  marmol: {
    dibujo:
      p('M-19-19l9-7h29l-9 7z', '#fbfcf9') +
      p('M-19-19h29v19h-29z', '#e6ebe4') +
      p('M10-19l9-7v19l-9 7z', '#a9b8ab') +
      l('M-17-6q6-6 11-5t8-7M-8-1q4-6 9-6t8-5M-9-22q6 1 10-3', '#5e8d72', 1.400) +
      l('M12-9q3-1 5-6', '#4a7560', 1.200),
  },
  /* Mojácar: las casas apiladas. */
  cubos: {
    dibujo:
      p('M-1-41h7v12h-7z', '#ffffff') + p('M3-41h3v12h-3z', '#c6d2ea') +
      p('M-8-36h11v14h-11z', '#ffffff') + p('M0-36h3v14h-3z', '#cfd9ee') + p('M3-35h9v14h-9z', '#eef2fb') + p('M9-35h3v14h-3z', '#b9c8e6') +
      p('M-15-28h13v14h-13z', '#f7f9fe') + p('M-5-28h3v14h-3z', '#c6d2ea') + p('M-2-26h11v13h-11z', '#ffffff') + p('M6-26h3v13h-3z', '#cfd9ee') + p('M9-27h10v14h-10z', '#eef2fb') + p('M16-27h3v14h-3z', '#b3c3e3') +
      p('M-22-19h12v19h-12z', '#ffffff') + p('M-13-19h3v19h-3z', '#cfd9ee') + p('M-10-16h13v16h-13z', '#f7f9fe') + p('M0-16h3v16h-3z', '#c6d2ea') + p('M3-15h12v15h-12z', '#ffffff') + p('M12-15h3v15h-3z', '#cfd9ee') + p('M15-19h10v19h-10z', '#eef2fb') + p('M22-19h3v19h-3z', '#b3c3e3') +
      p('M-28-10h9v10h-9z', '#ffffff') + p('M-22-10h3v10h-3z', '#c6d2ea') + p('M24-11h6v11h-6z', '#dde5f5') +
      p('M-26 0v-5h2.500v5zM-18 0v-6h3v6zM-7 0v-6h3v6zM6 0v-6h3v6zM17 0v-6h3v6z', '#3f66b0') +
      ventanas([-18, -7, 6, 17], -13, 2.200, 2.600, '#5a78b4') + ventanas([-12, 1, 11], -23, 2.200, 2.600, '#5a78b4') + ventanas([-5, 5], -32, 2.200, 2.600, '#5a78b4'),
  },
  /* Mojácar: el castillo de Macenas, asomado a la playa. */
  macenas: {
    dibujo:
      p('M-14 0l3-24h21l5 24z', '#e9d2a4') + p('M3-24h7l5 24h-10z', '#c3a26c') +
      p('M-12-28h23v4h-23z', '#d8bb84') + p('M4-28h7v4h-7z', '#a98751') +
      p('M-3-13h5v5h-5z', '#6b4f30') + l('M-12-8h9M4-15h7M-10-18h6', '#c3a26c', 1),
  },
  /* Pulpí: la geoda abierta. */
  geoda: {
    dibujo:
      p('M-28-10c-2-12 6-25 19-29 14-5 30-1 35 11 5 11 0 22-10 26-13 5-41 5-44-8z', '#6a5547') +
      p('M-22-12c-1-9 5-18 15-22 11-4 23-1 27 8 4 8 0 16-8 19-10 4-32 5-34-5z', '#3b2f45') +
      p('M-21-11l5-11 7 6-1 10c-5 0-10-1-11-5z', '#d9d1f4') + p('M-16-22l7 6-1 10-4-1z', '#a596dc') +
      p('M-14-26l5-6 8 9-4 7-7-2z', '#f4f1ff') + p('M-9-32l8 9-4 7z', '#bdb0ea') +
      p('M-3-34l9 0 1 11-7 4-4-6z', '#e6e0fb') + p('M6-34l1 11-7 4z', '#a293dc') +
      p('M8-32c5 1 9 4 11 8l-9 5-4-6z', '#f4f1ff') + p('M19-24l-9 5-4-6z', '#c4b8ee') +
      p('M20-20c1 5-1 9-6 12l-7-6 4-6z', '#d9d1f4') + p('M14-8l-7-6 4-6z', '#9484d2') +
      p('M-10-6l4-13 8 6 1 7c-4 1-9 1-13 0z', '#ffffff') + p('M-6-19l8 6 1 7-6 1z', '#cfc5f3') +
      p('M2-6l5-11 6 9c-3 1-7 2-11 2z', '#ece7ff') + p('M7-17l6 9-6 1z', '#b1a3e4') +
      l('M-23-23c3-6 8-10 14-12', '#947b69', 2),
  },
  /* Pulpí: el castillo de San Juan de los Terreros, sobre el mar. */
  bateria: {
    dibujo:
      p('M-20 0l3-15h31l4 15z', '#ecd3a6') + p('M5-15h9l4 15h-11z', '#c6a672') +
      p('M-10-22h13v7h-13z', '#dcbf8b') + p('M-1-22h4v7h-4z', '#b08f5a') +
      p('M-4 0v-6a2.500 2.500 0 0 1 5 0v6z', '#6b4f30') + l('M-17-15h31', '#b08f5a', 1.200) +
      l('M-4-22v-9', '#5b4636', 1.200) + p('M-4-31l8 2.500-8 2.500z', '#7a68b8'),
  },
  /* Turre: el campanario de la Purísima. */
  campanario: {
    dibujo:
      p('M-15-14l12-9 6 5v18h-18z', '#fbf3dc') + p('M5-22l9 8v14h-9z', '#d6c79f') +
      p('M-5-32h10v32h-10z', '#f4e5bd') + p('M1-32h4v32h-4z', '#cdb988') +
      p('M-6-31l6-8 6 8z', '#b9653c') + p('M0-39l6 8h-4z', '#8f4a2a') +
      p('M-2-26a2 2 0 0 1 4 0v4h-4z', '#5c4a30') + p('M-3 0v-7a3 3 0 0 1 6 0v7z', '#5c4a30') + l('M0-39v-4M-1.700-41.500h3.400', '#5c4a30', 1.100),
  },
  /* Turre: la tortuga mora de Sierra Cabrera. */
  tortuga: {
    dibujo:
      p('M21-11c4-5 11-4 11 1 0 4-5 6-11 5z', '#b9a564') + c(28, -10.500, 1, '#2f2a1c') +
      p('M-19-6l-2 6h8l3-6zM11-6l3 6h8l-3-6z', '#9b8749') + p('M-25-5l-5 2 6 1z', '#9b8749') +
      p('M-25-5c1-14 12-22 25-22 12 0 21 8 23 20q-24 6-48 2z', '#d8b651') +
      p('M8-26c9 3 14 10 15 19q-8 2-17 3c4-7 5-15 2-22z', '#b08d33') +
      p('M-6-25l11 0 4 9-9 6-10-6zM-9-24l-2 7-9 3c1-4 5-8 11-10zM8-25l3 8 9 3c-2-5-6-9-12-11zM-12-15l10 6-1 5-17-2-3-4zM12-15l-10 6 1 5 17-2 1-4z', '#4d3c1e') +
      p('M-3-22l6 0 2 5-5 3-6-3zM-9-12l5 3-7 2zM10-12l-5 3 8 1z', '#d8b651') +
      l('M-25-5q24 5 48-2', '#8a6d26', 1.600),
  },
  /* Vera: la plaza de toros. */
  plaza: {
    dibujo:
      p('M-31-20h62v8c0 8-14 12-31 12s-31-4-31-12z', '#f6d9a3') + p('M8-20h23v8c0 7-10 10-22 11.500z', '#d49a50') +
      '<ellipse cx="0" cy="-20" rx="31" ry="15" fill="#fbeed2"/><ellipse cx="0" cy="-20" rx="27" ry="12.500" fill="#c9793a"/>' +
      '<ellipse cx="0" cy="-18.800" rx="22.500" ry="9.600" fill="#e9b76f"/><ellipse cx="0" cy="-17.800" rx="17.500" ry="7" fill="#a8432e"/><ellipse cx="0" cy="-16.800" rx="16" ry="6" fill="#f3d58f"/>' +
      p('M-16-16.800a16 6 0 0 1 32 0q-6-3.600-16-3.600t-16 3.600z', '#d8ac5e') +
      p([-26, -19, -11, 7, 15, 22].map((x) => `M${x} ${-4.500 - Math.abs(x) * 0.130}v-4a2 2 0 0 1 4 0v4z`).join(''), '#8a4f26') +
      p('M-4 0v-7a4 4 0 0 1 8 0v7z', '#7a3b1f') + l('M-30-15c4 6 16 9 30 9s26-3 30-9', '#e2b36c', 0.900),
  },
  /* Zurgena: la torre del Reloj. */
  reloj: {
    dibujo:
      p('M-9-33h18v33h-18z', '#f4e6cc') + p('M3-33h6v33h-6z', '#cdb794') +
      p('M-11-35l11-10 11 10v2h-22z', '#b7603f') + p('M0-45l11 10v2h-7z', '#8d4329') +
      l('M0-45v-6M0-50l4 1.500', '#33546e', 1.300) +
      c(-2, -25, 4.600, '#ffffff') + `<circle cx="-2" cy="-25" r="4.600" fill="none" stroke="#33546e" stroke-width="1.200"/>` + l('M-2-25v-2.800M-2-25l2 1', '#33546e', 1) +
      p('M-5-15h5v5h-5z', '#6b5641') + p('M-5 0v-5h5v5z', '#6b5641') + l('M-9-18h18', '#cdb794', 1),
  },
  /* Zurgena: el tren que paraba en La Alfoquía. */
  tren: {
    dibujo:
      `<g fill="#ffffff" opacity=".9">${c(16, -31, 4, '#ffffff')}${c(8, -37, 5.500, '#ffffff')}${c(-4, -42, 6.500, '#ffffff')}</g>` +
      p('M-24-13h16v9h-16z', '#33546e') + p('M-22-24h14v11h-14z', '#3f6785') + p('M-24-26h18v3h-18z', '#22394b') + p('M-19-21h8v6h-8z', '#d9e8f2') +
      p('M-8-17h22c5 0 8 3 8 7v6h-30z', '#3f6785') + p('M-8-10h30v6h-30z', '#2c4a61') +
      p('M11-24h6v7h-6zM10-26h8v2.500h-8z', '#22394b') + p('M0-20h5v3h-5z', '#c79a3f') +
      l('M3-17v13M-3-17v13', '#22394b', 1) + p('M22-6l5 4h-6z', '#a33b2e') +
      [-18, -5, 5, 15].map((x) => c(x, -3, 4, '#1d2a35') + c(x, -3, 1.700, '#c79a3f')).join('') +
      l('M-18-3h33', '#a9b9c5', 1.100),
  },
};
