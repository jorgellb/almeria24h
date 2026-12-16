/**
 * Lo que necesita la tira del informativo del día dentro de cada noticia
 * (components/InformativoDelDia.astro).
 *
 * Sin dependencias, para probarlo tal cual (scripts/probar-informativo.mjs) y
 * para que el guion de la tira lo use en el navegador.
 */

/**
 * La duración que guarda WordPress («1:29:09», «6:42») en segundos.
 * Null si no viene o no se entiende: mejor no enseñar nada que una cifra falsa.
 */
export function segundosDeDuracion(texto?: string | null): number | null {
  const partes = (texto ?? '').trim().split(':');
  if (partes.length < 2 || partes.length > 3 || partes.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const numeros = partes.map(Number);
  // Minutos y segundos no pasan de 59; las horas van delante y no se miran.
  if (numeros.slice(-2).some((n) => n > 59)) return null;
  const segundos = numeros.reduce((total, n) => total * 60 + n, 0);
  return segundos > 0 ? segundos : null;
}

/** «6:42» o «1:29:09». */
export function relojDe(segundos: number): string {
  const total = Number.isFinite(segundos) && segundos > 0 ? Math.floor(segundos) : 0;
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const resto = String(total % 60).padStart(2, '0');
  return horas > 0 ? `${horas}:${String(minutos).padStart(2, '0')}:${resto}` : `${minutos}:${resto}`;
}

/** «1 h 29 min», «7 min»: lo que dura, antes de darle a escuchar. */
export function duracionLegible(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${minutos} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** Qué es el episodio, dicho como lo diría la radio. */
export function rotuloDelEpisodio(titulo: string): string {
  const t = titulo.toUpperCase();
  if (t.includes('INFORMATIVO')) return 'Informativo del día';
  if (t.includes('AGENDA')) return 'Agenda cultural';
  return 'Podcast del día';
}
