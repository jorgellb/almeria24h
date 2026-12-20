/**
 * El color de fondo de las secciones con maqueta propia.
 *
 * Vive aquí y no dentro de cada componente porque el fondo ya no es del
 * componente: es de la PÁGINA. Antes lo pintaba el bloque central y los
 * raíles de publicidad se quedaban del color del papel, así que la sección
 * salía como una columna de color con dos franjas crudas a los lados y un
 * borde a media pantalla. Ahora lo pinta la página a todo lo ancho, de la
 * barra negra del menú para abajo, y el componente sólo pone su contenido.
 *
 * Las clases van escritas ENTERAS y literales, nunca compuestas —nada de
 * `bg-[${color}]`—, porque Tailwind las busca leyendo el código fuente: una
 * clase armada en tiempo de ejecución no llega a existir en la hoja de
 * estilos y el fondo saldría transparente.
 *
 * Las migas de pan también viajan aquí. Estaban en gris zinc, que se lee sobre
 * los tres fondos claros pero desaparece sobre el azul de la Mancomunidad, y
 * al sacar el color a toda la página las migas pasaron a estar encima de él.
 */

export interface PaletaSeccion {
  /** Fondo a todo lo ancho, de la barra del menú hasta el pie. */
  fondo: string;
  /** Enlace de las migas de pan sobre ese fondo. */
  miga: string;
  /** La sección actual, al final de las migas. */
  migaActiva: string;
  /** El «›» que las separa. */
  separador: string;
  /**
   * La tinta de la sección SOBRE FONDO CLARO NEUTRO.
   *
   * No sirve `migaActiva` para esto: la de la Mancomunidad es `sky-300`,
   * pensada para leerse encima de su azul oscuro, y sobre el papel claro del
   * archivo de Noticias desaparecería.
   */
  tinta: string;
}

export const PALETA_SECCION: Record<string, PaletaSeccion> = {
  opinion: {
    fondo: 'bg-[#f4ecdd] dark:bg-[#1b1813]',
    miga: 'text-amber-900/85 hover:text-amber-900 dark:text-amber-100/60 dark:hover:text-amber-400',
    migaActiva: 'text-amber-800 dark:text-amber-500',
    separador: 'text-amber-900/35 dark:text-amber-100/25',
    tinta: 'text-amber-800 dark:text-amber-500',
  },
  mancomunidad: {
    /* El único fondo oscuro de los cuatro: aquí las migas van en claro o no
       se ven. */
    // rotulos-claros: la etiqueta «Publicidad» en claro sobre el azul (global.css).
    fondo: 'bg-[#003c86] dark:bg-[#00224d] rotulos-claros',
    miga: 'text-sky-100/70 hover:text-white',
    migaActiva: 'text-sky-300',
    separador: 'text-sky-200/40',
    tinta: 'text-[#003c86] dark:text-sky-400',
  },
  agricultura: {
    fondo: 'bg-[#eaf0dc] dark:bg-[#151b0f]',
    miga: 'text-[#3d5a22]/90 hover:text-[#3d5a22] dark:text-lime-200/60 dark:hover:text-lime-400',
    migaActiva: 'text-[#3d5a22] dark:text-lime-400',
    separador: 'text-[#3d5a22]/35 dark:text-lime-200/25',
    tinta: 'text-[#3d5a22] dark:text-lime-400',
  },
  cultura: {
    /* Barro argárico: más rosado que el crema de Opinión, para que las dos
       secciones cálidas no se confundan de un vistazo. */
    fondo: 'bg-[#f4e6e0] dark:bg-[#1c1310]',
    miga: 'text-[#8a3d2a]/90 hover:text-[#8a3d2a] dark:text-orange-200/60 dark:hover:text-orange-300',
    migaActiva: 'text-[#8a3d2a] dark:text-orange-300',
    separador: 'text-[#8a3d2a]/35 dark:text-orange-200/25',
    tinta: 'text-[#8a3d2a] dark:text-orange-300',
  },
  actividades: {
    /* Azul claro, del mismo aire que la Agenda, con la que es hermana. Es
       pálido y no el azul institucional de la Mancomunidad, que es un fondo
       oscuro: puestos uno al lado del otro no se confunden. */
    fondo: 'bg-[#e6edf8] dark:bg-[#0c1220]',
    miga: 'text-[#02224d]/75 hover:text-[#02224d] dark:text-sky-200/60 dark:hover:text-sky-300',
    migaActiva: 'text-[#02224d] dark:text-sky-300',
    separador: 'text-[#02224d]/35 dark:text-sky-200/25',
    tinta: 'text-[#02224d] dark:text-sky-300',
  },
  entrevistas: {
    /* Ciruela apagada. Es el único matiz cálido que quedaba libre —el crema es
       de Opinión y el barro de Cultura—, y va contenido a propósito para que
       lo que mande en la página sea la comilla grande y el retrato. */
    fondo: 'bg-[#efe6ec] dark:bg-[#1a1017]',
    miga: 'text-[#5d2a4a]/75 hover:text-[#5d2a4a] dark:text-pink-200/60 dark:hover:text-pink-300',
    migaActiva: 'text-[#5d2a4a] dark:text-pink-300',
    separador: 'text-[#5d2a4a]/35 dark:text-pink-200/25',
    tinta: 'text-[#5d2a4a] dark:text-pink-300',
  },
  noticias: {
    /*
      Papel neutro a propósito. Es el cajón general —1.252 de las 1.507
      entradas del diario— y trae de todo, así que darle un color propio sería
      apropiarse del de alguna otra sección. Aquí el color lo ponen los
      distintivos de cada pieza, y el fondo tiene que dejarlos hablar.
    */
    fondo: 'bg-[#f1efea] dark:bg-[#16161a]',
    miga: 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
    migaActiva: 'text-zinc-900 dark:text-zinc-100',
    separador: 'text-zinc-400 dark:text-zinc-600',
    tinta: 'text-zinc-700 dark:text-zinc-300',
  },
  'accidentes-trenes': {
    /*
      Grafito, y oscuro también de día.

      Es la única sección que no es una corriente de noticias sino UNA
      investigación por entregas, con firma y con final. Las otras nueve
      comparten la lógica del papel —fondo claro, titulares en negro— porque son
      el periódico corriente; ésta es un cuadernillo aparte y se lee como tal
      desde el primer vistazo, sin necesidad de que nadie explique que lo es.

      El ámbar es el del señalizado ferroviario, no un adorno: es el color con
      el que una vía avisa.
    */
    fondo: 'bg-[#15181c] dark:bg-[#101317]',
    miga: 'text-amber-200/60 hover:text-amber-200 dark:text-amber-200/60 dark:hover:text-amber-200',
    migaActiva: 'text-amber-300 dark:text-amber-300',
    separador: 'text-amber-200/30 dark:text-amber-200/30',
    tinta: 'text-amber-300 dark:text-amber-300',
  },

  sucesos: {
    /* Gris frío y deliberadamente sobrio: en esta sección murieron catorce
       personas en un incendio y hay un niño asesinado. Ni rojos de alarma. */
    fondo: 'bg-[#e8eaee] dark:bg-[#14171c]',
    miga: 'text-[#3a4452]/80 hover:text-[#3a4452] dark:text-slate-300/60 dark:hover:text-slate-200',
    migaActiva: 'text-[#3a4452] dark:text-slate-300',
    separador: 'text-[#3a4452]/35 dark:text-slate-300/25',
    tinta: 'text-[#3a4452] dark:text-slate-300',
  },
  turismo: {
    fondo: 'bg-[#e3eeec] dark:bg-[#0d1a18]',
    miga: 'text-[#0f5a54]/90 hover:text-[#0f5a54] dark:text-teal-200/60 dark:hover:text-teal-300',
    migaActiva: 'text-[#0f5a54] dark:text-teal-300',
    separador: 'text-[#0f5a54]/35 dark:text-teal-200/25',
    tinta: 'text-[#0f5a54] dark:text-teal-300',
  },
};

/** La paleta de una sección, o nada si usa la maqueta común. */
export const paletaDe = (slug: string): PaletaSeccion | null => PALETA_SECCION[slug] ?? null;

/**
 * La tinta de una sección, para marcar a qué parte del diario pertenece una
 * pieza cuando salen mezcladas.
 *
 * Sólo lo necesita el archivo de «Noticias», que es el cajón general y trae de
 * todo: allí la sección de cada pieza sí es información, mientras que en
 * Agricultura o en Turismo sería repetir la cabecera en cada fila.
 *
 * Las que aún no tienen maqueta propia van en gris: no se les inventa un color
 * que luego no se corresponda con nada.
 */
const TINTA_NEUTRA = 'text-zinc-500 dark:text-zinc-400';

export const tintaDe = (slug: string): string => PALETA_SECCION[slug]?.tinta ?? TINTA_NEUTRA;
