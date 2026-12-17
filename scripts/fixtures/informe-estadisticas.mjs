// Un informe de estadísticas de ejemplo con la forma de
// GET almanzora/v1/estadisticas/informe (el contrato está en
// docs/superpowers/plans/2026-12-15-estadisticas-periodico.md). Lo usan las
// pruebas de la pantalla y el banco de fotos (scripts/banco-estadisticas.mjs).

const DIA = 86_400_000;

/** Las fechas AAAA-MM-DD de N días seguidos que acaban en `hasta`. */
function fechas(hasta, n) {
  const fin = Date.parse(hasta + 'T12:00:00Z');
  return Array.from({ length: n }, (_, i) => new Date(fin - (n - 1 - i) * DIA).toISOString().slice(0, 10));
}

const reparto = (filas, sinDato = 0) => ({ total: filas.reduce((s, [, v]) => s + v, 0), sinDato, filas: filas.map(([etiqueta, valor]) => ({ etiqueta, valor })) });

const TITULARES = [
  ['/corte-agua-huercal-overa/', 'Corte de agua en Huércal-Overa este jueves', 'Mancomunidad', 4820, 78],
  ['/feria-vera-record/', 'La Feria de Vera bate su récord de visitantes', 'Cultura', 3610, 64],
  ['/accidente-a7-cuevas/', 'Accidente en la A-7 a la altura de Cuevas', 'Sucesos', 3155, 81],
  ['/mojacar-navidad/', 'Mojácar presenta su programa de Navidad', 'Turismo', 2240, 59],
  ['/regadio-almanzora/', '12 millones para el regadío del Almanzora', 'Agricultura', 1980, 71],
];

/** Un periodo de `dias` días que acaba el 14-dic-2026, con un pico el 6-dic. */
function serieDe(dias, hasta = '2026-12-14') {
  return fechas(hasta, dias).map((fecha, i) => {
    const visitas = fecha === '2026-12-06' ? 3060 : 1300 + ((i * 37) % 260) + (i % 7 === 5 ? 180 : 0);
    return { fecha, visitas, visitantes: Math.round(visitas * 0.21), sesiones: Math.round(visitas * 0.26) };
  });
}

export function informeEjemplo(cambios = {}) {
  const dias = cambios.dias ?? 30;
  const serie = serieDe(dias);
  const desde = serie[0].fecha;
  const anteriores = fechas(new Date(Date.parse(desde + 'T12:00:00Z') - DIA).toISOString().slice(0, 10), dias);
  const paginas = [
    ...TITULARES.map(([ruta, titulo, seccion, visitas, profundidadMedia], i) => ({ ruta, titulo, seccion, visitas, segundosMedia: 140 + i * 13, profundidadMedia })),
    ...Array.from({ length: 20 }, (_, i) => ({
      ruta: `/noticia-${i + 6}/`, titulo: `Noticia de ejemplo número ${i + 6}`, seccion: ['Sucesos', 'Cultura', 'Deportes'][i % 3],
      visitas: 1800 - i * 70, segundosMedia: 95 + i, profundidadMedia: 50 + (i % 30),
    })),
  ];
  const horas = [40, 22, 10, 6, 5, 9, 60, 210, 420, 380, 300, 290, 310, 330, 360, 280, 260, 270, 300, 340, 400, 470, 360, 150];
  const base = {
    dias,
    desde,
    hasta: '2026-12-14',
    anterior: { desde: anteriores[0], hasta: anteriores[anteriores.length - 1], comparable: dias < 365 },
    generado: '21:40',
    hoy: { fecha: '2026-12-15', visitas: 1234, visitantes: 456, sesiones: 300 },
    resumen: { visitas: 47012, visitantes: 9870, sesiones: 12034, segundosLectura: 167, profundidad: 64, segundosSesion: 201, paginasPorSesion: 3.91, rebote: 0.4123 },
    resumenAnterior: dias < 365
      ? { visitas: 41826, visitantes: 9130, sesiones: 11500, segundosLectura: 172, profundidad: 62, segundosSesion: 190, paginasPorSesion: 3.8, rebote: 0.43 }
      : null,
    serie,
    serieAnterior: dias < 365 ? anteriores.map((fecha, i) => ({ fecha, visitas: 1150 + ((i * 53) % 240) })) : null,
    pico: { fecha: '2026-12-06', visitas: 3060, titulo: 'Accidente en la A-7 a la altura de Cuevas', ruta: '/accidente-a7-cuevas/' },
    paginas,
    secciones: reparto([['Sucesos', 9200], ['Mancomunidad', 7400], ['Cultura', 6100], ['Deportes', 4300], ['Turismo', 3100], ['Agricultura', 2200]]),
    procedencias: reparto([['Buscador', 5050], ['Redes', 2770], ['Directo', 2530], ['Enlace', 1080], ['Campaña', 600]]),
    referentes: reparto([['google.com', 4900], ['facebook.com', 2200], ['m.facebook.com', 400], ['t.co', 120], ['almeria360.com', 80]]),
    campanas: [
      { fuente: 'boletin', medio: 'email', campana: 'navidad', sesiones: 420 },
      { fuente: 'whatsapp', medio: 'social', campana: null, sesiones: 180 },
    ],
    horas,
    paises: reparto([['ES', 10200], ['FR', 410], ['GB', 380], ['DE', 150]], 894),
    regiones: reparto([['Andalusia', 8800], ['Region of Murcia', 900], ['Madrid', 500]], 1834),
    ciudades: reparto([['Huércal-Overa', 2100], ['Vera', 1650], ['Cuevas del Almanzora', 1400], ['Almería', 1300], ['Garrucha', 900]], 4684),
    dispositivos: reparto([['Móvil', 8544], ['Escritorio', 2888], ['Tablet', 602]]),
    navegadores: reparto([['Chrome', 6100], ['Safari', 3900], ['Samsung Internet', 1100], ['Firefox', 600], ['Edge', 334]]),
    sistemas: reparto([['Android', 6200], ['iOS', 3800], ['Windows', 1500], ['macOS', 400], ['Linux', 134]]),
    idiomas: reparto([['es-ES', 10900], ['es', 600], ['en-GB', 300], ['fr-FR', 234]]),
    anunciantes: [
      { anunciante: 'Ferretería López', impresiones: 41000, clics: 230, ctr: 0.0056 },
      { anunciante: 'Autoescuela Vera', impresiones: 22000, clics: 61, ctr: 0.0028 },
    ],
    huecos: [
      { hueco: 'izq-1', anunciante: 'Ferretería López', impresiones: 41000, clics: 230, ctr: 0.0056 },
      { hueco: 'centro-1', anunciante: 'Autoescuela Vera', impresiones: 22000, clics: 61, ctr: 0.0028 },
    ],
  };
  return { ...base, ...cambios };
}

/** Un periodo sin ninguna visita: la web recién estrenada. */
export function informeVacio(dias = 30) {
  const vacio = { total: 0, sinDato: 0, filas: [] };
  const serie = fechas('2026-12-14', dias).map((fecha) => ({ fecha, visitas: 0, visitantes: 0, sesiones: 0 }));
  return informeEjemplo({
    dias,
    anterior: { desde: '2026-10-16', hasta: '2026-11-14', comparable: false },
    hoy: { fecha: '2026-12-15', visitas: 0, visitantes: 0, sesiones: 0 },
    resumen: { visitas: 0, visitantes: 0, sesiones: 0, segundosLectura: 0, profundidad: null, segundosSesion: 0, paginasPorSesion: 0, rebote: 0 },
    resumenAnterior: null,
    serie,
    serieAnterior: null,
    pico: null,
    paginas: [],
    secciones: vacio, procedencias: vacio, referentes: vacio, campanas: [], horas: Array(24).fill(0),
    paises: vacio, regiones: vacio, ciudades: vacio, dispositivos: vacio, navegadores: vacio, sistemas: vacio, idiomas: vacio,
    anunciantes: [], huecos: [],
  });
}
