// La lógica de la pantalla «Estadísticas», sin pantalla: formatos en español,
// variaciones frente al periodo anterior, trazados de los gráficos y los textos
// que se leen. Se prueba con node --test (scripts/probar-estadisticas-panel.mjs).

/** Los datos de visitas se guardan 400 días (inc/estadisticas.php, DIAS_VISITAS). */
const DIAS_GUARDADOS = 400;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DURO = ' ';

/** Cómo se llaman en la pantalla los dispositivos que guarda la analítica. */
export const NOMBRE_DISPOSITIVO = { 'Móvil': 'Móvil', Escritorio: 'Ordenador', Tablet: 'Tableta' };

const formatos = new Map();

/** Un número en español, con punto de miles también en los de cuatro cifras (4.820). */
export function numero(n, decimales = 0) {
  if (!formatos.has(decimales)) {
    formatos.set(decimales, new Intl.NumberFormat('es-ES', {
      useGrouping: 'always', minimumFractionDigits: decimales, maximumFractionDigits: decimales,
    }));
  }
  return formatos.get(decimales).format(Number.isFinite(n) ? n : 0);
}

/** Una fracción (0,64) como porcentaje («64 %»). */
export function porcentaje(fraccion, decimales = 0) {
  return numero(fraccion * 100, decimales) + DURO + '%';
}

/** Segundos como 2:47 o 1:02:05. */
export function duracion(segundos) {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return horas ? `${horas}:${String(minutos).padStart(2, '0')}:${s}` : `${minutos}:${s}`;
}

function partes(ymd) {
  const [a, m, d] = ymd.split('-').map(Number);
  return { a, m, d, semana: new Date(Date.UTC(a, m - 1, d, 12)).getUTCDay() };
}

/** «7 dic». */
export function fechaCorta(ymd) {
  const { m, d } = partes(ymd);
  return `${d} ${MESES[m - 1]}`;
}

/** «domingo 6 dic». */
export function fechaLarga(ymd) {
  return `${SEMANA[partes(ymd).semana]} ${fechaCorta(ymd)}`;
}

/** «15 nov – 14 dic», con el año solo si cambia. */
export function rango(desde, hasta) {
  const a = partes(desde).a;
  const b = partes(hasta).a;
  return a === b ? `${fechaCorta(desde)} – ${fechaCorta(hasta)}` : `${fechaCorta(desde)} ${a} – ${fechaCorta(hasta)} ${b}`;
}

/**
 * La variación frente al periodo anterior. En porcentaje, o en puntos para
 * lo que ya es un porcentaje (con `escala: 100` si va de 0 a 1). Si falta el
 * dato de ahora o el de antes no se compara. El tono dice
 * si es buena noticia: donde bajar es bueno (sesiones de una sola página), al
 * revés.
 */
export function variacion(actual, anterior, { bajarEsBueno = false, puntos = false, escala = 1 } = {}) {
  if ((actual ?? null) === null || (anterior ?? null) === null) return { texto: '', tono: 'neutro' };
  let cambio;
  let texto;
  if (puntos) {
    cambio = Math.round((actual - anterior) * escala);
    texto = numero(Math.abs(cambio)) + DURO + 'pts';
  } else {
    if (anterior === 0) return actual === 0 ? { texto: '=', tono: 'igual' } : { texto: 'antes 0', tono: 'neutro' };
    cambio = Math.round(((actual - anterior) / anterior) * 1000) / 10;
    texto = numero(Math.abs(cambio), 1) + DURO + '%';
  }
  if (cambio === 0) return { texto: '=', tono: 'igual' };
  const sube = cambio > 0;
  return { texto: (sube ? '▲' : '▼') + DURO + texto, tono: sube !== bajarEsBueno ? 'bien' : 'mal' };
}

const corto = (v) => String(Math.round(v * 10) / 10 + 0);

function puntosDe(valores, { ancho, alto, maximo }) {
  const n = valores.length;
  return valores.map((v, i) => [n === 1 ? ancho / 2 : (i * ancho) / (n - 1), alto - (Math.max(0, v) / maximo) * alto]);
}

/** La línea de un gráfico, con el cero abajo. */
export function trazado(valores, opciones) {
  return puntosDe(valores, opciones).map(([x, y], i) => `${i ? 'L' : 'M'}${corto(x)},${corto(y)}`).join(' ');
}

/** La misma línea cerrada hasta el suelo, para el relleno. */
export function area(valores, opciones) {
  const p = puntosDe(valores, opciones);
  if (!p.length) return '';
  const suelo = corto(opciones.alto);
  return `${trazado(valores, opciones)} L${corto(p[p.length - 1][0])},${suelo} L${corto(p[0][0])},${suelo} Z`;
}

/** El techo común de varias series: el mayor valor, y nunca 0 (para no dividir entre cero). */
export function maximoComun(...series) {
  return Math.max(1, ...series.flat().filter(Number.isFinite));
}

/** Las horas con más lectores, de más a menos; a igualdad, la más temprana. */
export function horasPunta(horas, n = 3) {
  return horas
    .map((valor, hora) => ({ valor, hora }))
    .filter((h) => h.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.hora - b.hora)
    .slice(0, n)
    .map((h) => h.hora);
}

const aLas = (hora) => (hora === 1 ? 'a la 1' : `a las ${hora}`) + DURO + 'h';

/** «Más lectores a las 21 h y a las 8 h.», o null sin datos. */
export function fraseHoras(horas) {
  const punta = horasPunta(horas, 2);
  if (!punta.length) return null;
  return `Más lectores ${punta.map(aLas).join(' y ')}.`;
}

/** Mueve el día marcado del gráfico con el teclado, sin salirse. */
export function moverIndice(i, tecla, n) {
  // Un día marcado en un periodo más largo vuelve dentro de este al primer toque.
  const j = Math.min(i, n - 1);
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return n - 1;
  if (tecla === 'ArrowLeft') return Math.max(0, j - 1);
  if (tecla === 'ArrowRight') return Math.min(n - 1, Math.max(0, j + 1));
  return j;
}

/** El ancho de una barra en porcentaje del máximo, con un decimal. */
export function anchoBarra(valor, maximo) {
  if (!(maximo > 0)) return 0;
  return Math.min(100, Math.round((valor / maximo) * 1000) / 10);
}

/** «15 nov – 14 dic · frente a los 30 anteriores». */
export function lineaPeriodo(informe) {
  const fechas = rango(informe.desde, informe.hasta);
  if (informe.anterior?.comparable) return `${fechas} · frente a los ${informe.dias} anteriores`;
  if (informe.dias * 2 > DIAS_GUARDADOS) return `${fechas} · sin comparación: los datos se guardan ${DIAS_GUARDADOS} días`;
  return `${fechas} · sin comparación todavía`;
}

const cuenta = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;

/** «Hoy, hasta las 21:40: 1.234 páginas vistas · 456 visitantes · 300 sesiones». */
export function lineaHoy(informe) {
  const { visitas, visitantes, sesiones } = informe.hoy;
  return `Hoy, hasta las ${informe.generado}: ${cuenta(visitas, 'página vista', 'páginas vistas')} · `
    + `${cuenta(visitantes, 'visitante', 'visitantes')} · ${cuenta(sesiones, 'sesión', 'sesiones')}`;
}

/** Lo que dice el gráfico de días, para quien no lo ve. */
export function describirSerie(informe) {
  const base = `Del ${fechaCorta(informe.desde)} al ${fechaCorta(informe.hasta)}, ${numero(informe.resumen.visitas)} páginas vistas.`;
  if (!informe.pico) return base;
  return `${base} El día más alto, ${fechaLarga(informe.pico.fecha)}, con ${numero(informe.pico.visitas)}.`;
}

let paises;
let idiomas;

/** «ES» → «España». Lo que no es un código de país se deja como llega. */
export function nombrePais(codigo) {
  paises ??= new Intl.DisplayNames(['es'], { type: 'region', fallback: 'code' });
  try {
    return paises.of(codigo);
  } catch {
    return codigo;
  }
}

/** «es-ES» → «español de España». */
export function nombreIdioma(codigo) {
  idiomas ??= new Intl.DisplayNames(['es'], { type: 'language', fallback: 'code' });
  try {
    return idiomas.of(codigo);
  } catch {
    return codigo;
  }
}

const GRUPOS_HUECO = { izq: 'Izquierda', der: 'Derecha', centro: 'Centro' };

/** La publicidad a medida, fuera de la pantalla de Publicidad (escaparates() en inc/publicidad.php). */
const HUECOS_A_MEDIDA = { escaparate: 'Escaparate de portada' };

/** «izq-1» → «Izquierda 1», como en la pantalla de Publicidad. */
export function nombreHueco(hueco) {
  if (Object.hasOwn(HUECOS_A_MEDIDA, hueco)) return HUECOS_A_MEDIDA[hueco];
  const [grupo, numero] = String(hueco).split('-');
  return GRUPOS_HUECO[grupo] && numero ? `${GRUPOS_HUECO[grupo]} ${numero}` : hueco;
}
