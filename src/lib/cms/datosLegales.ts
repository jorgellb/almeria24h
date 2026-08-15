import { leerAjustes } from './ajustes';
import { AJUSTES_POR_DEFECTO } from './ajustesTipos';
import { TITULAR, DOMINIO, DOMICILIO_COMPLETO, ULTIMA_REVISION, DIRECTOR } from '../../data/legal';

/**
 * Los datos registrales que citan las tres páginas legales, con lo del panel
 * por delante y lo del código por detrás.
 *
 * Estaban sólo en `data/legal.ts`, de modo que un cambio de domicilio social o
 * de razón social —cosas que pasan y que la LSSI obliga a tener al día—
 * necesitaba tocar el código y desplegar.
 *
 * Devuelve los MISMOS NOMBRES que exportaba el fichero de datos a propósito:
 * así las páginas cambian una línea, la del import, y sus veinte usos siguen
 * escritos igual. Cuanto menos se toque un documento legal, mejor.
 *
 * Si la base no responde, se devuelven los del código: una página legal sin
 * NIF sería peor que una con el NIF de ayer.
 */
export async function datosLegales() {
  let ajustes = AJUSTES_POR_DEFECTO;
  try {
    ajustes = await leerAjustes();
  } catch (error) {
    console.error('[legal] No se pudieron leer los ajustes:', (error as Error).message);
  }

  return {
    TITULAR: {
      ...TITULAR,
      razonSocial: ajustes.titularRazonSocial || TITULAR.razonSocial,
      nif: ajustes.titularNif || TITULAR.nif,
    },
    /* El domicilio va en una sola línea en el panel: escribirlo partido en
       calle, localidad y provincia obligaba a cinco casillas para un dato que
       se copia entero del registro. */
    DOMICILIO_COMPLETO: ajustes.titularDomicilio || DOMICILIO_COMPLETO,
    /* El dominio y el nombre comercial siguen en el código: cambiarlos no es
       actualizar un dato, es otra web. */
    DOMINIO,
    DIRECTOR: ajustes.director || DIRECTOR,
    ULTIMA_REVISION: ajustes.legalRevision || ULTIMA_REVISION,
  };
}
