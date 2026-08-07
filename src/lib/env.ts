/**
 * Lectura de variables de entorno que funciona en los dos sitios.
 *
 * En Vercel las variables llegan por `process.env`. En `astro dev`, en cambio,
 * el fichero .env se carga en `import.meta.env` y no en `process.env`, así que
 * mirar sólo uno de los dos deja el panel roto en local o en producción.
 */
export function env(name: string): string | undefined {
  const fromImportMeta = (import.meta.env as Record<string, string | undefined>)[name];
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
