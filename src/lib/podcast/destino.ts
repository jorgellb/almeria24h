/*
  Adónde puede mandar www la descarga de un informativo: solo a la del propio
  gestor. Una dirección cambiada en la base (o un campo mal puesto) no puede
  convertir www en un redireccionador hacia cualquier sitio (auditoría del
  18-dic, hallazgo 24).

  Sin importaciones a propósito: lo leen la ruta de descarga y las pruebas.
*/

const HOSTS_DE_AUDIO = new Set(['cms.actualidadalmanzora.es']);
const ESQUEMAS_WEB = new Set(['http:', 'https:']);

/** Si `direccion` es la del gestor configurado (`gestor`, origen exacto) o la del cms por https. */
export function destinoDeAudioPropio(direccion: string, gestor: string | undefined): boolean {
  try {
    const url = new URL(direccion);
    // Un origen opaco («null»: file:, data:…) nunca vale, aunque el del gestor también lo sea.
    if (!ESQUEMAS_WEB.has(url.protocol)) return false;
    if (gestor) {
      // El gestor configurado vale tal cual, con su esquema y su puerto (en las pruebas va por http).
      const delGestor = new URL(gestor);
      if (ESQUEMAS_WEB.has(delGestor.protocol) && url.origin === delGestor.origin) return true;
    }
    return url.protocol === 'https:' && HOSTS_DE_AUDIO.has(url.host);
  } catch {
    return false;
  }
}
