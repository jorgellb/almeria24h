import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { quienEdita } from '../../../lib/quienEdita';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import {
  listarMedios,
  subirMedio,
  borrarMedio,
  guardarAlt,
  guardarFoco,
  guardarMetadatos,
  huellasConocidas,
  reemplazarMedio,
  sinMedir,
  cuantasSinMedir,
  guardarMedidas,
  contarUsos,
  usosDe,
  listarPapelera,
  restaurarDePapelera,
  vaciarCaducados,
  guardarCredito,
  licenciasEnRiesgo,
  topeDe,
  type Metadatos,
} from '../../../lib/cms/medios';

export const prerender = false;

/**
 * Archivo de medios del panel.
 *
 * GET     lista, con búsqueda, filtro por clase y color, y paginación
 *          ?huellas=1 devuelve sólo las huellas, para detectar duplicados
 * POST    sube uno o varios ficheros, ya procesados en el navegador
 * PATCH   guarda el texto alternativo o el punto de interés
 * DELETE  borra, avisando antes si el fichero está publicado en algún sitio
 */

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const p = context.url.searchParams;

  try {
    await ensureCmsSchema();

    /*
      El uso sólo se calcula cuando se pregunta por UN fichero. Para la rejilla
      serían tantas consultas como miniaturas, y cada una recorre las mil
      quinientas entradas buscando la ruta dentro del cuerpo.
    */
    const ruta = p.get('usos');
    if (ruta) {
      /* Se devuelven las entradas, no sólo cuántas: un número deja igual de
         parado al que va a borrar la foto. El recuento va también, para que la
         ficha no tenga que contarlas. */
      const usos = await usosDe(ruta);
      return json({ usos: usos.length, entradas: usos });
    }

    /*
      Las huellas van aparte y no dentro del listado: el panel las pide UNA vez
      al abrirse y las compara en el navegador contra cada foto de la tanda. Ver
      `huellasConocidas` sobre por qué la comparación no puede ir en la base.
    */
    /*
      La papelera. Se aprovecha la visita para tirar lo caducado: este proyecto
      no tiene tareas programadas, y con limpiar cuando alguien pasa por aquí
      basta —lo caducado no molesta a nadie mientras espera—.
    */
    /* Licencias vencidas o a punto, CON las noticias en las que están. */
    if (p.get('licencias')) {
      return json({ licencias: await licenciasEnRiesgo(Number(p.get('licencias')) || 30) });
    }

    if (p.get('papelera')) {
      await vaciarCaducados().catch(() => 0);
      return json({ papelera: await listarPapelera() });
    }

    /* Qué falta por medir, y cuánto. Lo usa el relleno del archivo. */
    if (p.get('cuantasSinMedir')) return json(await cuantasSinMedir());
    if (p.get('sinMedir')) {
      return json({ medios: await sinMedir(Math.min(500, Number(p.get('sinMedir')) || 200)) });
    }

    if (p.get('huellas')) {
      return new Response(JSON.stringify({ huellas: await huellasConocidas() }), {
        headers: {
          'Content-Type': 'application/json',
          /* Medio minuto: lo justo para que una tanda de veinte fotos no la
             pida veinte veces, y poco para que un duplicado recién subido se
             detecte en la siguiente. */
          'Cache-Control': 'private, max-age=30',
        },
      });
    }

    return json(
      await listarMedios({
        busqueda: p.get('q') ?? '',
        clase: p.get('clase') ?? '',
        color: p.get('color') ?? '',
        pagina: Math.max(1, Number(p.get('pagina') ?? 1) || 1),
        porPagina: Math.min(96, Math.max(12, Number(p.get('porPagina') ?? 48) || 48)),
      })
    );
  } catch (error) {
    console.error('[api/medios]', (error as Error).message);
    return json({ error: (error as Error).message }, 500);
  }
};

export const POST: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  try {
    await ensureCmsSchema();

    const formulario = await context.request.formData();
    const ficheros = formulario.getAll('archivo').filter((f): f is File => f instanceof File);

    if (ficheros.length === 0) return json({ error: 'No llegó ningún fichero.' }, 400);

    /*
      Sustituir una foto en su sitio, en vez de subir una nueva.

      Es lo que usa el tapado de caras: la versión tapada tiene que ocupar la
      dirección de la original, porque dejar las dos publicadas no protege a
      nadie. Va por el mismo endpoint y no por uno aparte para que la comprobación
      de sesión, el tope de tamaño y la lista de extensiones sean exactamente las
      mismas: dos caminos para escribir en el volumen son dos sitios donde
      olvidarse de una de esas tres cosas.
    */
    const reemplazar = formulario.get('reemplazar');
    if (typeof reemplazar === 'string' && reemplazar) {
      if (ficheros.length !== 1) {
        return json({ error: 'Al sustituir sólo puede llegar un fichero.' }, 400);
      }
      try {
        const datos = Buffer.from(await ficheros[0].arrayBuffer());
        const medio = await reemplazarMedio(reemplazar, datos);
        return json({ subidos: [medio], fallos: [], reemplazado: true });
      } catch (error) {
        return json({ error: (error as Error).message }, 400);
      }
    }

    /*
      Lo que el navegador midió, en el mismo orden que los ficheros.

      Va como campo aparte y no dentro del nombre o del propio fichero porque
      son datos DERIVADOS: si faltan —una subida desde un navegador viejo, o un
      formato que la tubería no sabe abrir— el fichero se sube igual y se queda
      sin medir. Que la medición sea opcional es lo que impide que una función
      nueva rompa lo que ya funcionaba.
    */
    const medidas = formulario.getAll('meta').map((valor) => {
      try {
        return JSON.parse(String(valor)) as Metadatos;
      } catch {
        return null;
      }
    });

    /*
      Se sube lo que se pueda y se informa de lo que no. Con una tanda de veinte
      fotos, que una sea de 60 MB no puede tirar abajo las diecinueve buenas.
    */
    const subidos = [];
    const fallos: { nombre: string; motivo: string }[] = [];

    for (const [indice, fichero] of ficheros.entries()) {
      try {
        const tope = topeDe(fichero.name);
        if (fichero.size > tope) {
          throw new Error(`pasa de ${Math.round(tope / 1048576)} MB`);
        }
        const datos = Buffer.from(await fichero.arrayBuffer());
        const medio = await subirMedio({ nombre: fichero.name, datos });

        /*
          Los metadatos se guardan DESPUÉS de que el fichero esté en disco y con
          la ruta que le tocó, que no es la que el cliente creía: si el nombre
          estaba ocupado, `subirMedio` le añade un sufijo. Guardarlos con la ruta
          adivinada por el cliente los ataría al fichero equivocado.
        */
        const medida = medidas[indice];
        if (medida) {
          await guardarMetadatos(medio.ruta, medida).catch((error) =>
            /* Que falle la medición no invalida la subida: el fichero ya está. */
            console.warn('[api/medios] No se pudieron guardar los metadatos:', (error as Error).message)
          );
          Object.assign(medio, {
            huella: medida.huella ?? null,
            colorHex: medida.colorHex ?? null,
            colorFamilia: medida.colorFamilia ?? null,
            ancho: medida.ancho ?? null,
            alto: medida.alto ?? null,
            teniaExif: medida.teniaExif ?? null,
            teniaGps: medida.teniaGps ?? null,
          });
        }

        subidos.push(medio);
      } catch (error) {
        fallos.push({ nombre: fichero.name, motivo: (error as Error).message });
      }
    }

    return json({ subidos, fallos }, fallos.length && !subidos.length ? 400 : 200);
  } catch (error) {
    console.error('[api/medios] subida:', (error as Error).message);
    return json({ error: 'No se pudo subir.' }, 500);
  }
};

export const PATCH: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  try {
    await ensureCmsSchema();
    const cuerpo = await context.request.json();

    /* Crédito y condiciones de uso. Van solos por lo mismo que el foco: se
       rellenan en otro momento que el texto alternativo. */
    if (cuerpo?.credito !== undefined || cuerpo?.licencia !== undefined) {
      if (typeof cuerpo.ruta !== 'string' || !cuerpo.ruta) {
        return json({ error: 'Falta la ruta.' }, 400);
      }
      await guardarCredito(cuerpo.ruta, {
        credito: typeof cuerpo.credito === 'string' ? cuerpo.credito : null,
        licencia: typeof cuerpo.licencia === 'string' ? cuerpo.licencia : null,
        licenciaCaduca: typeof cuerpo.licenciaCaduca === 'string' ? cuerpo.licenciaCaduca : null,
      });
      return json({ ok: true });
    }

    /* Devolver algo de la papelera a su sitio. */
    if (typeof cuerpo?.restaurar === 'string' && cuerpo.restaurar) {
      const devuelto = await restaurarDePapelera(cuerpo.restaurar);
      return json({ ok: true, ruta: devuelto });
    }

    /*
      Medidas en tanda, del relleno del archivo. Va por PATCH y no por POST
      porque no sube ningún fichero: sólo anota lo que el navegador ha calculado
      de los que ya están en el volumen.
    */
    if (Array.isArray(cuerpo?.medidas)) {
      const guardadas = await guardarMedidas(cuerpo.medidas);
      return json({ ok: true, guardadas });
    }

    const { ruta, alt, foco } = cuerpo;
    if (typeof ruta !== 'string' || !ruta) return json({ error: 'Falta la ruta.' }, 400);

    /*
      El punto de interés se manda solo, sin el alt, y al revés: son dos campos
      que se editan en momentos distintos —uno al escribir, otro al encuadrar— y
      mandar los dos juntos haría que guardar el encuadre borrase el texto
      alternativo que otro acabara de escribir.
    */
    if (foco !== undefined) {
      if (foco === null) await guardarFoco(ruta, null);
      else if (typeof foco?.x === 'number' && typeof foco?.y === 'number') {
        await guardarFoco(ruta, { x: foco.x, y: foco.y });
      } else return json({ error: 'El punto de interés necesita x e y.' }, 400);
    }

    if (typeof alt === 'string') await guardarAlt(ruta, alt);

    return json({ ok: true });
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  try {
    await ensureCmsSchema();
    const { ruta, forzar } = await context.request.json();
    if (typeof ruta !== 'string' || !ruta) return json({ error: 'Falta la ruta.' }, 400);

    /* Se apunta quién lo apartó: en la papelera de una redacción con varias
       personas, «lo borró alguien» no sirve para decidir si se restaura. */
    await borrarMedio(ruta, forzar === true, await quienEdita(context));
    return json({ ok: true });
  } catch (error) {
    // 409 y no 500: no es un fallo del servidor, es que el fichero está en uso.
    return json({ error: (error as Error).message }, 409);
  }
};
