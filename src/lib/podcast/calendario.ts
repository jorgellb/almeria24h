/**
 * El calendario del archivo sonoro: en qué día va cada emisión y cómo se arma
 * cada mes de la botonera (diseño: docs/superpowers/specs/2026-12-18-archivo-sonoro-botonera-design.md).
 *
 * LA FECHA DE EMISIÓN NO SIEMPRE ES LA DE PUBLICACIÓN. La redacción a veces sube
 * el informativo a la mañana siguiente, con el día de emisión en el título
 * («Informativo 01/12/2026» publicado el 2-dic a las 09:45). Jorge, 19-dic:
 * «por el día del título». Pero el título también trae erratas («14/11/2026»
 * publicado el 14-dic), así que solo vale si cae entre siete días antes y el
 * mismo día de la publicación. Una errata lejana no mueve nada.
 *
 * Sin importaciones a propósito: lo leen la web, el script de la cabina y las
 * pruebas con `node --test`.
 */

export type Dia = string; // 'AAAA-MM-DD'
export type TipoPrograma = 'informativo' | 'agenda' | 'otro';

export interface EpisodioDelArchivo {
  id: number;
  slug: string;
  titulo: string;
  tipo: TipoPrograma;
  duracionS: number | null;
  publicadoEn: string | null;
}

export interface ProgramaDelDia extends EpisodioDelArchivo {
  dia: Dia;
}

/** Un cartucho de la cabina: un programa o el hueco del que ese día no hubo. */
export type Cartucho = ProgramaDelDia | { tipo: 'informativo' | 'agenda'; vacio: true };

/**
 * - encendida: hubo emisión;
 * - apagada: día del archivo sin emisión;
 * - plana: fuera del archivo (antes del primer programa o después del último);
 * - fuera: de otro mes, solo completa la semana.
 */
export type EstadoTecla = 'encendida' | 'apagada' | 'plana' | 'fuera';

export interface Tecla {
  dia: Dia;
  numero: number;
  /** 1 lunes … 7 domingo. */
  diaSemana: number;
  estado: EstadoTecla;
  programas: ProgramaDelDia[];
  ultimo: boolean;
}

export interface MesDelArchivo {
  clave: string; // '2026-12'
  anio: number;
  mes: number; // 1-12
  /** Días de la semana que se ven: de lunes a viernes, y sábado o domingo si ese mes se emitió alguno. */
  columnas: number[];
  semanas: Tecla[][];
  diasConEmision: number;
  emisiones: number;
  vacio: boolean;
  /** Los del mes, por día y, dentro del día, en el orden de la cabina. */
  programas: ProgramaDelDia[];
}

export interface ArchivoSonoro {
  meses: MesDelArchivo[];
  mesInicial: string;
  primerDia: Dia | null;
  ultimoDia: Dia | null;
  total: number;
  horas: number;
  /** Los cartuchos que hacen falta en la cabina para el día que más tiene. */
  maxCartuchos: number;
}

export type Ancla = { mes: string; dia: Dia | null } | { anio: number } | null;

const ZONA = 'Europe/Madrid';
const VENTANA_DIAS = 7;
const MS_DIA = 86_400_000;

/*
  Los formateadores se crean una vez: `toLocaleDateString` con opciones arma uno
  nuevo en cada llamada, y /podcast llama a diaDeEmision por cada una de las
  600 emisiones (unos 40 ms por página, 19-dic).
*/
const DIA_EN_MADRID = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });
const FECHA_LARGA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** El día (AAAA-MM-DD) de un instante en Madrid, armado por partes: no depende del orden del idioma. */
function diaEnMadrid(instante: Date): Dia {
  const parte = Object.fromEntries(DIA_EN_MADRID.formatToParts(instante).map((p) => [p.type, p.value]));
  return `${parte.year}-${parte.month}-${parte.day}`;
}
const DIAS_CORTOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const ORDEN_TIPO: Record<TipoPrograma, number> = { informativo: 0, agenda: 1, otro: 2 };

const dos = (n: number) => String(n).padStart(2, '0');

/** El día AAAA-MM-DD si existe de verdad (no el 31 de febrero). */
function diaValido(anio: number, mes: number, dia: number): Dia | null {
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  if (f.getUTCFullYear() !== anio || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) return null;
  return `${anio}-${dos(mes)}-${dos(dia)}`;
}

const partes = (dia: Dia) => dia.split('-').map(Number) as [number, number, number];
const aUTC = (dia: Dia) => {
  const [a, m, d] = partes(dia);
  return Date.UTC(a, m - 1, d);
};
const deUTC = (ms: number): Dia => new Date(ms).toISOString().slice(0, 10);
/** 1 lunes … 7 domingo. */
const diaDeLaSemana = (dia: Dia) => ((new Date(aUTC(dia)).getUTCDay() + 6) % 7) + 1;

/** La fecha `dd/mm/aaaa` del título, si la trae y existe. */
export function fechaDelTitulo(titulo: string): Dia | null {
  // Sin (?<!\d): Safari anterior a 16.4 no lo entiende y no carga el fichero entero.
  const m = /(?:^|\D)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/.exec(titulo);
  return m ? diaValido(Number(m[3]), Number(m[2]), Number(m[1])) : null;
}

/** El día de emisión: el del título si cae en la semana anterior a la publicación; si no, el de publicación (Madrid). */
export function diaDeEmision(titulo: string, publicadoEn: string | null): Dia | null {
  if (!publicadoEn) return null;
  const publicado = new Date(publicadoEn);
  if (Number.isNaN(publicado.getTime())) return null;
  const diaPublicado = diaEnMadrid(publicado);
  const delTitulo = fechaDelTitulo(titulo);
  if (!delTitulo) return diaPublicado;
  const antes = (aUTC(diaPublicado) - aUTC(delTitulo)) / MS_DIA;
  return antes >= 0 && antes <= VENTANA_DIAS ? delTitulo : diaPublicado;
}

const hora = (p: { publicadoEn: string | null }) => (p.publicadoEn ? Date.parse(p.publicadoEn) || 0 : 0);

/** Informativo, agenda y otros; a igualdad, por hora de publicación. */
export function ordenarDelDia(programas: ProgramaDelDia[]): ProgramaDelDia[] {
  return [...programas].sort((a, b) => ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] || hora(a) - hora(b));
}

/** Los cartuchos de un día: siempre el del informativo y el de la agenda (vacíos si no hubo) y luego el resto. */
export function cartuchosDelDia(programas: ProgramaDelDia[]): Cartucho[] {
  const orden = ordenarDelDia(programas);
  const de = (tipo: TipoPrograma) => orden.filter((p) => p.tipo === tipo);
  const informativos = de('informativo');
  const agendas = de('agenda');
  return [
    ...(informativos.length ? informativos : [{ tipo: 'informativo', vacio: true } as const]),
    ...(agendas.length ? agendas : [{ tipo: 'agenda', vacio: true } as const]),
    ...de('otro'),
  ];
}

const NOMBRE_PROGRAMA = { informativo: 'Informativo', agenda: 'Agenda cultural' } as const;

/** «Informativo» o «Agenda cultural» (numerados si ese día hay dos del mismo programa); el título si es otra emisión. */
export function nombreDelCartucho(cartucho: Cartucho, delDia: Cartucho[]): string {
  if ('vacio' in cartucho) return NOMBRE_PROGRAMA[cartucho.tipo];
  if (cartucho.tipo === 'otro') return cartucho.titulo;
  // Dos del mismo tipo el mismo día llevan el mismo título («Agenda Cultural 02/12/2026»
  // las dos): se numeran por orden de subida, que es el orden de los cartuchos.
  const iguales = delDia.filter((c) => !('vacio' in c) && c.tipo === cartucho.tipo);
  const nombre = NOMBRE_PROGRAMA[cartucho.tipo];
  return iguales.length > 1 ? `${nombre} (${iguales.indexOf(cartucho) + 1})` : nombre;
}

const claveDeMes = (anio: number, mes: number) => `${anio}-${dos(mes)}`;

function armarMes(
  anio: number,
  mes: number,
  porDia: Map<Dia, ProgramaDelDia[]>,
  primerDia: Dia,
  ultimoDia: Dia,
): MesDelArchivo {
  const clave = claveDeMes(anio, mes);
  const primero = `${clave}-01`;
  const ultimoDelMes = deUTC(Date.UTC(anio, mes, 0));
  const delMes = [...porDia.entries()].filter(([dia]) => dia.startsWith(clave)).sort(([a], [b]) => a.localeCompare(b));

  const columnas = [1, 2, 3, 4, 5];
  for (const finde of [6, 7]) {
    if (delMes.some(([dia]) => diaDeLaSemana(dia) === finde)) columnas.push(finde);
  }

  const semanas: Tecla[][] = [];
  let lunes = aUTC(primero) - (diaDeLaSemana(primero) - 1) * MS_DIA;
  while (deUTC(lunes) <= ultimoDelMes) {
    const semana = columnas.map((columna): Tecla => {
      const dia = deUTC(lunes + (columna - 1) * MS_DIA);
      const programas = dia.startsWith(clave) ? (porDia.get(dia) ?? []) : [];
      const estado: EstadoTecla = !dia.startsWith(clave)
        ? 'fuera'
        : dia < primerDia || dia > ultimoDia
          ? 'plana'
          : programas.length
            ? 'encendida'
            : 'apagada';
      return { dia, numero: partes(dia)[2], diaSemana: columna, estado, programas, ultimo: dia === ultimoDia };
    });
    if (semana.some((t) => t.estado !== 'fuera')) semanas.push(semana);
    lunes += 7 * MS_DIA;
  }

  const programas = delMes.flatMap(([, lista]) => lista);
  return {
    clave,
    anio,
    mes,
    columnas,
    semanas,
    diasConEmision: delMes.length,
    emisiones: programas.length,
    vacio: programas.length === 0,
    programas,
  };
}

/** Coloca cada emisión en su día y arma todos los meses, del primero al último con emisión. */
export function armarArchivo(episodios: EpisodioDelArchivo[]): ArchivoSonoro {
  const porDia = new Map<Dia, ProgramaDelDia[]>();
  let segundos = 0;
  for (const e of episodios) {
    const dia = diaDeEmision(e.titulo, e.publicadoEn);
    if (!dia) continue;
    const lista = porDia.get(dia) ?? [];
    lista.push({ ...e, dia });
    porDia.set(dia, lista);
    segundos += e.duracionS ?? 0;
  }
  for (const [dia, lista] of porDia) porDia.set(dia, ordenarDelDia(lista));

  const dias = [...porDia.keys()].sort();
  const primerDia = dias[0] ?? null;
  const ultimoDia = dias.at(-1) ?? null;
  const total = dias.reduce((n, dia) => n + (porDia.get(dia)?.length ?? 0), 0);
  const maxCartuchos = Math.max(2, ...[...porDia.values()].map((lista) => cartuchosDelDia(lista).length));

  const meses: MesDelArchivo[] = [];
  if (primerDia && ultimoDia) {
    let [anio, mes] = partes(primerDia);
    const [anioFin, mesFin] = partes(ultimoDia);
    while (anio < anioFin || (anio === anioFin && mes <= mesFin)) {
      meses.push(armarMes(anio, mes, porDia, primerDia, ultimoDia));
      mes += 1;
      if (mes > 12) {
        mes = 1;
        anio += 1;
      }
    }
  }

  return {
    meses,
    mesInicial: ultimoDia ? ultimoDia.slice(0, 7) : '',
    primerDia,
    ultimoDia,
    total,
    horas: Math.round(segundos / 3600),
    maxCartuchos,
  };
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** «11 días · 21 emisiones», o «sin emisión». */
export function cuentaDelMes(mes: Pick<MesDelArchivo, 'diasConEmision' | 'emisiones' | 'vacio'>): string {
  if (mes.vacio) return 'sin emisión';
  return `${plural(mes.diasConEmision, 'día', 'días')} · ${plural(mes.emisiones, 'emisión', 'emisiones')}`;
}

/** «VIE 18 DIC 2026», para el reloj LED de la cabina. */
export function rotuloDelReloj(dia: Dia): string {
  const [a, m, d] = partes(dia);
  return `${DIAS_CORTOS[diaDeLaSemana(dia) - 1]} ${dos(d)} ${MESES_CORTOS[m - 1]} ${a}`;
}

/** «martes, 1 de diciembre de 2026». */
export function fechaDeEmisionLarga(dia: Dia): string {
  return FECHA_LARGA.format(new Date(aUTC(dia)));
}

/** 1 → «enero». */
export function nombreDelMes(mes: number): string {
  return MESES[mes - 1] ?? '';
}

/** Por aquí se pide el audio: es lo que cuenta la escucha. */
export function audioDe(e: { id: number; slug: string }): string {
  return `/podcast-download/${e.id}/${e.slug}.mp3`;
}

/* ---- La tarjeta de la portada ---------------------------------------- */

export interface DiaReciente {
  dia: Dia;
  /** En el orden de la cabina: informativo, agenda y otros. */
  programas: ProgramaDelDia[];
}

/**
 * Los últimos días con emisión, del más reciente al más antiguo, con el mismo
 * criterio de día que la cabina (diaDeEmision): la portada y el archivo no
 * pueden poner un programa en días distintos.
 */
export function ultimosDias(episodios: EpisodioDelArchivo[], cuantos: number): DiaReciente[] {
  const porDia = new Map<Dia, ProgramaDelDia[]>();
  for (const e of episodios) {
    const dia = diaDeEmision(e.titulo, e.publicadoEn);
    if (!dia) continue;
    porDia.set(dia, [...(porDia.get(dia) ?? []), { ...e, dia }]);
  }
  return [...porDia.keys()]
    .sort((a, b) => b.localeCompare(a))
    .slice(0, cuantos)
    .map((dia) => ({ dia, programas: ordenarDelDia(porDia.get(dia) ?? []) }));
}

const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** 2026-12-18 → 18, «viernes», «vie», «diciembre». */
export function fechaDePortada(dia: Dia): { numero: number; diaSemana: string; diaCorto: string; mes: string } {
  const [, m, d] = partes(dia);
  const semana = diaDeLaSemana(dia) - 1;
  return { numero: d, diaSemana: DIAS_SEMANA[semana], diaCorto: DIAS_CORTOS[semana].toLowerCase(), mes: MESES[m - 1] };
}

/** «2 h 06» o «14 min»; vacío si no se sabe. Se redondea al minuto. */
export function duracionCorta(segundos: number | null): string {
  if (!segundos || segundos <= 0) return '';
  const minutos = Math.max(1, Math.round(segundos / 60));
  return minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${dos(minutos % 60)}`;
}

/**
 * Cuánto de la regla llena una emisión. LA REFERENCIA ES FIJA, DOS HORAS (lo
 * que dura un informativo largo): así media regla son siempre sesenta minutos,
 * y una agenda de un cuarto de hora se ve corta sin leer nada.
 */
export function parteDeDosHoras(segundos: number | null): number {
  return segundos && segundos > 0 ? Math.min(1, segundos / 7200) : 0;
}

/** `#2026-12-16`, `#2026-12` y las anclas antiguas `#mes-2025-04` y `#anio-2025`. */
export function leerAncla(hash: string): Ancla {
  const h = hash.replace(/^#/, '');
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(h);
  if (m) {
    const dia = diaValido(Number(m[1]), Number(m[2]), Number(m[3]));
    return dia ? { mes: dia.slice(0, 7), dia } : null;
  }
  m = /^(?:mes-)?(\d{4})-(\d{2})$/.exec(h);
  if (m) {
    const mes = Number(m[2]);
    return mes >= 1 && mes <= 12 ? { mes: claveDeMes(Number(m[1]), mes), dia: null } : null;
  }
  m = /^anio-(\d{4})$/.exec(h);
  return m ? { anio: Number(m[1]) } : null;
}
