import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import {
  listarMedios,
  subirMedio,
  borrarMedio,
  guardarAlt,
  contarUsos,
  topeDe,
} from '../../../lib/cms/medios';

export const prerender = false;

/**
 * Archivo de medios del panel.
 *
 * GET     lista, con búsqueda, filtro por clase y paginación
 * POST    sube uno o varios ficheros
 * PATCH   guarda el texto alternativo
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
    if (ruta) return json({ usos: await contarUsos(ruta) });

    return json(
      await listarMedios({
        busqueda: p.get('q') ?? '',
        clase: p.get('clase') ?? '',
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
      Se sube lo que se pueda y se informa de lo que no. Con una tanda de veinte
      fotos, que una sea de 60 MB no puede tirar abajo las diecinueve buenas.
    */
    const subidos = [];
    const fallos: { nombre: string; motivo: string }[] = [];

    for (const fichero of ficheros) {
      try {
        const tope = topeDe(fichero.name);
        if (fichero.size > tope) {
          throw new Error(`pasa de ${Math.round(tope / 1048576)} MB`);
        }
        const datos = Buffer.from(await fichero.arrayBuffer());
        subidos.push(await subirMedio({ nombre: fichero.name, datos }));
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
    const { ruta, alt } = await context.request.json();
    if (typeof ruta !== 'string' || !ruta) return json({ error: 'Falta la ruta.' }, 400);

    await guardarAlt(ruta, typeof alt === 'string' ? alt : '');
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

    await borrarMedio(ruta, forzar === true);
    return json({ ok: true });
  } catch (error) {
    // 409 y no 500: no es un fallo del servidor, es que el fichero está en uso.
    return json({ error: (error as Error).message }, 409);
  }
};
