import type { APIRoute } from 'astro';
import { consumir, origenDe } from '../../lib/limitador';
import { CAMPO_FICHA, comprobarFicha, RECHAZO } from '../../lib/turnstile';
import { guardarContacto } from '../../lib/cms/contactos';
import { guardarContactoWP } from '../../lib/wordpress/contacto';
import { gestorActivo } from '../../lib/wordpress/gestor';
import { esPresupuesto, esServicio, INTENCIONES } from '../../lib/comercial/servicios';
import { CuerpoDemasiadoGrande, leerJSON, respuestaDemasiadoGrande, TOPE_FORMULARIO } from '../../lib/cuerpo';
import { appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { envSecreto } from '../../lib/env';

export const prerender = false;

/**
 * Entrada de contactos desde /contacto.
 *
 * Es el único endpoint público del diario que ESCRIBE en la base, así que se
 * trata con más cuidado que los que sólo leen: todo lo que llega se acota, se
 * valida contra listas cerradas y se guarda recortado.
 *
 * La defensa es de tres capas, y ninguna sobra:
 *
 *   1. LÍMITE POR ORIGEN. Tres al minuto. Un formulario de contacto legítimo
 *      no se envía más veces; un script sí.
 *   2. SEÑUELO. Un campo que el navegador no enseña. Quien lo rellena es un
 *      robot que completa todo lo que encuentra. Se responde OK y no se guarda:
 *      contestar con un error le diría exactamente qué corregir.
 *   3. TOPES DE LONGITUD. Se recorta en vez de rechazar. Un mensaje de tres mil
 *      caracteres es un cliente que se ha explayado, no un ataque, y perderlo
 *      por pasarse de largo sería perder justo al que más interés tiene.
 *
 * No hay captcha a propósito: son un servicio externo, chocan con la política
 * de contenido del diario y cobran su peaje en conversión —cada obstáculo entre
 * el cliente y el envío cuesta contactos—. Para el volumen de un medio comarcal,
 * límite y señuelo bastan.
 */

/** Tres al minuto por origen. */
const LIMITE = { maximo: 3, ventanaS: 60 };

const TOPES = {
  nombre: 120,
  email: 160,
  telefono: 30,
  empresa: 140,
  mensaje: 3000,
  origen: 200,
} as const;

const INTENCIONES_VALIDAS = new Set(INTENCIONES.map((i) => i.id));

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const texto = (valor: unknown, tope: number): string =>
  typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').slice(0, tope) : '';

/** El mensaje conserva sus saltos de línea: es lo único que se lee entero. */
const parrafo = (valor: unknown, tope: number): string =>
  typeof valor === 'string' ? valor.trim().slice(0, tope) : '';

/*
  Fichero de rescate: en el volumen de las fotos reducidas (FOTOS_DIR), que sobrevive a
  los despliegues. La poda de fotos solo toca los .webp y /foto/ solo sirve esos.
*/
const FICHERO_RESCATE = 'contactos-sin-guardar.jsonl';

async function guardarRescate(contacto: unknown): Promise<void> {
  const carpeta = envSecreto('FOTOS_DIR') || tmpdir();
  await appendFile(join(carpeta, FICHERO_RESCATE), JSON.stringify({ cuando: new Date().toISOString(), contacto }) + '\n', {
    mode: 0o600,
  });
}

export const POST: APIRoute = async ({ request }) => {
  const cupo = consumir(`contacto:${origenDe(request.headers)}`, LIMITE);
  if (!cupo.permitido) {
    return new Response(
      JSON.stringify({ error: 'Has enviado varios seguidos. Espera un momento.' }),
      {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': String(cupo.esperaS) },
      }
    );
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await leerJSON<Record<string, unknown>>(request, TOPE_FORMULARIO);
  } catch (error) {
    if (error instanceof CuerpoDemasiadoGrande) return respuestaDemasiadoGrande();
    return json({ error: 'Petición mal formada.' }, 400);
  }

  /*
    El señuelo. Se responde como si hubiera ido bien: un robot que recibe un
    error sabe que lo han pillado y prueba otra cosa; uno que recibe un OK se
    marcha convencido y no vuelve.
  */
  if (texto(cuerpo.web, 50)) {
    return json({ ok: true });
  }

  const intencion = String(cuerpo.intencion ?? '');
  if (!INTENCIONES_VALIDAS.has(intencion as never)) {
    return json({ error: 'Falta indicar de qué se trata.' }, 400);
  }

  const nombre = texto(cuerpo.nombre, TOPES.nombre);
  const email = texto(cuerpo.email, TOPES.email).toLowerCase();
  const mensaje = parrafo(cuerpo.mensaje, TOPES.mensaje);

  if (nombre.length < 2) return json({ error: 'Dinos cómo te llamas.' }, 400);

  /*
    Comprobación de forma, no de existencia. Verificar de verdad un correo
    exige mandarle algo, y aquí lo que se evita es el dedazo —una arroba que
    falta, un dominio a medias—, que es lo que deja una respuesta imposible de
    entregar.
  */
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
    return json({ error: 'Ese correo no parece válido. Sin él no podemos contestarte.' }, 400);
  }

  if (mensaje.length < 10) {
    return json({ error: 'Cuéntanos un poco más, aunque sean dos líneas.' }, 400);
  }

  /* Servicio y presupuesto sólo tienen sentido para quien viene a comprar, y
     se comprueban contra el catálogo: lo que no esté en él no se guarda. */
  const servicioBruto = texto(cuerpo.servicio, 60);
  const presupuestoBruto = texto(cuerpo.presupuesto, 40);
  const comercial = intencion === 'anunciarse';

  const servicio = comercial && esServicio(servicioBruto) ? servicioBruto : null;
  const presupuesto = comercial && esPresupuesto(presupuestoBruto) ? presupuestoBruto : null;

  const contacto = {
    intencion,
    nombre,
    email,
    telefono: texto(cuerpo.telefono, TOPES.telefono) || null,
    empresa: texto(cuerpo.empresa, TOPES.empresa) || null,
    servicio,
    presupuesto,
    mensaje,
    origen: texto(cuerpo.origen, TOPES.origen) || null,
  };

  /*
    La comprobación anti-robots, lo último antes de guardar: el límite y el
    señuelo ya han echado a los torpes sin gastar una consulta a Cloudflare.
  */
  if (!(await comprobarFicha(cuerpo[CAMPO_FICHA], 'contacto', origenDe(request.headers)))) {
    return json({ error: RECHAZO }, 403);
  }

  try {
    // Con el gestor de WordPress, el mensaje va a su apartado «Mensajes»; si no, a PostgreSQL.
    const guardar = gestorActivo() ? guardarContactoWP : guardarContacto;
    const id = await guardar(contacto);

    /*
      Al registro del servidor además de a la base. Es lo que permite ver que
      han entrado contactos sin abrir el panel, y deja rastro aunque alguien
      borre la fila. Sin el mensaje ni el correo: son del cliente y no tienen por
      qué quedar copiados en los registros del contenedor (auditoría del 18-dic,
      hallazgo 17).
    */
    console.info(`[contacto] #${id} · ${intencion}${servicio ? ` · ${servicio}` : ''}`);

    return json({ ok: true, id });
  } catch (error) {
    /*
      Si la base falla, el cliente NO se queda sin vía: se le dice que escriba al
      correo y el contacto se guarda entero en un fichero de rescate, que es la
      única copia que va a existir. Perder un contacto comercial en silencio es lo
      peor que puede hacer esta página. Al registro del contenedor va solo el
      aviso: los datos del cliente no tienen por qué quedar copiados ahí
      (auditoría del 18-dic, hallazgo 17). Solo si tampoco se puede escribir el
      fichero se vuelca al registro, como último recurso.
    */
    const motivo = (error as Error).message;
    try {
      await guardarRescate(contacto);
      console.error(`[contacto] NO SE PUDO GUARDAR (${motivo}); copia en ${FICHERO_RESCATE} del volumen de fotos`);
    } catch (fallo) {
      console.error(
        `[contacto] NO SE PUDO GUARDAR (${motivo}) ni copiar al rescate (${(fallo as Error).message}). Contenido: ` +
          JSON.stringify(contacto)
      );
    }
    return json(
      {
        error:
          'No hemos podido registrar tu mensaje. Escríbenos directamente al correo de la redacción y lo atendemos igual.',
      },
      503
    );
  }
};
