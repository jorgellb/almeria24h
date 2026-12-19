/*
  Contador de vistas y clics de la publicidad, sin dependencias para poder
  probarlo tal cual (scripts/probar-anuncios-vistos.mjs).

  Se cuenta una vista por imagen y por página vista, y la primera imagen de cada
  empresa en un hueco lleva además `vistasEmpresa: 1`: así el gestor suma una
  vista a la empresa aunque el lector vea pasar tres de sus imágenes. El
  navegador no manda nombres: la empresa solo sirve aquí para no repetir, y el
  gestor la toma de la ficha de la imagen.

  Sin imagen (código de red, o un hueco de los de antes) la entrada sale como
  siempre, `{slot, impresiones, clics}`, que es lo que entienden Postgres y la
  web anterior.
*/

/** Lo que hace falta de una entrada del IntersectionObserver. */
export interface EntradaVisible {
  isIntersecting: boolean;
  intersectionRatio: number;
  boundingClientRect: { width: number; height: number };
}

/**
 * Si una entrada del observador vale como impresión: la mitad visible, el estándar
 * habitual, y con tamaño. Una caja de 0×0 dentro de la pantalla sale «a la vista»
 * con proporción 1, y no la ha visto nadie (la tira en un navegador sin cqi lo hacía).
 */
export function esImpresion({ isIntersecting, intersectionRatio, boundingClientRect }: EntradaVisible): boolean {
  return isIntersecting && intersectionRatio >= 0.49 && boundingClientRect.width > 0 && boundingClientRect.height > 0;
}

export interface VistaAnuncio {
  slot: string;
  pieza?: string;
  empresa?: string;
}

export interface EntradaAnuncio {
  slot: string;
  pieza?: string;
  impresiones: number;
  clics: number;
  vistasEmpresa?: number;
}

export interface ContadorAnuncios {
  /** Una vez por hueco|imagen y página vista. */
  vista(v: VistaAnuncio): void;
  clic(v: VistaAnuncio): void;
  /** Lo pendiente, en trozos de como mucho `trozo` entradas, y lo deja vacío. */
  tomar(): EntradaAnuncio[][];
  /** Página nueva: olvida lo visto y lo pendiente. */
  reiniciar(): void;
}

/**
 * Cómo compara el gestor los nombres de empresa (la tabla no distingue mayúsculas,
 * tildes ni la ñ, y no cuenta los espacios del final): «Óptica » y «optica» son la
 * misma fila, así que aquí también tienen que ser la misma empresa.
 */
function mismaEmpresa(nombre: string): string {
  return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function crearContador(trozo = 30): ContadorAnuncios {
  let vistas = new Set<string>();
  let empresas = new Set<string>();
  let pendiente = new Map<string, EntradaAnuncio>();

  const clave = (v: VistaAnuncio) => `${v.slot}|${v.pieza ?? ''}`;

  const entrada = (v: VistaAnuncio): EntradaAnuncio => {
    const k = clave(v);
    let actual = pendiente.get(k);
    if (!actual) {
      actual = v.pieza
        ? { slot: v.slot, pieza: v.pieza, impresiones: 0, clics: 0, vistasEmpresa: 0 }
        : { slot: v.slot, impresiones: 0, clics: 0 };
      pendiente.set(k, actual);
    }
    return actual;
  };

  return {
    vista(v) {
      const k = clave(v);
      if (vistas.has(k)) return;
      vistas.add(k);
      const actual = entrada(v);
      actual.impresiones += 1;
      if (!v.pieza) return;
      // Sin nombre de empresa, cada imagen cuenta como la suya.
      const empresa = `${v.slot}|${v.empresa ? mismaEmpresa(v.empresa) : `#${v.pieza}`}`;
      if (empresas.has(empresa)) return;
      empresas.add(empresa);
      actual.vistasEmpresa = 1;
    },
    clic(v) {
      entrada(v).clics += 1;
    },
    tomar() {
      const lista = [...pendiente.values()];
      pendiente = new Map();
      const trozos: EntradaAnuncio[][] = [];
      for (let i = 0; i < lista.length; i += trozo) trozos.push(lista.slice(i, i + trozo));
      return trozos;
    },
    reiniciar() {
      vistas = new Set();
      empresas = new Set();
      pendiente = new Map();
    },
  };
}
