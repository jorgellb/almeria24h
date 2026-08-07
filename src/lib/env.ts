/**
 * Lectura de variables de entorno que funciona en los dos sitios.
 *
 * En Vercel las variables llegan por `process.env`. En `astro dev`, en cambio,
 * el fichero .env se carga en `import.meta.env` y no en `process.env`, así que
 * mirar sólo uno de los dos deja el panel roto en local o en producción.
 */
export function env(name: string): string | undefined {
  /*
    `import.meta.env` sólo existe cuando el código pasa por Vite (Astro).
    En Node a secas —un script de mantenimiento, una prueba— es undefined, y
    leerlo directamente rompía con "Cannot read properties of undefined".
  */
  const meta = (import.meta as { env?: Record<string, string | undefined> }).env;
  const fromImportMeta = meta?.[name];
  if (fromImportMeta) return fromImportMeta;

  if (typeof process !== 'undefined' && process.env) {
    return process.env[name];
  }
  return undefined;
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}
