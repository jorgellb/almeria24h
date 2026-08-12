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

/**
 * Igual, pero para secretos, y con dos diferencias que importan.
 *
 * Manda `process.env`. Cuando una variable existe al construir, Astro la deja
 * incrustada en el paquete, y a partir de ahí el valor viaja congelado: cambiar
 * la contraseña en el panel del servidor no serviría de nada hasta reconstruir.
 * Leyendo primero el entorno de ejecución, lo que se aplica es siempre lo que
 * hay puesto ahora.
 *
 * Y se limpia el valor. Los paneles que aceptan variables pegadas en bloque
 * —Coolify entre ellos— se quedan con las comillas si uno escribe CLAVE="algo",
 * y con el salto de línea o el espacio si se copia de un correo. El resultado
 * es una contraseña que uno jura haber puesto bien y que no entra nunca.
 */
export function envSecreto(name: string): string | undefined {
  const deProceso =
    typeof process !== 'undefined' && process.env ? process.env[name] : undefined;

  const meta = (import.meta as { env?: Record<string, string | undefined> }).env;
  const bruto = deProceso ?? meta?.[name];
  if (typeof bruto !== 'string') return undefined;

  const limpio = bruto.trim();
  const entrecomillado =
    limpio.length >= 2 &&
    ((limpio.startsWith('"') && limpio.endsWith('"')) ||
      (limpio.startsWith("'") && limpio.endsWith("'")));

  return entrecomillado ? limpio.slice(1, -1) : limpio;
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}
