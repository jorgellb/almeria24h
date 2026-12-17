/**
 * Reenvío del correo de la redacción (Cloudflare Email Routing → Worker).
 *
 * actualidadalmanzora.es no tiene buzones: el correo de la casa vive en
 * grupoactualidadalmanzora.com (OVH) y en el Gmail. Pero la web enseña
 * redaccion@actualidadalmanzora.es, así que todo lo que llega ahí se reenvía,
 * entero, a los tres buzones de abajo (Jorge, 18-dic).
 *
 * Es un Worker y no una regla de reenvío corriente porque una regla de Email
 * Routing sólo admite un destino; para varios hay que llamar a `forward()` una
 * vez por cada uno. Cada destino tiene que estar verificado en la cuenta
 * (Email Routing → Destination addresses): uno sin verificar hace fallar su
 * `forward()`, no los demás.
 *
 * Cómo está montado (cuenta de Cloudflare de Actualidad Almanzora):
 *   · Worker «reenvio-redaccion», este fichero tal cual, sin dominio
 *     workers.dev (no atiende peticiones web).
 *   · Zona actualidadalmanzora.es → Email Routing activado (MX route1-3 de
 *     Cloudflare, SPF `include:_spf.mx.cloudflare.net`, DKIM cf2024-1).
 *   · Regla: «redaccion@actualidadalmanzora.es» → enviar al Worker.
 *
 * Para cambiar los destinos: editar DESTINOS, volver a subir el Worker y
 * verificar en la cuenta cualquier dirección nueva.
 */

const DESTINOS = [
  'publicidad@grupoactualidadalmanzora.com',
  'redaccion@grupoactualidadalmanzora.com',
  'actualidadalmanzora@gmail.com',
];

export default {
  async email(mensaje) {
    const resultados = await Promise.allSettled(DESTINOS.map((destino) => mensaje.forward(destino)));
    const fallos = resultados.flatMap((r, i) =>
      r.status === 'rejected' ? [`${DESTINOS[i]}: ${r.reason?.message ?? r.reason}`] : []
    );
    if (fallos.length > 0) {
      console.error(`[reenvío] de ${mensaje.from}: no llegó a ${fallos.join(' | ')}`);
    }
    // Si no ha llegado a nadie, mejor que quien escribe reciba el rebote que
    // creer que su correo está leído.
    if (fallos.length === DESTINOS.length) {
      mensaje.setReject('No se ha podido entregar el mensaje. Escríbenos desde el formulario de la web.');
    }
  },
};
