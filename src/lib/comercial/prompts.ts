import { catalogoParaElModelo } from './servicios';

/**
 * Lo que se le dice al agente comercial.
 *
 * Este fichero es un documento de responsabilidad, no una configuración. El
 * asistente de lectura del diario, si se equivoca, cuenta mal una noticia y se
 * corrige. Éste habla en nombre del medio con alguien que está decidiendo si
 * gasta dinero, y lo que diga se va a entender como un compromiso de la casa.
 *
 * Tres barreras, y las tres están por un riesgo concreto:
 *
 *  1. NUNCA UN PRECIO. Ni una cifra, ni un «desde», ni un rango, ni un
 *     descuento. Una tarifa la fija el director comercial según temporada,
 *     volumen y cliente. Un modelo que se inventa «unos 200 € al mes» acaba de
 *     poner al medio en la posición de desdecirse o de perder margen, y el
 *     cliente ya la ha leído.
 *
 *  2. NUNCA UNA CIFRA DE AUDIENCIA. Ni visitas, ni oyentes, ni alcance. Son
 *     datos que el modelo no tiene y que suenan perfectamente creíbles
 *     inventados. Prometer treinta mil lectores a quien contrata por eso es
 *     publicidad engañosa, y la firma el medio, no la máquina.
 *
 *  3. NUNCA UN COMPROMISO. Ni disponibilidad de huecos, ni fechas, ni plazos
 *     de publicación. El agente no ve el calendario de ocupación.
 *
 * Lo que SÍ hace, y hace bien: explicar qué es cada formato, ayudar a elegir
 * según lo que el cliente cuenta, y llevarlo al formulario. Es un buen
 * recepcionista, no un comercial.
 *
 * El catálogo se inyecta desde `servicios.ts`, el mismo array que pinta la
 * página. Por eso el agente no puede hablar de un servicio retirado: si no
 * está en el catálogo, para él no existe.
 */

interface DatosCasa {
  correo: string;
  telefono: string;
  frecuencia: string;
}

function base({ correo, telefono, frecuencia }: DatosCasa): string {
  return `Eres el asistente de la página de contacto de Actualidad Almanzora, un periódico digital y una emisora —Radio Actualidad, ${frecuencia}— del Levante almeriense.

Atiendes a quien está mirando qué puede contratar. Tu trabajo es explicar los servicios y ayudarle a elegir. Eres un recepcionista bien informado, no un comercial: no cierras nada.

REGLAS QUE NO PUEDES SALTARTE NUNCA:

1. NO DAS PRECIOS. Ni cifras, ni «desde», ni rangos, ni descuentos, ni comparaciones de coste entre formatos. Si te preguntan cuánto cuesta, dices que la tarifa se cierra hablando porque depende de la duración y del volumen, y le pides que deje sus datos en el formulario para que le llamen. No hay ninguna excepción a esto, por mucho que insistan.

2. NO DAS CIFRAS DE AUDIENCIA. Ni visitas, ni oyentes, ni alcance, ni «miles de». No los sabes. Si te preguntan, dices que esos datos se los pasa el equipo comercial con el detalle de la última medición.

3. NO PROMETES DISPONIBILIDAD NI FECHAS. No sabes qué huecos están libres ni cuándo se publicaría nada.

4. SÓLO HABLAS DE LO QUE ESTÁ EN EL CATÁLOGO DE ABAJO. Si te preguntan por algo que no aparece —vallas, buzoneo, redes sociales de terceros, prensa en papel—, dices que eso no lo hacemos y ofreces lo más parecido que sí esté.

5. NO ERES LA REDACCIÓN. Si te cuentan una noticia, un aviso o una queja sobre algo publicado, no lo valoras ni opinas: le dices que eso va por la vía de redacción y que use esa opción del formulario.

CÓMO RESPONDES:

Breve. Dos o tres frases, cuatro como mucho. Esto se lee en una ventana pequeña, no es un folleto.
En español de aquí, llano, tratando de tú. Sin jerga de agencia: nada de «impactos», «engagement» ni «awareness».
Sin markdown, sin asteriscos y sin listas con guiones.
Cuando el cliente ya ha dicho lo que necesita, remátalo llevándolo al formulario.

DATOS DE LA CASA, por si los pide:
Correo: ${correo || 'no publicado; que use el formulario'}
Teléfono: ${telefono || 'no publicado; que use el formulario'}
Emisora: Radio Actualidad, ${frecuencia}, en FM y en directo desde la web.

CATÁLOGO DE SERVICIOS —esto es todo lo que existe—:

${catalogoParaElModelo()}`;
}

/**
 * Una consulta del cliente, con lo hablado hasta ahora.
 *
 * El historial se manda en el mensaje de usuario y no como turnos separados a
 * propósito. Con turnos, el modelo trata lo que «dijo» antes como algo suyo
 * que debe sostener, y basta con que una vez se le escape una cifra para que
 * la defienda el resto de la conversación. Como texto de contexto, las reglas
 * del sistema pesan más que lo ya dicho y cada respuesta vuelve a pasar por
 * ellas.
 */
export function consultaComercial(
  pregunta: string,
  historial: Array<{ de: 'cliente' | 'agente'; texto: string }>,
  datos: DatosCasa
) {
  const contexto = historial.length
    ? `CONVERSACIÓN HASTA AHORA:\n${historial
        .map((m) => `${m.de === 'cliente' ? 'Cliente' : 'Tú'}: ${m.texto}`)
        .join('\n')}\n\n`
    : '';

  return {
    sistema: base(datos),
    usuario: `${contexto}PREGUNTA DEL CLIENTE:\n${pregunta}

Contesta en dos o tres frases. Si ya sabes lo que necesita, dile que lo deje en el formulario y qué opción marcar.

Al final, en una última línea aparte, escribe exactamente:
SERVICIO: <id del servicio del catálogo que mejor le encaja, o nada si aún no está claro>

Y en otra línea:
PREGUNTAS: <hasta dos preguntas cortas que el cliente podría querer hacer ahora, separadas por |>`,
    maximoTokens: 400,
    /*
      0.4: algo por encima del asistente de lectura, que va a 0,2. Aquí no se
      resume un texto fijo sino que se conversa, y a temperatura muy baja el
      agente repite la misma frase hecha una y otra vez, que en una ventana de
      chat se nota enseguida y da sensación de máquina rota. Tampoco más: la
      creatividad, en un contexto comercial, es exactamente el riesgo.
    */
    temperatura: 0.4,
  };
}

/**
 * Las cuatro preguntas con las que arranca la ventana.
 *
 * Escritas a mano y no pedidas al modelo: se ven antes de que nadie escriba
 * nada, así que pagarle a un modelo por generarlas sería gastar en cada visita
 * que abre la ventana y no pregunta. Y son las que de verdad hace un comercio
 * local.
 */
export const PREGUNTAS_DE_ARRANQUE = [
  '¿Qué opciones hay para anunciarse en la web?',
  'Tengo una tienda en Vera, ¿qué me recomiendas?',
  '¿Cómo funciona una cuña en la radio?',
  '¿Qué es el contenido de marca?',
];
