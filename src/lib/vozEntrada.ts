import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Escuchar al lector.
 *
 * El dictado ya existía dentro del asistente, pero fallaba en silencio: si el
 * navegador no tenía permiso de micrófono, o no se oía nada, o el reconocedor
 * se caía, el botón se apagaba y no pasaba nada más. Desde fuera eso es
 * exactamente igual que «no funciona».
 *
 * Aquí cada fallo tiene un motivo escrito en cristiano, y mientras se habla se
 * devuelve lo que se va entendiendo, para que el lector vea que le están
 * oyendo en vez de mirar un botón encendido sin saber si sirve de algo.
 */

export type EstadoDictado = 'parado' | 'permiso' | 'escuchando';

interface Reconocedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((evento: any) => void) | null;
  onerror: ((evento: any) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

function constructor(): (new () => Reconocedor) | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null
  );
}

/**
 * En qué aparato está el lector.
 *
 * Importa porque la ruta para reponer el permiso no se parece en nada de un
 * aparato a otro, y una instrucción que no encaja con lo que uno ve en pantalla
 * es peor que ninguna: manda a buscar un candado donde hay tres puntos.
 */
function aparato(): 'android' | 'ios' | 'escritorio' {
  if (typeof navigator === 'undefined') return 'escritorio';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/mac/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'escritorio';
}

/**
 * Dónde se repone cuando el que cierra es el sistema y no la web.
 *
 * Es un sitio distinto del anterior y por eso va aparte: aquí el permiso de la
 * página está concedido y el que dice que no es el aparato. Antes este aviso
 * hablaba de Windows siempre, así que a quien lo leía desde un móvil le mandaba
 * a unos ajustes que no existen en su teléfono.
 */
function comoDesbloquearElSistema(): string {
  switch (aparato()) {
    case 'android':
      return 'el permiso de la web está bien, pero Chrome no tiene micrófono concedido en el teléfono: ajustes de Android › aplicaciones › Chrome › permisos › micrófono › permitir.';
    case 'ios':
      return 'el permiso de la web está bien, pero el navegador no tiene micrófono concedido en el teléfono: ajustes del iPhone › privacidad y seguridad › micrófono, y activa el navegador.';
    default:
      return 'el micrófono lo tiene cerrado el sistema, no esta web. en Windows: ajustes › privacidad y seguridad › micrófono, y activa el acceso para las aplicaciones y para las de escritorio.';
  }
}

/** Dónde se repone el permiso del micrófono en cada sitio. */
function comoDesbloquear(): string {
  switch (aparato()) {
    case 'android':
      return 'toca el candado junto a la dirección › permisos › micrófono › permitir. si ahí no aparece, es que Chrome no tiene micrófono concedido en el móvil: ajustes de Android › aplicaciones › Chrome › permisos › micrófono.';
    case 'ios':
      return 'toca «aA» junto a la dirección › ajustes del sitio web › micrófono › permitir. si no aparece, míralo en ajustes del iPhone › Safari.';
    default:
      return 'pulsa el icono a la izquierda de la dirección, entra en permisos, pon el micrófono en «permitir» y recarga la página.';
  }
}

/** El motivo, dicho de manera que el lector pueda hacer algo al respecto. */
function explicar(codigo: string): string {
  switch (codigo) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'no tengo permiso para usar el micrófono. búscalo en el candado de la barra de direcciones y actívalo.';
    case 'no-speech':
      return 'no te he oído. acerca el micrófono y prueba otra vez.';
    case 'audio-capture':
      return 'no encuentro ningún micrófono conectado.';
    case 'network':
      return 'el reconocimiento de voz no ha podido conectarse.';
    case 'aborted':
      return '';
    default:
      return 'no he podido escucharte. prueba otra vez o escríbelo.';
  }
}

/**
 * Pide el micrófono de forma explícita.
 *
 * El reconocedor del navegador debería pedirlo solo, pero en la práctica no
 * siempre lo hace: unas veces falla directamente con «audio-capture» —que se
 * traducía como «no hay micrófono», cuando lo que faltaba era el permiso— y
 * otras el aviso no llega a aparecer. Pidiéndolo aquí, el navegador enseña su
 * diálogo cuando el lector pulsa «hablar», que es cuando lo espera, y además
 * los motivos de fallo que devuelve son mucho más precisos.
 *
 * El flujo se cierra en cuanto se concede: no hace falta, el reconocedor abre
 * el suyo, y dejarlo vivo mantendría encendido el indicador de micrófono del
 * navegador todo el rato.
 */
interface Fallo {
  /** Lo que lee el lector. */
  mensaje: string;
  /** Lo que hace falta para saber qué ha pasado de verdad. */
  motivo: string;
}

async function pedirMicrofono(): Promise<Fallo | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    /*
      El navegador esconde esta API entera cuando la dirección no es segura, así
      que llegar aquí ya es el diagnóstico: no falta permiso, falta https. Antes
      se seguía adelante en silencio y el reconocedor acababa diciendo «no tengo
      permiso», que manda al lector a pelearse con un candado sin culpa.
    */
    return {
      mensaje: 'esta dirección no es segura y el navegador no deja usar el micrófono en ella. entra por https.',
      motivo: 'sin mediaDevices · origen no seguro',
    };
  }

  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    flujo.getTracks().forEach((pista) => pista.stop());
    return null;
  } catch (error) {
    const nombre = (error as DOMException)?.name ?? '';
    const detalle = (error as DOMException)?.message ?? '';
    let denegadoCon = '';

    /*
      Quién ha dicho que no: el navegador o el sistema.

      Es la confusión más cara de este trámite. Cuando Windows tiene cerrado el
      micrófono para las aplicaciones, Chrome deniega igual que si el lector
      hubiera pulsado «bloquear», y el aviso lo manda al candado, donde no hay
      nada que arreglar porque el permiso del navegador está intacto.

      Se distingue por dos señales: Chrome añade «by system» al motivo, y el
      permiso del propio navegador sigue concedido o sin decidir. Con
      cualquiera de las dos, el problema está fuera del navegador.
    */
    if (nombre === 'NotAllowedError') {
      let permisoDelNavegador = '';
      try {
        permisoDelNavegador = (
          await navigator.permissions.query({ name: 'microphone' as PermissionName })
        ).state;
      } catch {
        /* Navegador que no sabe responder: se decide sólo con el motivo. */
      }

      if (/system|policy/i.test(detalle) || permisoDelNavegador === 'granted') {
        return { mensaje: comoDesbloquearElSistema(), motivo: `bloqueo del sistema · permiso web: ${permisoDelNavegador || '?'}` };
      }
      denegadoCon = permisoDelNavegador;
    }

    switch (nombre) {
      /*
        Denegado. Puede ser el lector, pero también un marco: dentro de un
        iframe sin permiso declarado el navegador deniega sin preguntar, y
        entonces mandar a alguien al candado es mandarlo a un sitio donde no
        hay nada que tocar.
      */
      case 'NotAllowedError':
      case 'SecurityError':
        if (typeof window !== 'undefined' && window.self !== window.top) {
          return { mensaje: 'esta página está dentro de un marco que no permite el micrófono. ábrela en su propia pestaña y vuelve a intentarlo.', motivo: 'denegado dentro de un marco' };
        }
        return {
          mensaje: `el micrófono está bloqueado para esta web. ${comoDesbloquear()}`,
          motivo: `${nombre} · permiso web: ${denegadoCon || '?'}`,
        };
      /*
        NotFoundError no siempre significa que falte el aparato. En Windows,
        con el micrófono desactivado en ajustes de privacidad, el navegador
        informa exactamente igual que si no hubiera ninguno conectado. Decir
        sólo «no hay micrófono» manda al lector a buscar un cable que sí está.
      */
      case 'NotFoundError':
      case 'OverconstrainedError':
        return { mensaje: 'no llego a ningún micrófono. si tienes uno, comprueba que el sistema deje usarlo: en Windows, ajustes › privacidad › micrófono.', motivo: nombre };
      case 'NotReadableError':
      case 'AbortError':
        return { mensaje: 'otro programa está usando el micrófono. ciérralo y prueba otra vez.', motivo: nombre };
      default:
        return { mensaje: 'no he podido abrir el micrófono. prueba otra vez o escríbelo.', motivo: `${nombre}: ${detalle}`.slice(0, 90) };
    }
  }
}

interface Opciones {
  /** Se llama con la frase definitiva cuando el lector termina de hablar. */
  alTerminar: (texto: string) => void;
}

export function useDictado({ alTerminar }: Opciones) {
  const [estado, setEstado] = useState<EstadoDictado>('parado');
  const [parcial, setParcial] = useState('');
  const [error, setError] = useState<string | null>(null);
  /* El motivo técnico, para poder decir qué ha pasado sin adivinarlo. */
  const [motivo, setMotivo] = useState<string | null>(null);
  const [soportado, setSoportado] = useState(false);

  const reconocedor = useRef<Reconocedor | null>(null);
  const definitivo = useRef('');
  // El callback cambia en cada render; la referencia no.
  const alTerminarRef = useRef(alTerminar);
  alTerminarRef.current = alTerminar;

  useEffect(() => {
    setSoportado(Boolean(constructor()));

    /*
      Si el permiso ya está denegado, se sabe antes de que el lector pulse. Se
      dice de entrada en vez de dejarle hablar contra un botón que va a fallar,
      y se escucha el cambio: en cuanto lo permita desde los ajustes del
      navegador, el aviso desaparece solo, sin recargar.
    */
    let permiso: any = null;
    const alCambiar = () => {
      if (permiso?.state === 'denied') {
        setError(`el micrófono está bloqueado para esta web. ${comoDesbloquear()}`);
      } else {
        setError(null);
      }
    };

    navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((estado) => {
        permiso = estado;
        alCambiar();
        estado.addEventListener('change', alCambiar);
      })
      .catch(() => {
        /* Firefox y Safari no admiten consultar este permiso. Se sabrá al pulsar. */
      });

    return () => permiso?.removeEventListener?.('change', alCambiar);
  }, []);

  const parar = useCallback(() => {
    reconocedor.current?.abort();
    reconocedor.current = null;
    setEstado('parado');
    setParcial('');
  }, []);

  const empezar = useCallback(async () => {
    const Motor = constructor();
    if (!Motor) {
      setError('este navegador no puede escuchar. prueba con Chrome, o escríbelo aquí abajo.');
      return;
    }

    /*
      Sin conexión segura el navegador ni siquiera pide permiso: falla y ya.
      Decirlo antes ahorra al lector pelearse con un botón que no va a
      funcionar nunca en esa dirección.
    */
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError('el micrófono sólo funciona en conexión segura (https).');
      return;
    }

    setError(null);
    setEstado('permiso');

    const problema = await pedirMicrofono();
    if (problema) {
      setError(problema.mensaje);
      setMotivo(problema.motivo);
      setEstado('parado');
      return;
    }
    setMotivo(null);

    // Llamar a start() sobre uno que ya escucha lanza una excepción.
    reconocedor.current?.abort();

    const motor = new Motor();
    motor.lang = 'es-ES';
    /*
      `continuous` en false: una intervención y a responder. Dejarlo abierto
      obliga al lector a saber cuándo callarse y deja el micrófono encendido,
      que en un periódico es lo último que uno quiere.
    */
    motor.continuous = false;
    motor.interimResults = true;
    motor.maxAlternatives = 1;

    definitivo.current = '';
    setError(null);
    setParcial('');

    motor.onstart = () => setEstado('escuchando');

    motor.onresult = (evento: any) => {
      let enCurso = '';
      for (let i = evento.resultIndex; i < evento.results.length; i++) {
        const trozo = evento.results[i][0]?.transcript ?? '';
        if (evento.results[i].isFinal) definitivo.current += trozo;
        else enCurso += trozo;
      }
      setParcial(definitivo.current + enCurso);
    };

    motor.onerror = (evento: any) => {
      const explicacion = explicar(String(evento?.error ?? ''));
      if (explicacion) { setError(explicacion); setMotivo(String(evento?.error ?? '')); }
      setEstado('parado');
      setParcial('');
    };

    motor.onend = () => {
      setEstado('parado');
      const dicho = definitivo.current.trim();
      setParcial('');
      if (dicho) alTerminarRef.current(dicho);
    };

    reconocedor.current = motor;

    try {
      motor.start();
    } catch {
      setError('no he podido encender el micrófono. prueba otra vez.');
      setEstado('parado');
    }
  }, []);

  // Al desmontar, el micrófono no puede quedarse abierto.
  useEffect(() => () => reconocedor.current?.abort(), []);

  return { estado, parcial, error, motivo, soportado, empezar, parar, limpiarError: () => setError(null) };
}
