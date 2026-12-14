import { wordpress } from '../wordpress/cliente';
import { categoriasWP, entradasWP } from '../wordpress/noticias';
import { rutaDeEntrada } from './aArticulo';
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
 * buscar «Mojácar» ha de encontrar un titular donde alguien no puso la tilde.
 * Se resuelve plegando los acentos en LOS DOS LADOS —la consulta en Node y el
 * texto en SQL— con la misma tabla de letras.
 *
 * El plegado va con `translate()` y no con la extensión `unaccent`, que en
 * esta base no está instalada: montarla obligaría a una migración y a que
 * cualquier copia futura de la base se acordara de instalarla. `translate()`
 * es SQL de toda la vida y no depende de nada.
 *
 * Cuánto cuesta y cómo se reparte, en `buscarEnElArchivo`.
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
  href?: string;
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
 * Busca en el archivo, en DOS PASOS.
 *
 * Exige TODAS las palabras, no cualquiera: quien escribe «incendio gallardos»
 * quiere las del incendio de Los Gallardos, no las setenta que mencionan un
 * incendio más las setenta de Los Gallardos.
 *
 * El primero mira sólo el titular y la entradilla; el segundo, sólo si al
 * primero no le dio para llenar la página, baja al cuerpo de los artículos.
 *
 * Es por lo que costaba: medido contra la base de producción, plegar los
 * acentos del titular y la entradilla de las 1.507 entradas cuesta 30 ms, y
 * hacerlo con el cuerpo entero cuesta 236. La primera versión los plegaba
 * juntos y encima repetía el plegado en el `order by`, así que la búsqueda
 * tardaba 1,1 segundos: demasiado para responder mientras alguien escribe.
 *
 * Y casi nunca hace falta el segundo paso. «mojacar» sale 162 veces en
 * titulares y entradillas: hay de sobra para las veinte que se enseñan, y las
 * 310 del cuerpo son en su mayoría menciones de pasada que no encabezarían la
 * lista de todos modos. El segundo paso queda para lo raro —el nombre de
 * alguien que sólo aparece dentro de una noticia—, que es justo cuando merece
 * la pena esperar un poco más.
 *
 * El plegado se calcula UNA VEZ por fila, en un `with ... as materialized`,
 * porque si no Postgres lo mete dentro de la consulta y lo repite en el
 * `where` y en cada rama del `order by`.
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
  if (wordpress) {
    const categorias = await categoriasWP();
    const entradas = await entradasWP({ buscar: consulta.trim().slice(0, 160), limite, sinCuerpo: true });
    return entradas.map(e => ({
      slug: e.slug, href: rutaDeEntrada(e.slug), titulo: e.titulo, entradilla: e.entradilla ?? null,
      imagen: e.imagenUrl ?? null, fecha: e.publicadaEn ?? null,
      seccion: categorias.find(c => c.id === e.categorias[0])?.nombre ?? null,
    }));
  }

  const plegado = (columna: string) =>
    `lower(translate(coalesce(${columna}, ''), '${CON_TILDE}', '${SIN_TILDE}'))`;

  const seccionDe = `(select c.nombre from entrada_categoria ec
       join categorias c on c.id = ec.categoria_id
      where ec.entrada_id = b.id and c.slug <> all($1)
      order by c.orden limit 1)`;

  const aResultado = (f: Fila): ResultadoBusqueda => ({
    slug: f.slug,
    titulo: f.titulo,
    entradilla: f.entradilla,
    imagen: f.imagen_url,
    fecha: f.publicada_en ? f.publicada_en.toISOString() : null,
    seccion: f.seccion,
  });

  /* Paso uno: titular y entradilla. Es el que contesta casi siempre. */
  const valores: unknown[] = [CAJONES];
  const condiciones = terminos.map((t) => {
    valores.push(`%${t}%`);
    return `(b.t || ' ' || b.d) like $${valores.length}`;
  });
  const primera = '$2';

  const { rows } = await getPool().query<Fila>(
    `with base as materialized (
       select e.id, e.slug, e.titulo, e.entradilla, e.imagen_url, e.publicada_en,
              ${plegado('e.titulo')} as t,
              ${plegado('e.entradilla')} as d
         from entradas e
        where e.estado = 'publicada' and e.publicada_en <= now()
          and e.borrada_en is null
     )
     select b.slug, b.titulo, b.entradilla, b.imagen_url, b.publicada_en,
            ${seccionDe} as seccion
       from base b
      where ${condiciones.join(' and ')}
      order by case when b.t like ${primera} then 2 else 1 end desc,
               b.publicada_en desc
      limit ${limite}`,
    valores
  );

  const encontrados = rows.map(aResultado);
  if (encontrados.length >= limite) return encontrados;

  /*
    Paso dos: el cuerpo. Sólo si el primero se quedó corto, y quitando lo ya
    encontrado para no repetirlo.
  */
  const yaEstan = encontrados.map((r) => r.slug);
  const valores2: unknown[] = [CAJONES, yaEstan];
  const condiciones2 = terminos.map((t) => {
    valores2.push(`%${t}%`);
    return `b.c like $${valores2.length}`;
  });

  const { rows: rows2 } = await getPool().query<Fila>(
    `with base as materialized (
       select e.id, e.slug, e.titulo, e.entradilla, e.imagen_url, e.publicada_en,
              ${plegado('e.cuerpo_html')} as c
         from entradas e
        where e.estado = 'publicada' and e.publicada_en <= now()
          and e.borrada_en is null
          and e.slug <> all($2)
     )
     select b.slug, b.titulo, b.entradilla, b.imagen_url, b.publicada_en,
            ${seccionDe} as seccion
       from base b
      where ${condiciones2.join(' and ')}
      order by b.publicada_en desc
      limit ${limite - encontrados.length}`,
    valores2
  );

  return [...encontrados, ...rows2.map(aResultado)];
}
