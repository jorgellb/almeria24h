/**
 * ¿Han publicado algo las fuentes que la web todavía no tiene?
 *
 * En vez de guardar estado en ningún sitio (caché, fichero, base de datos),
 * se compara contra la propia web publicada: su /rss.xml dice cuál es la
 * noticia más reciente que se llegó a construir. Si alguna fuente tiene algo
 * más nuevo, toca reconstruir.
 *
 * Ventajas de no guardar estado: no hay caché que caduque y provoque
 * despliegues falsos, y si un build falló, el siguiente ciclo lo reintenta
 * solo porque la web sigue estando desactualizada.
 *
 * Salida: escribe `changed=true|false` en $GITHUB_OUTPUT.
 */
import { appendFileSync } from 'node:fs';

const SITE_URL = process.env.SITE_URL;
const TIMEOUT_MS = 20_000;

/**
 * Falta configuración. Se distingue de un fallo de red porque no se arregla
 * esperando: hay que ir a tocar algo, y por tanto tiene que verse.
 */
class ErrorDeConfiguracion extends Error {}

const WP_ENDPOINT =
  // El orden por defecto de esta web NO es cronológico: hay que forzarlo.
  'https://www.actualidadalmanzora.es/wp-json/wp/v2/posts' +
  '?per_page=1&orderby=date&order=desc&_fields=id,date_gmt';

const BLOGGER_ENDPOINT =
  'https://www.almeriahoy.com/feeds/posts/default?alt=json&max-results=1&orderby=published';

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Almeria24h-UpdateChecker/1.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return response.json();
}

/** Fecha del último post de Actualidad Almanzora (WordPress). */
async function latestFromWordPress() {
  const [post] = await getJson(WP_ENDPOINT);
  if (!post) throw new Error('WordPress no devolvió ningún post');
  // date_gmt viene sin sufijo de zona; es UTC.
  return new Date(`${post.date_gmt}Z`);
}

/** Fecha de la última entrada de Almería Hoy (Blogger). */
async function latestFromBlogger() {
  const feed = await getJson(BLOGGER_ENDPOINT);
  const entry = feed?.feed?.entry?.[0];
  if (!entry) throw new Error('Blogger no devolvió ninguna entrada');
  return new Date(entry.published.$t);
}

/** No se pudo contactar con la web: distinto de "la web no tiene RSS". */
const INALCANZABLE = Symbol('inalcanzable');

/**
 * Fecha de la noticia más reciente que la web ya tiene publicada.
 * Devuelve null si la web responde pero no hay RSS utilizable (primer
 * despliegue o build roto) e INALCANZABLE si ni siquiera se pudo conectar.
 */
async function latestOnSite() {
  let response;
  try {
    response = await fetch(new URL('/rss.xml', SITE_URL), {
      headers: { 'User-Agent': 'Almeria24h-UpdateChecker/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (error) {
    console.warn(`No se pudo contactar con la web: ${error.message}`);
    return INALCANZABLE;
  }

  if (!response.ok) return null;

  const xml = await response.text();
  const dates = [...xml.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)]
    .map((match) => new Date(match[1]))
    .filter((date) => !Number.isNaN(date.getTime()));

  if (dates.length === 0) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

function report(changed, reason) {
  console.log(`${changed ? 'HAY NOVEDADES' : 'sin novedades'} — ${reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
  }
}

async function main() {
  if (!SITE_URL) {
    throw new ErrorDeConfiguracion(
      'Falta la variable SITE_URL. Créala en GitHub > Settings > Secrets and ' +
        'variables > Actions > Variables con la URL pública de la web.'
    );
  }

  const [wp, blogger] = await Promise.allSettled([latestFromWordPress(), latestFromBlogger()]);

  const sourceDates = [];
  for (const [name, result] of [['Actualidad Almanzora', wp], ['Almería Hoy', blogger]]) {
    if (result.status === 'fulfilled') {
      console.log(`${name}: ${result.value.toISOString()}`);
      sourceDates.push(result.value);
    } else {
      console.warn(`${name}: no responde (${result.reason?.message ?? result.reason})`);
    }
  }

  // Si no se pudo leer ninguna fuente, no se despliega: mejor esperar al
  // siguiente ciclo que provocar builds a ciegas.
  if (sourceDates.length === 0) {
    report(false, 'ninguna fuente respondió');
    return;
  }

  const newestSource = new Date(Math.max(...sourceDates.map((d) => d.getTime())));
  const site = await latestOnSite();

  /*
    Si la web no se puede alcanzar no se despliega: podría ser un corte de red
    puntual del runner y no conviene encadenar despliegues cada 10 minutos.
    Para ese caso ya está la reconstrucción diaria de seguridad.
  */
  if (site === INALCANZABLE) {
    report(false, 'la web no responde; se deja para la reconstrucción diaria');
    return;
  }

  if (site === null) {
    report(true, 'la web no tiene un RSS legible todavía');
    return;
  }

  console.log(`Web publicada: ${site.toISOString()}`);

  // Un minuto de margen para absorber diferencias de redondeo entre formatos.
  const changed = newestSource.getTime() > site.getTime() + 60_000;
  report(
    changed,
    changed
      ? `la fuente va por delante (${newestSource.toISOString()} > ${site.toISOString()})`
      : 'la web ya tiene lo último'
  );
}

main().catch((error) => {
  /*
    Un fallo de configuración sale en rojo; uno de red, no.

    La diferencia costó cara. Mientras faltó SITE_URL, este catch informaba
    «sin novedades» y salía con éxito, así que el workflow llevaba días dando
    «success» y «Sin noticias nuevas. No se despliega.» en cada ciclo de diez
    minutos, sin comprobar nada y sin desplegar nunca. Un error que se presenta
    en verde no se arregla, porque nadie sabe que está ahí.

    Un fallo de red sí merece callarse: el ciclo siguiente lo reintenta en diez
    minutos y no tiene sentido avisar por un corte pasajero del runner.
  */
  if (error instanceof ErrorDeConfiguracion) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
    return;
  }

  console.error('Error comprobando novedades:', error.message);
  report(false, 'la comprobación falló');
  process.exitCode = 0;
});
