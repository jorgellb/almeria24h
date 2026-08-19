import type { APIRoute } from 'astro';
import { requireRol } from '../../../lib/adminAuth';
import { clearSlot, ensureSchema, readSlots, updateSlot, type SlotUpdate } from '../../../lib/db';
import {
  MAX_ROTATION_MS,
  MIN_ROTATION_MS,
  isKnownSlotId,
  youtubeId,
  type AdMedia,
  type AdMediaType,
} from '../../../data/ads';

export const prerender = false;

const TIPOS: AdMediaType[] = ['image', 'video', 'youtube'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Lectura para el panel: sin caché, para ver siempre el estado real. */
export const GET: APIRoute = async (context) => {
  const denied = await requireRol(context, 'admin');
  if (denied) return denied;

  try {
    await ensureSchema();
    return json({ slots: await readSlots({ frescos: true }) });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};

export const PUT: APIRoute = async (context) => {
  const denied = await requireRol(context, 'admin');
  if (denied) return denied;

  let body: { id?: string; patch?: Record<string, unknown> };
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  if (!body.id || typeof body.id !== 'string') {
    return json({ error: 'Falta el identificador del hueco' }, 400);
  }

  // Antes de abrir conexión: un id inventado no debe llegar a la base.
  if (!isKnownSlotId(body.id)) {
    return json({ error: `Hueco desconocido: ${body.id}` }, 404);
  }

  let patch: SlotUpdate;
  try {
    patch = sanitize(body.patch ?? {});
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }

  try {
    await ensureSchema();
    await updateSlot(body.id, patch);
    return json({ ok: true });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};

export const DELETE: APIRoute = async (context) => {
  const denied = await requireRol(context, 'admin');
  if (denied) return denied;

  const id = new URL(context.request.url).searchParams.get('id');
  if (!id) return json({ error: 'Falta el identificador del hueco' }, 400);
  if (!isKnownSlotId(id)) return json({ error: `Hueco desconocido: ${id}` }, 404);

  try {
    await clearSlot(id);
    return json({ ok: true });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};

/**
 * Valida lo que llega del panel antes de tocar la base.
 *
 * Se comprueba aquí y no sólo en el navegador porque la API es alcanzable
 * directamente: la validación del formulario no protege nada por sí sola.
 */
function sanitize(input: Record<string, unknown>): SlotUpdate {
  const patch: SlotUpdate = {};

  if ('advertiser' in input) {
    patch.advertiser = texto(input.advertiser, 120);
  }

  if ('href' in input) {
    const href = texto(input.href, 500);
    /*
      SE ADMITEN TAMBIÉN LAS RUTAS DEL PROPIO SITIO.

      Antes se exigía http(s) y eso dejaba fuera lo que más falta hacía: un
      banner que lleve a una página de la casa —`/marau-9-aniversario`— no se
      podía ni guardar. Se escribe en relativo a propósito, para que siga
      valiendo el día que el portal cambie de dominio.

      Lo que se sigue rechazando es cualquier otro esquema: `javascript:`,
      `data:` y compañía no pintan nada en un banner y son la vía clásica para
      colar código en una página ajena.
    */
    if (href && !/^https?:\/\//i.test(href) && !/^\/(?!\/)/.test(href)) {
      throw new Error('El enlace debe empezar por http://, https:// o por «/» si es de este periódico');
    }
    patch.href = href;
  }

  if ('destino' in input) {
    const d = String(input.destino ?? 'auto');
    if (d !== 'auto' && d !== 'misma' && d !== 'nueva') {
      throw new Error('Destino del enlace no reconocido');
    }
    patch.destino = d;
  }

  if ('html' in input) {
    patch.html = texto(input.html, 4000);
  }

  if ('active' in input) {
    patch.active = Boolean(input.active);
  }

  if ('formato' in input) {
    const formato = String(input.formato ?? '');
    if (formato !== 'ancho' && formato !== 'pequeno') {
      throw new Error('Formato no válido: debe ser "ancho" o "pequeno"');
    }
    patch.formato = formato;
  }

  if ('rotationMs' in input) {
    if (input.rotationMs === null || input.rotationMs === '') {
      patch.rotationMs = null;
    } else {
      const ms = Number(input.rotationMs);
      if (!Number.isFinite(ms)) throw new Error('La velocidad debe ser un número');
      patch.rotationMs = Math.min(MAX_ROTATION_MS, Math.max(MIN_ROTATION_MS, Math.round(ms)));
    }
  }

  if ('media' in input) {
    if (!Array.isArray(input.media)) throw new Error('Las piezas deben ser una lista');
    if (input.media.length > 10) throw new Error('Máximo 10 piezas por hueco');

    patch.media = input.media.map((raw, index) => {
      const item = raw as Record<string, unknown>;
      const type = String(item.type ?? '') as AdMediaType;
      if (!TIPOS.includes(type)) {
        throw new Error(`Pieza ${index + 1}: tipo no válido`);
      }

      const url = texto(item.url, 500);
      if (!url) throw new Error(`Pieza ${index + 1}: falta la URL`);

      if (type === 'youtube') {
        const id = youtubeId(url);
        if (!id) throw new Error(`Pieza ${index + 1}: no se reconoce el vídeo de YouTube`);
        // Se guarda ya normalizado a ID, para no depender del formato pegado.
        return { type, url: id } satisfies AdMedia;
      }

      if (!/^(https?:\/\/|\/)/i.test(url)) {
        throw new Error(`Pieza ${index + 1}: la URL debe ser absoluta o empezar por /`);
      }

      const media: AdMedia = { type, url };
      const poster = texto(item.poster, 500);
      if (poster) media.poster = poster;
      return media;
    });
  }

  return patch;
}

function texto(value: unknown, max: number): string | null {
  if (value === null || value === undefined) return null;
  const clean = String(value).trim().slice(0, max);
  return clean.length > 0 ? clean : null;
}
