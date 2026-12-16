/**
 * Tope de horas de audio al día para la escaleta.
 *
 * No es contabilidad: es el freno de mano por si algo se desboca (un episodio
 * que falla y se repite, un bucle). Cada hora de audio cuesta unos 4 céntimos
 * en Groq; con 100 horas al día el archivo entero (~710 h) se hace en una
 * semana y el gasto de un día malo no pasa de 4 $. Cuenta en memoria: un
 * reinicio lo pone a cero, y está bien así.
 */
export const HORAS_AL_DIA = 100;

export function crearPresupuesto(topeHoras: number) {
  const tope = (Number.isFinite(topeHoras) && topeHoras > 0 ? topeHoras : HORAS_AL_DIA) * 3600;
  let dia = '';
  let gastado = 0;
  const alDia = (ahora: Date) => {
    const hoy = ahora.toISOString().slice(0, 10);
    if (hoy !== dia) {
      dia = hoy;
      gastado = 0;
    }
  };
  return {
    cabe(ahora = new Date()): boolean {
      alDia(ahora);
      return gastado < tope;
    },
    gastar(segundos: number, ahora = new Date()): void {
      alDia(ahora);
      gastado += Math.max(0, segundos);
    },
    msHastaManana(ahora = new Date()): number {
      const manana = new Date(ahora);
      manana.setUTCHours(24, 0, 0, 0);
      return manana.getTime() - ahora.getTime();
    },
  };
}
