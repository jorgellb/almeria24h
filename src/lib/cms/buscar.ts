import { getPool } from '../db';

/**
 * El buscador del diario.
 *
 * Busca sobre TODO el archivo —1.507 entradas—, no sobre lo que hubiera
 * cargado la página. El buscador viejo filtraba en el navegador las noticias
 * que la portada tenía a mano, así que fuera de la portada no había nada que
 * filtrar y la lupa se limitaba a llevar allí.
 *
 * SIN TILDES A PROPÓSITO. Quien escribe «almeria», «mojacar» o «geoda de
 * pulpi» tiene que encontrar lo mismo que quien las escribe bien, y al revés:
 * buscar «Mojácar» ha de encontrar un titular onde alguien no puso la tilde.
 * Se resuelve plegando los acentos en LOS DOS LADOS —la consulta en Node y el
 * texto en SQL— con la misma tabla de letras.
 *
 * El plegado va con `translate()` y no con la extensión `unaccent`, que en
 * esta base no está instalada: montarla obligaría a una migración y a que
 * cualquier copia futura de la base se acordara de instalarla. `translate()`
 * es SQL de toda la vida y no depende de nada.
 *
 * Sale barato aunque recorra la tabla entera porque son mil quinientas filas:
 * a Postgres eso no le llega ni a trabajo.
 */

/* Las mismas letras a los dos lados. Si aquí se añade una, hay que añadirla
   también en `sinTildes` de abajo, o una consulta encontraría lo que la otra
   no. */
const CON_TILDE = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ';
const SIN_TILDE = 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC';

/** El plegado en JavaScript, para la consulta que escribe el lector. */
export function sinTildes(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export interface ResultadoBusqueda {
  slug: string;
  titulo: string;
  entradilla: string | null;
  imagen: string | null;
  fecha: string | null;
  seccion: string | null;
}

interface Fila {
  slug: string;
  titulo: string;
  entradilla: string | null;
  imagen_url: string | null;
  publicada_en: Date | null;
  seccion: string | null;
}

/** Cajones que no dicen de qué va una pieza, por si hay que etiquetarla. */
const CAJONES = ['noticias', 'actualidad', 'comarca', 'pueblos'];

/**
 * Busca en el archivo.
 *
 * Exige TODAS las palabras, no cualquiera: quien escribe «incendio gallardos»
 * quiere las del incendio de Los Gallardos, no las setenta que mencionan un
 * incendio más las setenta de Los Gallardos. Cada palabra puede caer en el
 * titular, en la entradilla o en el cuerpo.
 *
 * El orden lo decide dónde cayó: un titular que la lleva vale más que un
 * cuerpo que la menciona de pasada, y a igualdad, lo más reciente primero.
 */
export async function buscarEnElArchivo(
  consulta: string,
  limite = 20
): Promise<ResultadoBusqueda[]> {
  const terminos = sinTildes(consulta)
    .split(/\s+/)
    .filter((p) => p.length >= 2)
    .slice(0, 6); // Más de seis palabras no afinan: alargan la consulta.

  if (terminos.length === 0) return [];

  const plegado = (columna: string) =>
    `lower(translate(coalesce(${columna}, ''), '${CON_TILDE}', '${SIN_TILDE}'))`;

  /* Cada término es un parámetro y se exige en el todo: titular + entradilla +
     cuerpo. Van como parámetros, nunca pegados a la consulta. */
  const valores: unknown[] = [];
  const condiciones = terminos.map((t) => {
    valores.push(`%${t}%`);
    return `(${plegado('e.titulo')} || ' ' || ${plegado('e.entradilla')} || ' ' || ${plegado('e.cuerpo_html')}) like $${valores.length}`;
  });

  /* Para ordenar: sólo cuenta dónde cayó la PRIMERA palabra, que es la que
     manda en lo que el lector busca. */
  const primera = `$1`;

  valores.push(limite);
  const tope = `$${valores.length}`;

  const { rows } = await getPool().query<Fila>(
    `select e.slug, e.titulo, e.entradilla, e.imagen_url, e.publicada_en,
            (select c.nombre from entrada_categoria ec
               join categorias c on c.id = ec.categoria_id
              where ec.entrada_id = e.id and c.slug <> all($${valores.length + 1})
              order by c.orden limit 1) as seccion
       from entradas e
      where e.estado = 'publicada'
        and e.publicada_en <= now()
        and ${condiciones.join(' and ')}
      order by
        case
          when ${plegado('e.titulo')} like ${primera} then 3
          when ${plegado('e.entradilla')} like ${primera} then 2
          else 1
        end desc,
        e.publicada_en desc
      limit ${tope}`,
    [...valores, CAJONES]
  );

  return rows.map((f) => ({
    slug: f.slug,
    titulo: f.titulo,
    entradilla: f.entradilla,
    imagen: f.imagen_url,
    fecha: f.publicada_en ? f.publicada_en.toISOString() : null,
    seccion: f.seccion,
  }));
}
