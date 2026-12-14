import { readFileSync } from 'node:fs';
import pg from 'pg';
import { env } from './env';
import { wordpress } from './wordpress/cliente';
import { anunciosWP } from './wordpress/portal';
import { ALL_SLOTS, type AdMedia, type AdSlot, type FormatoCentral , type DestinoEnlace } from '../data/ads';

/**
 * Acceso a la base de datos.
 *
 * Sirve para los dos escenarios: una base remota con TLS verificado y una en la
 * misma máquina o red que el portal, sin TLS. Hoy es la segunda —Postgres
 * propio—, pero el primer camino se mantiene: es el que hace falta el día que
 * la base vuelva a estar fuera, y quitarlo obligaría a reescribirlo con prisa.
 *
 * PARA LA BASE PROPIA HAY QUE PEDIR CONEXIÓN EN CLARO con `?sslmode=disable` en
 * DATABASE_URL. Sin eso, esto exige un certificado de CA y no conecta: es
 * deliberado —ver `sslConfig`—, porque caer en una conexión sin verificar
 * cuando falta el certificado es lo que convierte un despiste en tráfico en
 * claro por internet sin que nadie se entere.
 *
 * El pool es pequeño a propósito. Viene de cuando esto corría en funciones
 * serverless, donde cada instancia abría su conexión contra un plan gratuito con
 * pocas plazas. Con un contenedor de proceso largo ya no hace falta ser tan
 * estricto, pero tampoco molesta: la lectura pública se cachea, así que la base
 * recibe como mucho una consulta por minuto aunque haya miles de visitas.
 */

let pool: pg.Pool | null = null;

/**
 * ¿Pide la cadena de conexión que no se use TLS?
 *
 * Se mira `sslmode=disable`, que es la forma estándar de Postgres y viaja
 * dentro de la propia DATABASE_URL, en vez de inventar otra variable que haya
 * que recordar poner en el sitio correcto.
 */
function sslDesactivado(raw: string): boolean {
  try {
    return new URL(raw).searchParams.get('sslmode') === 'disable';
  } catch {
    return /[?&]sslmode=disable\b/.test(raw);
  }
}

function sslConfig(raw: string): pg.ConnectionConfig['ssl'] {
  /*
    Conexión en claro, pedida explícitamente. Es lo correcto cuando la base vive
    en la misma red de Docker que el portal: el tráfico no sale de la máquina y
    el servidor no tiene TLS levantado, así que exigirlo sólo impide conectar.
  */
  if (sslDesactivado(raw)) return false;

  const inline = env('PGSSLROOTCERT_PEM');
  if (inline) return { ca: inline, rejectUnauthorized: true };

  const path = env('PGSSLROOTCERT');
  if (path) {
    try {
      return { ca: readFileSync(path, 'utf8'), rejectUnauthorized: true };
    } catch {
      // Si el fichero no está (p. ej. en el bundle de la función), se avisa.
      console.warn(`[db] No se pudo leer el certificado en ${path}`);
    }
  }

  /*
    Sin CA no se puede verificar, y aquí se falla en vez de conectar a ciegas.
    No hay término medio a propósito: caer en una conexión sin verificar porque
    «no había certificado» es lo que convierte un despiste de configuración en
    tráfico en claro por internet sin que nadie se entere. Si de verdad no
    quieres TLS, se pide con sslmode=disable y queda escrito en la cadena.
  */
  throw new Error(
    '[db] Falta el certificado de la CA. Define PGSSLROOTCERT_PEM (contenido) o ' +
      'PGSSLROOTCERT (ruta), o pide conexión en claro con ?sslmode=disable en DATABASE_URL.'
  );
}

/**
 * Quita `sslmode` de la cadena de conexión.
 *
 * Muchos proveedores gestionados la entregan con `?sslmode=require`, y `pg` lo
 * interpreta creando su propia configuración TLS que sustituye a la que pasamos
 * aparte. El efecto es que el certificado de la CA se ignora y la conexión falla
 * con "self-signed certificate in certificate chain". Al quitarlo, manda el
 * objeto `ssl` explícito y la verificación funciona.
 */
function normalizeConnectionString(raw: string): string {
  try {
    const url = new URL(raw);
    url.searchParams.delete('sslmode');
    return url.toString();
  } catch {
    return raw;
  }
}

export function getPool(): pg.Pool {
  if (pool) return pool;

  const connectionString = env('DATABASE_URL');
  if (!connectionString) throw new Error('[db] Falta DATABASE_URL');

  pool = new pg.Pool({
    // El orden importa: sslConfig lee `sslmode` de la cadena y normalize lo
    // borra, así que se decide antes de limpiarla.
    ssl: sslConfig(connectionString),
    connectionString: normalizeConnectionString(connectionString),
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on('error', (error) => console.error('[db] Error en el pool:', error.message));
  return pool;
}

/** Fila tal y como se guarda. */
interface AdSlotRow {
  id: string;
  advertiser: string | null;
  href: string | null;
  media: AdMedia[];
  rotation_ms: number | null;
  html: string | null;
  active: boolean;
  formato: FormatoCentral | null;
  destino: DestinoEnlace | null;
}

/**
 * Crea la tabla si no existe y siembra los 14 huecos.
 * Es idempotente: se puede llamar en cada arranque sin efectos.
 *
 * Se hace UNA VEZ POR PROCESO. Son cinco consultas —crear, dos alter, sembrar y
 * la lectura—, y se llamaban enteras en cada petición de /api/ads.json, o sea
 * en cada página que abría un lector. Ninguna cambiaba nada a partir de la
 * segunda vez; sólo ocupaban las dos conexiones del pool.
 */
let esquemaListo = false;

export async function ensureSchema(): Promise<void> {
  if (wordpress) return;
  if (esquemaListo) return;

  const client = await getPool().connect();
  try {
    await client.query(`
      create table if not exists ad_slots (
        id          text primary key,
        advertiser  text,
        href        text,
        media       jsonb       not null default '[]'::jsonb,
        rotation_ms integer,
        html        text,
        active      boolean     not null default true,
        updated_at  timestamptz not null default now()
      )
    `);

    /*
      El carril central llegó después de que la tabla ya estuviera en uso, así
      que la columna se añade aparte. `if not exists` la hace repetible y no
      toca las campañas que ya haya cargadas.
    */
    await client.query(`alter table ad_slots add column if not exists formato text`);

    /*
      Dónde se abre el enlace del banner. Se añade aparte por lo mismo que
      `formato`: la tabla ya estaba en uso. Sin valor, vale `auto`, que es
      decidir por la dirección —dentro del periódico aquí, fuera en pestaña
      nueva—; así las campañas que ya estén cargadas no cambian de
      comportamiento salvo las que apunten a una página propia, que es justo lo
      que había que arreglar.
    */
    await client.query(`alter table ad_slots add column if not exists destino text`);

    // Sólo inserta los que falten: nunca pisa lo que ya haya configurado.
    await client.query(
      `insert into ad_slots (id, formato)
       select * from unnest($1::text[], $2::text[])
       on conflict (id) do nothing`,
      [ALL_SLOTS.map((s) => s.id), ALL_SLOTS.map((s) => s.formato ?? null)]
    );
    esquemaListo = true;
  } finally {
    client.release();
  }
}

function toSlot(row: AdSlotRow, fallback: AdSlot): AdSlot {
  return {
    id: row.id,
    label: fallback.label,
    advertiser: row.advertiser ?? undefined,
    href: row.href ?? undefined,
    media: Array.isArray(row.media) ? row.media : [],
    rotationMs: row.rotation_ms ?? undefined,
    html: row.html ?? undefined,
    active: row.active,
    formato: row.formato ?? fallback.formato,
    destino: row.destino ?? 'auto',
  };
}

/**
 * Los 14 huecos, en el orden de los raíles.
 *
 * Con caché de un minuto, que es lo que el propio endpoint prometía en su
 * cabecera `s-maxage`. Eso valía cuando delante había un CDN que la respetaba;
 * con servidor propio no hay quien la lea, así que la promesa se cumple aquí:
 * la base recibe como mucho una consulta por minuto aunque haya miles de
 * visitas, y un cambio en el panel se ve en menos de eso —al instante, en
 * realidad, porque guardar vacía la caché—.
 */
const FRESCURA_SLOTS_MS = 60_000;
let cacheSlots: { valor: AdSlot[]; caduca: number } | null = null;

function olvidarSlotsCacheados(): void {
  cacheSlots = null;
}

export async function readSlots(opciones?: { frescos?: boolean }): Promise<AdSlot[]> {
  if (wordpress) return anunciosWP();
  /* El panel pide `frescos`: quien está editando una campaña tiene que ver lo
     que hay de verdad, también si acaba de tocarlo otra persona. */
  if (!opciones?.frescos && cacheSlots && cacheSlots.caduca > Date.now()) return cacheSlots.valor;

  const defaults = ALL_SLOTS;
  const { rows } = await getPool().query<AdSlotRow>('select * from ad_slots');
  const byId = new Map(rows.map((row) => [row.id, row]));

  const slots = defaults.map((fallback) => {
    const row = byId.get(fallback.id);
    return row ? toSlot(row, fallback) : fallback;
  });

  cacheSlots = { valor: slots, caduca: Date.now() + FRESCURA_SLOTS_MS };
  return slots;
}

export interface SlotUpdate {
  advertiser?: string | null;
  href?: string | null;
  media?: AdMedia[];
  rotationMs?: number | null;
  html?: string | null;
  active?: boolean;
  formato?: FormatoCentral | null;
  destino?: DestinoEnlace | null;
}

/** Columnas que el panel puede tocar, y cómo se serializa cada una. */
const EDITABLE: Record<keyof SlotUpdate, { column: string; cast?: string; encode?: (v: unknown) => unknown }> = {
  advertiser: { column: 'advertiser' },
  href: { column: 'href' },
  media: { column: 'media', cast: '::jsonb', encode: (v) => JSON.stringify(v) },
  rotationMs: { column: 'rotation_ms' },
  html: { column: 'html' },
  active: { column: 'active' },
  formato: { column: 'formato' },
  destino: { column: 'destino' },
};

/**
 * Actualiza sólo los campos presentes en el parche.
 *
 * No se usa `coalesce`: con él, enviar null para vaciar un campo dejaría el
 * valor anterior y sería imposible borrar el nombre de un anunciante o retirar
 * su enlace. Aquí "no enviado" y "enviado vacío" son cosas distintas.
 */
export async function updateSlot(id: string, patch: SlotUpdate): Promise<void> {
  if (!ALL_SLOTS.some((slot) => slot.id === id)) {
    throw new Error(`Hueco desconocido: ${id}`);
  }

  const sets: string[] = [];
  const values: unknown[] = [id];

  for (const [key, spec] of Object.entries(EDITABLE) as [keyof SlotUpdate, typeof EDITABLE[keyof SlotUpdate]][]) {
    if (!(key in patch)) continue;
    const raw = patch[key];
    values.push(spec.encode && raw != null ? spec.encode(raw) : raw ?? null);
    sets.push(`${spec.column} = $${values.length}${spec.cast ?? ''}`);
  }

  if (sets.length === 0) return;

  await getPool().query(
    `update ad_slots set ${sets.join(', ')}, updated_at = now() where id = $1`,
    values
  );
  olvidarSlotsCacheados();
}

/** Vaciar un hueco: se usa para retirar una campaña. */
export async function clearSlot(id: string): Promise<void> {
  await getPool().query(
    `update ad_slots
        set advertiser = null, href = null, media = '[]'::jsonb,
            rotation_ms = null, html = null, active = true, updated_at = now()
      where id = $1`,
    [id]
  );
  olvidarSlotsCacheados();
}
