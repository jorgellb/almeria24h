import { getNews } from '../news';
import { listarEntradas } from '../cms/entradas';
import { rutaDeEntrada } from '../cms/aArticulo';
import type { Entrada } from '../cms/types';
import { wordpress } from '../wordpress/cliente';
import { categoriasWP, entradasWP } from '../wordpress/noticias';
import { toPlainText } from '../cms/sanitize';
import { diaDe } from '../format';

/**
 * Busca en todo lo publicado, en dos pasos: WordPress trae las candidatas de las
 * casi 2.000 noticias del archivo, con su texto, y aquí se puntúan para quedarse
 * con las que de verdad contestan.
 *
 * Hasta el 26-dic puntuaba las 120 noticias de la portada, que además vienen sin
 * cuerpo: «pregunta a todo el archivo» no encontraba nada de hace dos meses ni lo
 * que solo se decía dentro de una noticia. Sin WordPress (el gestor antiguo) sigue
 * puntuando lo que hay en memoria.
 */

export interface Pieza {
  titulo: string;
  href: string;
  fecha: string;
  seccion: string;
  texto: string;
  origen: string;
}

/**
 * Palabras que no distinguen una noticia de otra.
 *
 * Sin quitarlas, «¿qué pasa con el agua de Garrucha?» puntúa alto en cualquier
 * pieza que contenga «con» o «de», que son todas.
 */
const VACIAS = new Set(
  ('a al algo algun alguna algunas alguno algunos ante antes aqui asi aun cada como con contra cual ' +
   'cuales cuando cuanto de del desde donde dos e el ella ellas ello ellos en entre era eran es esa ' +
   'esas ese eso esos esta estan estas este esto estos fue fueron ha habia han hasta hay la las le ' +
   'les lo los mas me mi mis mucho muchos muy ni no nos nuestra nuestro o os otra otras otro otros ' +
   'para pero poco por porque que qué quien quienes se sea segun ser si sin sobre solo son su sus ' +
   'tan tanto te tiene tienen todo todos tu tus un una unas uno unos y ya').split(' ')
);

/** Sin tildes, en minúsculas y sin puntuación: «Mojácar» y «mojacar» son lo mismo. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function palabras(texto: string): string[] {
  return normalizar(texto)
    .split(' ')
    .filter((p) => p.length > 2 && !VACIAS.has(p));
}

/** Cuántas candidatas se piden de cada búsqueda al gestor. Van con su texto: con más, tarda. */
const CANDIDATAS = 20;
/** Si con todas las palabras no sale bastante, se prueba con las más largas por separado. */
const PALABRAS_SUELTAS = 3;

/**
 * Las candidatas del gestor. WordPress exige TODAS las palabras, así que se le mandan solo
 * las que dicen algo («agua garrucha», no «¿qué pasa con el agua de Garrucha?»). Si no
 * bastan, también cada una suelta: las que comparten más palabras ganan al puntuar.
 */
async function candidatasDelGestor(terminos: string[], cuantas: number): Promise<Pieza[]> {
  const pedir = (buscar: string) => entradasWP({ buscar, limite: CANDIDATAS, porRelevancia: true });
  const [categorias, juntas] = await Promise.all([categoriasWP(), pedir(terminos.join(' ').slice(0, 160))]);
  let encontradas: Entrada[] = juntas;
  if (juntas.length < cuantas && terminos.length > 1) {
    const sueltas = [...new Set(terminos)].sort((a, b) => b.length - a.length).slice(0, PALABRAS_SUELTAS);
    encontradas = [...juntas, ...(await Promise.all(sueltas.map(pedir))).flat()];
  }
  const nombres = new Map(categorias.map((c) => [c.id, c.nombre]));
  return [...new Map(encontradas.map((e) => [e.slug, e])).values()].map((e) => ({
    titulo: e.titulo,
    href: rutaDeEntrada(e.slug),
    fecha: e.publicadaEn ?? '',
    seccion: nombres.get(e.categorias[0]) ?? 'Noticias',
    texto: [e.entradilla ?? '', toPlainText(e.cuerpoHtml)].filter(Boolean).join(' '),
    origen: 'Actualidad Almanzora',
  }));
}

/** Todo lo publicado en el gestor antiguo, con la misma forma. Se pide en paralelo. */
async function reunirArchivo(): Promise<Pieza[]> {
  const [noticias, entradas] = await Promise.all([
    getNews()
      .then(({ articles }) => articles)
      .catch(() => []),
    listarEntradas({ soloPublicadas: true, limite: 200 }).catch(() => []),
  ]);

  const piezas: Pieza[] = noticias.map((n) => ({
    titulo: n.title,
    href: n.href ?? `/noticia/${n.slug}`,
    fecha: n.publishedAt,
    seccion: n.categoryLabel,
    texto: [n.subtitle, ...n.content].filter(Boolean).join(' '),
    origen: n.sourceName,
  }));

  for (const e of entradas) {
    piezas.push({
      titulo: e.titulo,
      href: rutaDeEntrada(e.slug),
      fecha: e.publicadaEn ?? '',
      seccion: 'Actualidad Almanzora',
      texto: [e.entradilla ?? '', toPlainText(e.cuerpoHtml)].filter(Boolean).join(' '),
      origen: 'Actualidad Almanzora',
    });
  }

  return piezas;
}

/**
 * Puntúa una pieza contra la consulta.
 *
 * El titular pesa mucho más que el cuerpo: en una noticia sobre el incendio de
 * Los Gallardos la palabra «incendio» sale una vez en el titular y quince en el
 * cuerpo de otra que sólo lo menciona de pasada. Contando ocurrencias a secas
 * ganaría la segunda.
 */
function puntuar(pieza: Pieza, terminos: string[], ahora: number): number {
  const titulo = normalizar(pieza.titulo);
  const seccion = normalizar(pieza.seccion);
  const cuerpo = normalizar(pieza.texto);

  let puntos = 0;
  let acertados = 0;

  for (const termino of terminos) {
    let deEste = 0;

    if (new RegExp(`\\b${termino}\\b`).test(titulo)) deEste += 12;
    else if (titulo.includes(termino)) deEste += 7;

    if (seccion.includes(termino)) deEste += 5;

    // El cuerpo suma, pero con techo: repetir una palabra no hace más relevante.
    const enCuerpo = cuerpo.split(termino).length - 1;
    if (enCuerpo > 0) deEste += Math.min(4, enCuerpo);

    if (deEste > 0) acertados += 1;
    puntos += deEste;
  }

  // Ninguna palabra de la pregunta aparece: no es un resultado, es ruido.
  if (acertados === 0) return 0;

  /*
    Se exige más cuando la pregunta trae varias palabras. «agua Garrucha» debe
    traer lo que habla de las dos cosas, no todo lo que menciona el agua.
  */
  puntos *= acertados / terminos.length;

  // Empuje por reciente: en un diario, lo de ayer casi siempre gana a lo de hace un año.
  const dias = pieza.fecha ? (ahora - Date.parse(pieza.fecha)) / 86_400_000 : 999;
  if (Number.isFinite(dias)) {
    if (dias <= 2) puntos += 8;
    else if (dias <= 7) puntos += 5;
    else if (dias <= 30) puntos += 2;
  }

  return puntos;
}

export interface Resultado extends Pieza {
  puntos: number;
}

export async function buscarEnArchivo(consulta: string, cuantas = 5): Promise<Resultado[]> {
  const terminos = palabras(consulta);
  if (terminos.length === 0) return [];

  const archivo = wordpress ? await candidatasDelGestor(terminos, cuantas) : await reunirArchivo();
  const ahora = Date.now();

  return archivo
    .map((pieza) => ({ ...pieza, puntos: puntuar(pieza, terminos, ahora) }))
    .filter((r) => r.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, cuantas);
}

/**
 * Recorta el texto de una pieza para mandárselo al modelo.
 *
 * Cinco noticias enteras serían miles de palabras por pregunta, y el coste va
 * por palabra. Con el titular y el arranque basta para responder a casi todo, y
 * lo que no, el lector lo tiene a un clic en el enlace.
 */
export function paraElModelo(resultados: Resultado[]): string {
  return resultados
    .map((r, i) => {
      const fecha = r.fecha ? diaDe(r.fecha) : 'sin fecha';
      return `[${i + 1}] ${r.titulo}\nSección: ${r.seccion} · Fecha: ${fecha}\n${r.texto.slice(0, 900)}`;
    })
    .join('\n\n---\n\n');
}
