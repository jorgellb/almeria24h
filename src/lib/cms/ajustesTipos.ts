/**
 * Tipos y límites de los ajustes del sitio.
 *
 * Va aparte del acceso a datos a propósito: el panel es una isla de React que
 * corre en el navegador, y si importara el módulo con las consultas arrastraría
 * `pg` al paquete del cliente. `pg` es un cliente de Node, no compila para el
 * navegador, y el resultado era que el panel entero no llegaba a montarse:
 * la isla aparecía vacía sin ningún error visible en pantalla.
 *
 * Regla: lo que toque la base de datos nunca debe ser alcanzable desde un
 * componente de cliente, ni siquiera para leer una constante.
 */

import {
  COLOR_CONTRASTE_POR_DEFECTO,
  ESTILO_POR_DEFECTO,
  esColorValido,
  esEstiloPortada,
} from '../portadaEstilos';

export interface AjustesSitio {
  /** Alto del logo en la cabecera, en píxeles (escritorio). */
  logoAltoEscritorio: number;
  /** Alto del logo en móvil. */
  logoAltoMovil: number;
  /** Alto del logo en el pie. */
  logoAltoPie: number;
  /** Código INE del municipio para la predicción de AEMET. */
  aemetMunicipio: string;
  /**
   * Slug de la noticia elegida como apertura de portada.
   * Vacío significa automática: manda la más reciente.
   */
  portadaSlug: string;
  /**
   * Maqueta del bloque de apertura de la portada.
   *
   * Es cosmética pura: cambia cómo se pinta la apertura, nunca qué noticia
   * abre —eso lo decide `portadaSlug`—. El catálogo vive en
   * lib/portadaEstilos.ts.
   */
  portadaEstilo: string;
  /**
   * Color del panel del estilo «Contraste», en forma `#rrggbb`.
   *
   * Sólo lo usa ese estilo. Se guarda igual aunque esté puesto otro, para que
   * el director pueda dejarlo preparado y volver a Contraste sin perder la
   * elección.
   */
  portadaContrasteColor: string;

  /* Los datos de la casa, que salen en el pie de todas las páginas. Estaban
     escritos en el código, así que cambiar el nombre del director o la
     frecuencia obligaba a un despliegue. */

  /** Quien dirige el diario. Sale bajo el logo del pie. */
  director: string;
  /** Las dos o tres líneas que explican qué es este periódico. */
  descripcionDiario: string;
  /** La frecuencia de la emisora, tal cual se escribe. */
  radioFrecuencia: string;

  /* Contacto. Estaba vacío en el código, así que la página de contacto no
     ofrecía ninguna forma de contactar: sólo un «estamos preparando la vía». */

  /** Correo de la redacción. Vacío = la página lo dice en vez de inventarlo. */
  contactoEmail: string;
  /** Teléfono de la redacción. Vacío = no se enseña. */
  contactoTelefono: string;

  /* Datos registrales, los que exige la LSSI y que citan las tres páginas
     legales. Cambian poco, pero cuando cambian hay que poder cambiarlos. */

  /** Razón social del titular del sitio. */
  titularRazonSocial: string;
  /** NIF o CIF del titular. */
  titularNif: string;
  /** Domicilio social, en una línea. */
  titularDomicilio: string;
  /** Fecha de la última revisión de las páginas legales, «AAAA-MM-DD». */
  legalRevision: string;
}

export type AjusteNumerico = 'logoAltoEscritorio' | 'logoAltoMovil' | 'logoAltoPie';
export type AjusteTexto =
  | 'aemetMunicipio'
  | 'portadaSlug'
  | 'portadaEstilo'
  | 'portadaContrasteColor'
  | 'director'
  | 'descripcionDiario'
  | 'radioFrecuencia'
  | 'contactoEmail'
  | 'contactoTelefono'
  | 'titularRazonSocial'
  | 'titularNif'
  | 'titularDomicilio'
  | 'legalRevision';

export interface DefinicionAjuste {
  clave: string;
  porDefecto: number;
  minimo: number;
  maximo: number;
}

export interface DefinicionTexto {
  clave: string;
  porDefecto: string;
  /** Devuelve el valor saneado, o null si no vale. */
  validar: (valor: string) => string | null;
}

export const LIMITES_AJUSTES: Record<AjusteNumerico, DefinicionAjuste> = {
  logoAltoEscritorio: { clave: 'logo_alto_escritorio', porDefecto: 62, minimo: 28, maximo: 140 },
  logoAltoMovil: { clave: 'logo_alto_movil', porDefecto: 46, minimo: 24, maximo: 90 },
  logoAltoPie: { clave: 'logo_alto_pie', porDefecto: 52, minimo: 24, maximo: 120 },
};

export const TEXTOS_AJUSTES: Record<AjusteTexto, DefinicionTexto> = {
  aemetMunicipio: {
    clave: 'aemet_municipio',
    porDefecto: '04013', // Almería capital
    /*
      El código INE de municipio son exactamente cinco dígitos y los de Almería
      empiezan por 04. Se filtra aquí para que un dedazo no acabe en una llamada
      fallida a AEMET que dejaría la cabecera sin tiempo durante media hora.
    */
    validar: (valor) => (/^\d{5}$/.test(valor.trim()) ? valor.trim() : null),
  },
  portadaSlug: {
    clave: 'portada_slug',
    porDefecto: '',
    /*
      Vacío es un valor legítimo: significa «apertura automática». Si lleva
      algo, se exige forma de slug para que un pegado accidental —una URL
      entera, por ejemplo— no deje la portada buscando una noticia que no
      existe y cayendo en silencio al modo automático.
    */
    validar: (valor) => {
      const limpio = valor.trim();
      if (limpio === '') return '';
      return /^[a-z0-9-]{3,160}$/.test(limpio) ? limpio : null;
    },
  },

  portadaEstilo: {
    clave: 'portada_estilo',
    porDefecto: ESTILO_POR_DEFECTO,
    /*
      Se comprueba contra el catálogo y no contra una expresión regular: así,
      si un estilo se retira, lo que quedó guardado en la base deja de validar
      y `leerAjustes` cae solo al clásico. Con una regla de forma —«letras
      minúsculas»— un identificador retirado seguiría pasando y la portada se
      quedaría sin apertura que pintar.
    */
    validar: (valor) => {
      const limpio = valor.trim().toLowerCase();
      return esEstiloPortada(limpio) ? limpio : null;
    },
  },

  portadaContrasteColor: {
    clave: 'portada_contraste_color',
    porDefecto: COLOR_CONTRASTE_POR_DEFECTO,
    /*
      Se exige `#rrggbb` y se guarda en minúsculas. La forma corta `#abc` y los
      nombres de CSS —«darkblue»— se rechazan a propósito: el valor viaja tal
      cual a un `style` en línea, y aceptar varias formas obligaría a
      normalizarlas en los tres sitios que lo leen. Con una sola forma, el
      selector de color del panel y la portada no pueden discrepar.
    */
    validar: (valor) => {
      const limpio = valor.trim().toLowerCase();
      return esColorValido(limpio) ? limpio : null;
    },
  },

  /*
    Los tres de abajo son texto libre de la casa. La validación es sólo de
    longitud y de que no vengan vacíos donde no toca: no hay forma de acertar
    con una expresión regular el nombre de una persona, y una demasiado
    estricta acabaría rechazando un apellido con guion o una tilde.
  */
  director: {
    clave: 'director',
    porDefecto: 'Miguel Ángel Sánchez',
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      return limpio.length >= 2 && limpio.length <= 80 ? limpio : null;
    },
  },
  descripcionDiario: {
    clave: 'descripcion_diario',
    porDefecto:
      'Periódico digital y radio online del Levante almeriense. Reunimos en un solo sitio la actualidad de la comarca: el Valle del Almanzora y la costa.',
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      return limpio.length >= 10 && limpio.length <= 400 ? limpio : null;
    },
  },
  radioFrecuencia: {
    clave: 'radio_frecuencia',
    porDefecto: '105.6 FM',
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      return limpio.length >= 2 && limpio.length <= 30 ? limpio : null;
    },
  },

  contactoEmail: {
    clave: 'contacto_email',
    porDefecto: '',
    /*
      Vacío vale: significa «todavía no hay». La página lo dice en vez de
      enseñar un enlace a ninguna parte. Si lleva algo, se exige forma de
      correo para que un dedazo no deje un `mailto:` roto en la única vía de
      contacto del periódico.
    */
    validar: (valor) => {
      const limpio = valor.trim();
      if (limpio === '') return '';
      return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(limpio) && limpio.length <= 120
        ? limpio
        : null;
    },
  },
  contactoTelefono: {
    clave: 'contacto_telefono',
    porDefecto: '',
    /* Se admiten espacios, guiones y el prefijo internacional; no se fuerza un
       formato porque el de aquí y el de fuera no se escriben igual. */
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      if (limpio === '') return '';
      return /^[+0-9 ()-]{6,24}$/.test(limpio) ? limpio : null;
    },
  },

  titularRazonSocial: {
    clave: 'titular_razon_social',
    porDefecto: 'Comunicación Vera Levante S.L.',
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      return limpio.length >= 3 && limpio.length <= 120 ? limpio : null;
    },
  },
  titularNif: {
    clave: 'titular_nif',
    porDefecto: 'B04242731',
    /* Letra o número, ocho caracteres y cierre: no se valida el dígito de
       control porque hay formatos que no lo llevan y rechazarlos sería peor. */
    validar: (valor) => {
      const limpio = valor.trim().toUpperCase().replace(/[\s-]/g, '');
      return /^[A-Z0-9]{8,10}$/.test(limpio) ? limpio : null;
    },
  },
  titularDomicilio: {
    clave: 'titular_domicilio',
    porDefecto: 'Plaza Mayor, Edif. Servicios Sociales, 2ª planta, 04620 Vera (Almería)',
    validar: (valor) => {
      const limpio = valor.trim().replace(/\s+/g, ' ');
      return limpio.length >= 6 && limpio.length <= 200 ? limpio : null;
    },
  },
  legalRevision: {
    clave: 'legal_revision',
    porDefecto: '2026-08-15',
    /*
      Se exige la fecha completa y que exista de verdad: un documento legal con
      fecha inventada es peor que uno sin fecha, y «2026-02-31» pasaría un
      simple examen de forma.
    */
    validar: (valor) => {
      const limpio = valor.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return null;
      const d = new Date(limpio + 'T00:00:00Z');
      return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== limpio
        ? null
        : limpio;
    },
  },
};

/**
 * Municipios de la zona de cobertura con su código INE, el que pide AEMET.
 *
 * Existe esta lista porque el código INE y el código postal son los dos de
 * cinco dígitos y se confunden con facilidad: escribir 04620 —el postal de
 * Vera— pasaba la validación y dejaba la cabecera sin tiempo, sin que nada
 * dijera por qué. Eligiéndolo de una lista, el error no puede darse.
 */
export const MUNICIPIOS_AEMET: Array<{ codigo: string; nombre: string }> = [
  { codigo: '04013', nombre: 'Almería capital' },
  { codigo: '04100', nombre: 'Vera' },
  { codigo: '04053', nombre: 'Huércal-Overa' },
  { codigo: '04064', nombre: 'Mojácar' },
  { codigo: '04049', nombre: 'Garrucha' },
  { codigo: '04035', nombre: 'Cuevas del Almanzora' },
  { codigo: '04075', nombre: 'Pulpí' },
  { codigo: '04032', nombre: 'Carboneras' },
];

export const AJUSTES_POR_DEFECTO: AjustesSitio = {
  ...(Object.fromEntries(
    Object.entries(LIMITES_AJUSTES).map(([nombre, def]) => [nombre, def.porDefecto])
  ) as Record<AjusteNumerico, number>),
  ...(Object.fromEntries(
    Object.entries(TEXTOS_AJUSTES).map(([nombre, def]) => [nombre, def.porDefecto])
  ) as Record<AjusteTexto, string>),
};

/** Acota un valor dentro de los límites de su ajuste. */
export function acotarAjuste(valor: number, def: DefinicionAjuste): number {
  if (!Number.isFinite(valor)) return def.porDefecto;
  return Math.min(def.maximo, Math.max(def.minimo, Math.round(valor)));
}
