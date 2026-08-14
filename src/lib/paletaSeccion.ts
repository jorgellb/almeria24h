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
}

export const PALETA_SECCION: Record<string, PaletaSeccion> = {
  opinion: {
    fondo: 'bg-[#f4ecdd] dark:bg-[#1b1813]',
    miga: 'text-amber-900/70 hover:text-amber-900 dark:text-amber-100/60 dark:hover:text-amber-400',
    migaActiva: 'text-amber-800 dark:text-amber-500',
    separador: 'text-amber-900/35 dark:text-amber-100/25',
  },
  mancomunidad: {
    /* El único fondo oscuro de los cuatro: aquí las migas van en claro o no
       se ven. */
    fondo: 'bg-[#003c86] dark:bg-[#00224d]',
    miga: 'text-sky-100/70 hover:text-white',
    migaActiva: 'text-sky-300',
    separador: 'text-sky-200/40',
  },
  agricultura: {
    fondo: 'bg-[#eaf0dc] dark:bg-[#151b0f]',
    miga: 'text-[#3d5a22]/75 hover:text-[#3d5a22] dark:text-lime-200/60 dark:hover:text-lime-400',
    migaActiva: 'text-[#3d5a22] dark:text-lime-400',
    separador: 'text-[#3d5a22]/35 dark:text-lime-200/25',
  },
  cultura: {
    /* Barro argárico: más rosado que el crema de Opinión, para que las dos
       secciones cálidas no se confundan de un vistazo. */
    fondo: 'bg-[#f4e6e0] dark:bg-[#1c1310]',
    miga: 'text-[#8a3d2a]/75 hover:text-[#8a3d2a] dark:text-orange-200/60 dark:hover:text-orange-300',
    migaActiva: 'text-[#8a3d2a] dark:text-orange-300',
    separador: 'text-[#8a3d2a]/35 dark:text-orange-200/25',
  },
  sucesos: {
    /* Gris frío y deliberadamente sobrio: en esta sección murieron catorce
       personas en un incendio y hay un niño asesinado. Ni rojos de alarma. */
    fondo: 'bg-[#e8eaee] dark:bg-[#14171c]',
    miga: 'text-[#3a4452]/80 hover:text-[#3a4452] dark:text-slate-300/60 dark:hover:text-slate-200',
    migaActiva: 'text-[#3a4452] dark:text-slate-300',
    separador: 'text-[#3a4452]/35 dark:text-slate-300/25',
  },
  turismo: {
    fondo: 'bg-[#e3eeec] dark:bg-[#0d1a18]',
    miga: 'text-[#0f5a54]/75 hover:text-[#0f5a54] dark:text-teal-200/60 dark:hover:text-teal-300',
    migaActiva: 'text-[#0f5a54] dark:text-teal-300',
    separador: 'text-[#0f5a54]/35 dark:text-teal-200/25',
  },
};

/** La paleta de una sección, o nada si usa la maqueta común. */
export const paletaDe = (slug: string): PaletaSeccion | null => PALETA_SECCION[slug] ?? null;
