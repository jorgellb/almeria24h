/**
 * Un solo sonido a la vez en toda la web.
 *
 * Suenan cosas muy distintas —la radio, los audios de las noticias, los
 * informativos, la lectura en voz alta, los vídeos de YouTube— y cada una
 * callaba solo a las que conocía: con la radio puesta se podía pedir la lectura
 * de la noticia y se oían las dos. Aquí lo dice quien empieza a sonar y los
 * demás se callan, sin que ninguno tenga que saber de los otros.
 *
 * Los `<audio>` y `<video>` de la página no tienen que hacer nada: los vigila
 * la barra de la radio, que está en todas las páginas. Lo que no es un elemento
 * de audio —la voz del aparato, un reproductor de YouTube— avisa y escucha.
 */
const SUENA = 'almanzora:suena';

/** Algo empieza a oírse. `quien` sirve para no callarse a uno mismo. */
export function empiezaASonar(quien: object): void {
  window.dispatchEvent(new CustomEvent<object>(SUENA, { detail: quien }));
}

/** Llama a `callar` cuando empieza a oírse otra cosa. Devuelve cómo dejar de escuchar. */
export function alSonarOtro(quien: object, callar: () => void): () => void {
  const alSonar = (e: Event) => {
    if ((e as CustomEvent<object>).detail !== quien) callar();
  };
  window.addEventListener(SUENA, alSonar);
  return () => window.removeEventListener(SUENA, alSonar);
}

/** Un vídeo o un audio que se está oyendo. Los anuncios van sin sonido y no cuentan. */
const seOye = (medio: HTMLMediaElement) => !medio.paused && !medio.muted;

/**
 * Los `<audio>` y `<video>` de la página, también los que lleguen después: al
 * empezar uno se avisa, y al empezar otra cosa se pausan. `radio` es el de la
 * barra, que se apaga por su lado porque un directo no se pausa: se cuelga.
 */
export function vigilarLosAudios(radio: HTMLMediaElement): () => void {
  const alEmpezar = (e: Event) => {
    if (e.target instanceof HTMLMediaElement && seOye(e.target)) empiezaASonar(e.target);
  };
  const callarLosDemas = (e: Event) => {
    const quien = (e as CustomEvent<object>).detail;
    for (const medio of document.querySelectorAll<HTMLMediaElement>('audio, video')) {
      if (medio !== quien && medio !== radio && seOye(medio)) medio.pause();
    }
  };
  // `play` no sube por el árbol: se escucha en la fase de captura.
  document.addEventListener('play', alEmpezar, true);
  window.addEventListener(SUENA, callarLosDemas);
  return () => {
    document.removeEventListener('play', alEmpezar, true);
    window.removeEventListener(SUENA, callarLosDemas);
  };
}
