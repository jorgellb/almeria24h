/**
 * Datos e identidad para las páginas legales.
 *
 * Viven aquí y no repetidos en cada página porque el NIF, el domicilio o la
 * fecha de última revisión aparecen en las tres: teniéndolos sueltos, cambiar
 * de domicilio obligaría a acordarse de tocar tres ficheros y el que se
 * olvidara quedaría dando datos falsos, que es justo lo que estas páginas
 * existen para evitar.
 */

/**
 * EL NOMBRE DEL PERIÓDICO ES «ACTUALIDAD ALMANZORA». Aquí, y sólo aquí.
 *
 * Conviene decirlo porque se torció una vez: el dominio es
 * `almerianoticias24h.es` y de ahí se coló «Almería 24h» como si fuera el
 * nombre del medio, en títulos, en el pie, en el RSS, en la ficha que lee
 * Google y hasta en las instrucciones del asistente. Treinta y tres sitios.
 *
 * El dominio no es el nombre. El nombre es el que va en la cabecera impresa y
 * en el logotipo, y es éste. «Almería 24h» sólo sobrevive como `alternateName`
 * en la ficha de Google, que es su sitio: es un nombre por el que alguien puede
 * buscar el medio, no el nombre del medio.
 */
export const TITULAR = {
  razonSocial: 'Comunicación Vera Levante S.L.',
  nombreComercial: 'Actualidad Almanzora',
  nif: 'B04242731',
  domicilio: 'Plaza Mayor, Edif. Servicios Sociales, 2ª planta',
  localidad: 'Vera',
  codigoPostal: '04620',
  provincia: 'Almería',
  pais: 'España',
} as const;

/** Dominio de ESTE portal, que no es el de las cabeceras que lo alimentan. */
export const DOMINIO = 'actualidadalmanzora.es';

/**
 * Quien dirige el medio. Va aquí y no escrito en el pie porque es un dato de
 * identificación del periódico: si mañana se añade a la ficha del aviso legal
 * —donde por costumbre figura la dirección de una cabecera— tiene que salir el
 * mismo nombre en los dos sitios sin depender de acordarse.
 */
export const DIRECTOR = 'Miguel Ángel Sánchez';

/**
 * Fecha de la última revisión.
 *
 * Se muestra en las tres páginas: un documento legal sin fecha no permite
 * saber a qué versión se sometió alguien al usar la web, y es lo primero que
 * mira una inspección.
 */
export const ULTIMA_REVISION = '2026-12-23';

export interface PaginaLegal {
  ruta: string;
  titulo: string;
  breve: string;
}

export const PAGINAS_LEGALES: PaginaLegal[] = [
  {
    ruta: '/legal/aviso-legal/',
    titulo: 'Aviso legal',
    breve: 'Quién está detrás de la web y en qué condiciones se usa.',
  },
  {
    ruta: '/legal/politica-privacidad/',
    titulo: 'Política de privacidad',
    breve: 'Qué datos se tratan, para qué, y cómo ejercer tus derechos.',
  },
  {
    ruta: '/legal/politica-de-cookies/',
    titulo: 'Política de cookies',
    breve: 'Qué se guarda en tu dispositivo y por qué no hay banner.',
  },
];

/** Domicilio en una línea, para las fichas de identificación. */
export const DOMICILIO_COMPLETO = `${TITULAR.domicilio}, ${TITULAR.codigoPostal} ${TITULAR.localidad} (${TITULAR.provincia}), ${TITULAR.pais}`;

export function fechaLarga(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
