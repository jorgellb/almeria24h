import { episodiosPublicos, type EpisodioCompleto } from './cms/episodios';
import { diaDeEmision } from './podcast/calendario';
import { cdata, escaparXml } from './xml';

/**
 * El feed del podcast, reproduciendo el que ya consumen las plataformas.
 *
 * Esto no es un RSS más: Spotify, Apple y los demás llevan años leyendo el feed
 * de WordPress y han construido su archivo con lo que vieron pasar por él. Lo
 * que aquí se cambie tiene consecuencias fuera, y algunas no se deshacen.
 *
 * LO QUE SE REPRODUCE EXACTAMENTE, porque cambiarlo rompe algo:
 *
 *   · EL `guid`, tal cual, con `isPermaLink="false"`. Es la única clave por la
 *     que un agregador sabe que un episodio ya lo tiene. Si cambiara, los 563
 *     entrarían como recién publicados y todos los suscriptores recibirían aviso
 *     de episodios que ya oyeron.
 *   · CUÁNTOS EPISODIOS LLEVA: cincuenta, los mismos que el original. No es una
 *     limitación técnica, es prudencia. Publicar los 563 de golpe metería en el
 *     feed centenares de guid que algunos clientes no han visto nunca —los de
 *     quien se suscribió hace poco— y podría desatar una tanda de avisos. El
 *     archivo completo se consulta en la web, que es donde no molesta a nadie.
 *   · La ficha del canal: título, descripción, autor, propietario, categoría e
 *     imagen, copiados del feed que hay publicado.
 *
 * LO QUE SÍ CAMBIA, y por qué:
 *
 *   · LA DIRECCIÓN DEL AUDIO pasa a este sitio. La del feed viejo apunta al
 *     dominio de WordPress, y el día que se apague dejaría de responder. El
 *     `guid` es lo que identifica al episodio, no el enclosure, así que moverlo
 *     es la operación normal de una mudanza y no reenvía nada.
 *   · LAS DESCRIPCIONES. Las cincuenta que traía el original eran coletilla
 *     automática —«The post … first appeared on …»— con el HTML escapado dos
 *     veces. Ninguna decía nada del episodio. Se sustituyen por una línea que
 *     al menos es cierta: qué programa es y de qué día. Si la redacción escribe
 *     una descripción en el panel, manda la suya.
 */

/** Los mismos que traía el feed de WordPress. */
export const EPISODIOS_EN_EL_FEED = 50;

export const CANAL = {
  titulo: 'Actualidad Almanzora',
  descripcion:
    'Actualidad Almanzora - La voz de la comarca\n' +
    'Bienvenido al podcast oficial de Actualidad Almanzora, el medio de comunicación ' +
    'de referencia de la comarca del Almanzora (Almería, España).',
  subtitulo: 'Radio actualidad del levante almeriense',
  autor: 'Actualidad Almanzora',
  correo: 'actualidadalmanzora@gmail.com',
  copyright: '© 2025 Actualidad Almanzora',
  idioma: 'es',
  categoria: 'News',
  /** La misma portada de 1400×1400 que ya está dada de alta en las plataformas. */
  // Directa al gestor: por la web daba una redirección (revisión del 20-dic).
  imagen: 'https://cms.actualidadalmanzora.es/wp-content/uploads/2025/04/ICONO-RADIO-1400.jpg',
};

const escapar = escaparXml;

/**
 * La duración, en el MISMO formato que el feed publicado.
 *
 * iTunes admite tanto `14:51` como `00:14:51`, pero el feed de WordPress usaba
 * siempre horas:minutos:segundos con el cero delante, y cuanto menos cambie de
 * lo que las plataformas ya tienen guardado, menos motivos para que ninguna
 * trate el episodio como modificado. Comparado item a item contra el original,
 * 48 de los 50 salen idénticos; los otros dos difieren en UN segundo porque
 * ahora la duración está medida sobre el fichero y no copiada de WordPress.
 */
export function duracionItunes(segundos: number | null): string | null {
  if (segundos === null || segundos <= 0) return null;
  const h = Math.floor(segundos / 3600);
  const dd = (n: number) => String(n).padStart(2, '0');
  /* El original escribe «1:54:14» cuando hay horas y «00:14:51» cuando no. No
     es uniforme, pero es lo que las plataformas tienen guardado. */
  const horas = h > 0 ? String(h) : '00';
  return `${horas}:${dd(Math.floor((segundos % 3600) / 60))}:${dd(Math.floor(segundos % 60))}`;
}

const FECHA_LARGA = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Madrid',
});

/**
 * La descripción que se publica.
 *
 * Manda lo que haya escrito la redacción. Si no hay nada, una línea con lo
 * único que se sabe con certeza: el programa y el día. No se rellena con la
 * coletilla del WordPress viejo, que no informaba de nada.
 */
export function descripcionDe(ep: EpisodioCompleto): string {
  const suya = (ep.descripcion ?? '').trim();
  if (suya && !suya.includes('first appeared on')) return suya;

  const programa =
    ep.tipo === 'agenda'
      ? 'Agenda cultural de Radio Actualidad'
      : ep.tipo === 'informativo'
        ? 'Informativo de Radio Actualidad'
        : 'Emisión de Radio Actualidad';

  // El día de emisión, que es el que dice el título: a veces se sube a la mañana siguiente (26-dic).
  const dia = diaDeEmision(ep.titulo, ep.publicadoEn);
  const cuando = dia ? ` del ${FECHA_LARGA.format(new Date(`${dia}T12:00:00Z`))}` : '';
  return `${programa}${cuando}. Actualidad Almanzora.`;
}

/** La dirección de descarga, la de siempre: identificador y slug. */
export const urlDelAudio = (ep: EpisodioCompleto, base: string) =>
  new URL(`/podcast-download/${ep.id}/${ep.slug}.mp3`, base).href;

export const urlDelEpisodio = (ep: EpisodioCompleto, base: string) =>
  new URL(`/podcast/${ep.slug}`, base).href;

function item(ep: EpisodioCompleto, base: string): string {
  const descripcion = descripcionDe(ep);
  const duracion = duracionItunes(ep.duracionS);
  const fecha = ep.publicadoEn ? new Date(ep.publicadoEn).toUTCString() : new Date().toUTCString();

  /*
    `length` es el tamaño real del fichero. Algunos reproductores lo usan para
    dibujar la barra antes de descargar; poner un número inventado hace que la
    barra salte a mitad de reproducción. Si no se supiera, se omitiría.
  */
  const largo = ep.bytes !== null ? ` length="${ep.bytes}"` : '';

  return `		<item>
			<title>${escapar(ep.titulo)}</title>
			<link>${escapar(urlDelEpisodio(ep, base))}</link>
			<pubDate>${fecha}</pubDate>
			<dc:creator>${cdata(CANAL.autor)}</dc:creator>
			<guid isPermaLink="false">${escapar(ep.guid ?? urlDelEpisodio(ep, base))}</guid>
			<description>${cdata(descripcion)}</description>
			<content:encoded>${cdata(descripcion)}</content:encoded>
			<enclosure url="${escapar(urlDelAudio(ep, base))}"${largo} type="audio/mpeg"></enclosure>
			<itunes:subtitle>${cdata(descripcion)}</itunes:subtitle>
			<itunes:summary>${cdata(descripcion)}</itunes:summary>
			<itunes:explicit>false</itunes:explicit>
			<itunes:block>no</itunes:block>${duracion ? `\n\t\t\t<itunes:duration>${duracion}</itunes:duration>` : ''}
			<itunes:author>${cdata(CANAL.autor)}</itunes:author>
			<googleplay:description>${cdata(descripcion)}</googleplay:description>
			<googleplay:explicit>No</googleplay:explicit>
			<googleplay:block>no</googleplay:block>
		</item>`;
}

export async function construirFeed(base: string, rutaPropia: string): Promise<string> {
  const todos = await episodiosPublicos();
  const episodios = todos.slice(0, EPISODIOS_EN_EL_FEED);

  const enlaceCanal = new URL('/podcast', base).href;
  const enlacePropio = new URL(rutaPropia, base).href;

  /*
    `lastBuildDate` sale del episodio más nuevo y NO de la hora actual.

    Con la hora actual, el feed cambiaría en cada petición y los agregadores lo
    tratarían como modificado cada vez que lo miran, tirando de la caché para
    nada. Con la fecha del último episodio sólo cambia cuando de verdad hay algo
    nuevo.
  */
  const ultima = episodios[0]?.publicadoEn
    ? new Date(episodios[0].publicadoEn).toUTCString()
    : new Date().toUTCString();

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
	xmlns:content="http://purl.org/rss/1.0/modules/content/"
	xmlns:dc="http://purl.org/dc/elements/1.1/"
	xmlns:atom="http://www.w3.org/2005/Atom"
	xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
	xmlns:googleplay="http://www.google.com/schemas/play-podcasts/1.0"
	xmlns:media="http://search.yahoo.com/mrss/">
	<channel>
		<title>${escapar(CANAL.titulo)}</title>
		<atom:link href="${escapar(enlacePropio)}" rel="self" type="application/rss+xml"/>
		<link>${escapar(enlaceCanal)}</link>
		<description>${escapar(CANAL.descripcion)}</description>
		<lastBuildDate>${ultima}</lastBuildDate>
		<language>${CANAL.idioma}</language>
		<copyright>${escapar(CANAL.copyright)}</copyright>
		<itunes:subtitle>${escapar(CANAL.subtitulo)}</itunes:subtitle>
		<itunes:author>${escapar(CANAL.autor)}</itunes:author>
		<itunes:summary>${escapar(CANAL.descripcion)}</itunes:summary>
		<itunes:owner>
			<itunes:name>${escapar(CANAL.autor)}</itunes:name>
			<itunes:email>${escapar(CANAL.correo)}</itunes:email>
		</itunes:owner>
		<itunes:explicit>false</itunes:explicit>
		<itunes:type>episodic</itunes:type>
		<itunes:image href="${escapar(CANAL.imagen)}"></itunes:image>
		<image>
			<url>${escapar(CANAL.imagen)}</url>
			<title>${escapar(CANAL.titulo)}</title>
			<link>${escapar(enlaceCanal)}</link>
		</image>
		<itunes:category text="${CANAL.categoria}"></itunes:category>
		<googleplay:author>${cdata(CANAL.autor)}</googleplay:author>
		<googleplay:email>${escapar(CANAL.correo)}</googleplay:email>
		<googleplay:image href="${escapar(CANAL.imagen)}"></googleplay:image>
${episodios.map((e) => item(e, base)).join('\n')}
	</channel>
</rss>
`;
}

/** La respuesta, con su tipo y su caché. */
export function respuestaFeed(xml: string): Response {
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      /*
        Diez minutos. Los agregadores consultan cada pocas horas, así que no
        hace falta más frescura, y un episodio recién publicado tarda como mucho
        eso en salir. Sin caché, cada visita reconstruiría el feed contra la
        base.
      */
      'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600',
    },
  });
}
