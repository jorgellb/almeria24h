/**
 * Pruebas de integración contra el gestor (WordPress en cms.actualidadalmanzora.es).
 *
 * Solo leen: nunca publican, editan ni borran contenido.
 *
 *   CMS_URL  dirección del gestor (por defecto https://cms.actualidadalmanzora.es)
 *   CMS_IP   fuerza la IP del gestor. Desde el 17-dic el escritorio y la API van detrás
 *   CMS_PUERTO  de Cloudflare Access, así que desde fuera hay que entrar por un túnel:
 *            ssh -N -L 8443:127.0.0.1:443 almanzora   (por la IP pública llegaría «de fuera»: 403)
 *            CMS_IP=127.0.0.1 CMS_PUERTO=8443 CMS_SSH=almanzora npm run test:cms
 *   CMS_SSH  servidor por SSH donde está wp.sh; sin él se saltan las pruebas con wp-cli
 *   CMS_WP   otro wp.sh en ese servidor, p. ej. uno que monte un plugin sin desplegar
 *   CMS_CLAVE  la clave de la web (ALMANZORA_CLAVE): desde el 18-dic el candado la exige a lo
 *            que entra por el túnel (llega de dentro). Se toma del contenedor sin mostrarla:
 *            CMS_CLAVE="$(ssh almanzora 'docker exec $(docker ps -q -f name=^p3u1) printenv ALMANZORA_CLAVE')"
 *   POSTGRES_SSH  servidor con la base Postgres antigua (galeon, mientras exista)
 *   FRENTE   web de Astro a la que redirige la parte pública del gestor
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { decodeHTML } from 'entities';
import { request } from 'node:https';
import test from 'node:test';
import { MUNICIPIOS_TIEMPO } from '../src/data/municipiosTiempo.ts';

const CMS = (process.env.CMS_URL ?? 'https://cms.actualidadalmanzora.es').replace(/\/+$/, '');
const FRENTE = (process.env.FRENTE ?? 'https://www.actualidadalmanzora.es').replace(/\/+$/, '');
const IP = process.env.CMS_IP;
const PUERTO = process.env.CMS_PUERTO;
const SSH = process.env.CMS_SSH;
const WP = process.env.CMS_WP ?? '/root/migracion-almanzora/wp.sh';
const SSH_POSTGRES = process.env.POSTGRES_SSH;
const CLAVE = process.env.CMS_CLAVE;

/** Una petición sin seguir redirecciones. */
function pedir(ruta, { metodo = 'GET', cabeceras = {} } = {}) {
  const url = new URL(ruta, CMS + '/');
  return new Promise((resolver, rechazar) => {
    const peticion = request(url, {
      method: metodo,
      ...(PUERTO ? { port: PUERTO } : {}),
      headers: { host: url.hostname, 'user-agent': 'probar-cms', ...(CLAVE ? { 'x-almanzora-clave': CLAVE } : {}), ...cabeceras },
      timeout: 30_000,
      lookup: IP ? (_host, opciones, listo) => (opciones?.all
        ? listo(null, [{ address: IP, family: 4 }])
        : listo(null, IP, 4)) : undefined,
    }, (respuesta) => {
      let cuerpo = '';
      respuesta.setEncoding('utf8');
      respuesta.on('data', (trozo) => { cuerpo += trozo; });
      respuesta.on('end', () => resolver({ status: respuesta.statusCode, headers: respuesta.headers, cuerpo }));
    });
    peticion.on('timeout', () => peticion.destroy(new Error('Sin respuesta de ' + url)));
    peticion.on('error', rechazar);
    peticion.end();
  });
}

/**
 * Lo que se rechaza por falta de clave. `pedir` pone la nuestra (CMS_CLAVE) para pasar el
 * candado del túnel, así que para probar «sin clave» hay que mandarla vacía. Rechaza el
 * candado (403) si se entra por el túnel, o el propio WordPress (401) si ya se está dentro.
 */
const SIN_CLAVE = [{ 'x-almanzora-clave': '' }, { 'x-almanzora-clave': 'mala' }];
const rechazada = (r, que) => assert.ok(r.status === 401 || r.status === 403, `${que}: ${r.status}`);

/** wp-cli en el servidor. Cada argumento va entre comillas simples para el shell remoto. */
function wpcli(...args) {
  const citar = (a) => "'" + String(a).replace(/'/g, "'\\''") + "'";
  return execFileSync('ssh', [SSH, WP, ...args.map(citar)], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000,
  });
}

test('la parte pública de cms redirige al frente', async () => {
  const [ultima] = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=1&_fields=slug')).cuerpo);
  for (const [ruta, destino] of [['/', FRENTE + '/'], [`/${ultima.slug}/?a=1`, `${FRENTE}/${ultima.slug}/?a=1`],
      ['/feed/podcast/', FRENTE + '/feed/podcast/']]) {
    const r = await pedir(ruta);
    assert.equal(r.status, 301, ruta);
    assert.equal(r.headers.location, destino, ruta);
  }
});

test('el escritorio, la API, los medios y las descargas no se redirigen', async () => {
  assert.equal((await pedir('/wp-login.php')).status, 200);
  assert.equal((await pedir('/wp-json/')).status, 200);
  assert.equal((await pedir('/wp-includes/images/blank.gif')).status, 200);
  const [ep] = JSON.parse((await pedir('/wp-json/wp/v2/podcast?per_page=1&_fields=id,meta,download_link')).cuerpo);
  const r = await pedir(new URL(ep.download_link).pathname);
  assert.notEqual(r.status, 301);
  assert.ok(!(r.headers.location ?? '').startsWith(FRENTE));
});

// Lo que llega por Cloudflare trae siempre CF-Ray; por el túnel se lo ponemos nosotros.
const DE_FUERA = { 'cf-ray': 'prueba-MAD' };

test('acceso: sin el pase de Cloudflare, desde fuera no se llega a WordPress por ninguna ruta', async () => {
  const consulta = 'rest_route=/wp/v2/posts&per_page=1&_fields=id';
  for (const ruta of ['/wp-login.php', '/wp-admin/', '/wp-admin/admin-ajax.php', '/wp-json/', `/?${consulta}`, '/wp-cron.php',
    '/podcast-download/../wp-login.php', '/.well-known/acme-challenge/x']) {
    assert.equal((await pedir(ruta, { cabeceras: DE_FUERA })).status, 403, ruta);
  }
  for (const pase of ['x', 'a.b.c', 'eyJhbGciOiJub25lIn0.eyJhdWQiOlsieCJdfQ.']) {
    const r = await pedir('/wp-login.php', { cabeceras: { ...DE_FUERA, 'cf-access-jwt-assertion': pase } });
    assert.equal(r.status, 403, 'pase inventado: ' + pase);
  }
  // Las rutas públicas son públicas para lo suyo, no una puerta a la API.
  for (const ruta of [`/wp-content/uploads/no-existe?${consulta}`, `/podcast-download/1/x.mp3?${consulta}`, `/robots.txt?${consulta}`]) {
    const r = await pedir(ruta, { cabeceras: DE_FUERA });
    assert.notEqual(r.status, 200, ruta);
    assert.doesNotMatch(r.cuerpo, /"id"/, ruta);
  }
  const envio = await pedir('/podcast-download/1/x.mp3', { metodo: 'POST', cabeceras: DE_FUERA });
  assert.equal(envio.status, 403);
});

test('acceso: los archivos y las descargas del podcast siguen abiertos', async () => {
  // Con un episodio que no existe: pedir uno de verdad contaría una escucha.
  const falsa = await pedir('/podcast-download/999999999/x.mp3?utm_source=x', { cabeceras: DE_FUERA });
  assert.notEqual(falsa.status, 403);
  // Varias: las de un borrador no salen en la API y la última puede ser una de esas.
  const [foto] = JSON.parse((await pedir('/wp-json/wp/v2/media?media_type=image&per_page=20&_fields=source_url')).cuerpo);
  assert.equal((await pedir(new URL(foto.source_url).pathname, { metodo: 'HEAD', cabeceras: DE_FUERA })).status, 200);
  assert.equal((await pedir('/wp-content/uploads/no-existe.jpg', { cabeceras: DE_FUERA })).status, 404);
});

test('acceso: el pase se comprueba de verdad (firma, destino, emisor y caducidad)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$u = fn ($x) => rtrim(strtr(base64_encode($x), '+/', '-_'), '=');
    $nueva = fn () => openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    $buena = $nueva(); $otra = $nueva(); $pem = openssl_pkey_get_details($buena)['key'];
    $firmar = function ($datos, $con, $cab = []) use ($u) {
      $t = $u(json_encode($cab + ['alg' => 'RS256', 'kid' => 'k1'])) . '.' . $u(json_encode($datos));
      openssl_sign($t, $f, $con, OPENSSL_ALGO_SHA256); return $t . '.' . $u($f);
    };
    $v = fn ($jwt) => \\Almanzora\\Astro\\pase_valido($jwt, 'e.example', 'AUD', fn ($k) => $k === 'k1' ? $pem : null, 1000);
    $d = ['iss' => 'https://e.example', 'aud' => ['AUD'], 'exp' => 2000, 'nbf' => 900];
    $bueno = $firmar($d, $buena); $trozos = explode('.', $bueno);
    echo wp_json_encode([$v($bueno), $v($firmar($d, $otra)), $v($firmar(['aud' => ['OTRA']] + $d, $buena)), $v($firmar(['iss' => 'https://x.example'] + $d, $buena)),
      $v($firmar(['exp' => 999] + $d, $buena)), $v($firmar($d, $buena, ['kid' => 'k2'])), $v($firmar($d, $buena, ['alg' => 'none'])),
      $v($trozos[0] . '.' . $u(json_encode(['exp' => 9999] + $d)) . '.' . $trozos[2]), $v('')]);`);
  assert.deepEqual(JSON.parse(salida), [true, false, false, false, false, false, false, false, false]);
});

test('el gestor avisa antes de subir lo que Cloudflare va a cortar', { skip: !SSH }, () => {
  // Cloudflare (plan gratuito) corta en 100 MB; sin este tope WordPress deja elegir hasta 300 y falla al final.
  assert.equal(wpcli('eval', 'echo wp_max_upload_size() / MB_IN_BYTES;').trim(), '99');
});

test('destino_redireccion', { skip: !SSH }, () => {
  const salida = wpcli('eval', `echo wp_json_encode([almanzora_destino_redireccion('', '/x/'),
    almanzora_destino_redireccion('https://f.example', '/podcast-download/1/a.mp3'),
    almanzora_destino_redireccion('https://f.example', '/a/?b=1')]);`);
  assert.deepEqual(JSON.parse(salida), [null, null, 'https://f.example/a/?b=1']);
});

test('el editor deja poner imagen destacada en noticias, páginas, episodios y ediciones', { skip: !SSH }, () => {
  // El editor solo enseña el panel si el tema la admite para ese tipo, no basta con que la admita para alguno.
  const salida = wpcli('eval', `echo wp_json_encode(array_map(fn ($tipo) => current_theme_supports('post-thumbnails', $tipo)
    && post_type_supports($tipo, 'thumbnail'), ['post', 'page', 'podcast', 'aa_edicion']));`);
  assert.deepEqual(JSON.parse(salida), [true, true, true, true]);
});

test('cada noticia lleva el campo almanzora', async () => {
  const filas = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=100&_fields=id,almanzora')).cuerpo);
  for (const { almanzora: a } of filas) {
    assert.deepEqual(Object.keys(a).sort(), ['altDestacada', 'autores', 'entradilla', 'entrevistado', 'entrevistadoCargo', 'firma', 'fotoCredito', 'orden', 'relacionadas', 'seo']);
    assert.ok(a.fotoCredito === null || typeof a.fotoCredito === 'string');
    assert.ok(Number.isInteger(a.orden));
    assert.ok(a.relacionadas.every(Number.isInteger) && a.relacionadas.length <= 12);
    assert.equal(typeof a.seo.noindex, 'boolean');
  }
  assert.ok(filas.some(f => f.almanzora.relacionadas.length > 0));
  // La API ya las da en el orden de «Entradas → Ordenar» (Post Types Order) y la web se fía de ese número (16-dic).
  assert.ok(filas.every((f, i) => i === 0 || filas[i - 1].almanzora.orden <= f.almanzora.orden), 'en el orden de la redacción');
});

test('cada noticia trae su foto principal en almanzora_foto, la misma que la incrustada con _embed (20-dic)', async () => {
  const filas = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=40&_fields=id,almanzora_foto,_links,_embedded&_embed=wp:featuredmedia')).cuerpo);
  const plano = (html) => decodeHTML((html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() || null;
  let conFoto = 0;
  for (const f of filas) {
    assert.ok('almanzora_foto' in f, `la noticia ${f.id} no trae el campo`);
    const incrustada = f._embedded?.['wp:featuredmedia']?.[0];
    if (!incrustada?.source_url) {
      assert.equal(f.almanzora_foto, null, `la noticia ${f.id} no tiene foto`);
      continue;
    }
    conFoto++;
    const foto = f.almanzora_foto;
    assert.equal(foto.url, incrustada.source_url, `url de ${f.id}`);
    assert.equal(foto.grande, incrustada.media_details?.sizes?.large?.source_url ?? null, `grande de ${f.id}`);
    assert.equal(foto.ancho, incrustada.media_details?.width ?? null, `ancho de ${f.id}`);
    assert.equal(foto.alto, incrustada.media_details?.height ?? null, `alto de ${f.id}`);
    assert.equal(plano(foto.alt), plano(incrustada.alt_text), `alt de ${f.id}`);
    assert.equal(plano(foto.pie), plano(incrustada.caption?.rendered), `pie de ${f.id}`);
  }
  assert.ok(conFoto > 10, 'casi todas las noticias llevan foto');
});

test('la firma y el arranque de cada noticia son los de PublishPress y WordPress, sin su coste (26-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $mal = []; $n = 0;
    $ids = $wpdb->get_col("select ID from {$wpdb->posts} where post_type = 'post' and post_status = 'publish' order by post_date desc limit 300");
    $plano = fn ($h) => trim(preg_replace('/\\s+/u', ' ', html_entity_decode(wp_strip_all_tags((string) $h), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    foreach ($ids as $id) {
      $p = get_post((int) $id); $n++;
      $de_wp = preg_replace('/\\s*\\[…\\]\\s*$/u', '', $plano(apply_filters('the_excerpt', apply_filters('get_the_excerpt', $p->post_excerpt, $p))));
      if ($de_wp !== $plano(Almanzora\\Astro\\extracto_de($p))) { $mal[] = 'texto ' . $id; }
      if (array_map(fn ($a) => $a->display_name, get_post_authors($p->ID)) !== Almanzora\\Astro\\autores_de($p->ID)) { $mal[] = 'firma ' . $id; }
    }
    $cerrada = clone get_post((int) $ids[0]); $cerrada->post_password = 'x';
    echo wp_json_encode([$n, $mal, Almanzora\\Astro\\extracto_de($cerrada)]);`);
  assert.deepEqual(JSON.parse(salida), [300, [], null]);
});

test('un título de Rank Math escrito con variables llega entero (26-dic)', { skip: !SSH }, () => {
  // El valor se pone solo en memoria (filtro de lectura): la base no se toca.
  const salida = wpcli('eval', `global $wpdb;
    $id = (int) $wpdb->get_var("select ID from {$wpdb->posts} where post_type = 'post' and post_status = 'publish' limit 1");
    add_filter('get_post_metadata', fn ($v, $o, $c) => $o === $id && $c === 'rank_math_title' ? ['Noticias de %title% %sep% %sitename%'] : $v, 10, 3);
    echo wp_json_encode([Almanzora\\Astro\\datos_noticia($id)['seo']['titulo'], Almanzora\\Astro\\texto_limpio(get_the_title($id)), get_bloginfo('name')]);`);
  const [titulo, titular, medio] = JSON.parse(salida);
  assert.ok(titulo.startsWith(`Noticias de ${titular.slice(0, 20)}`) && titulo.endsWith(medio), titulo);
});

test('quién habla en una entrevista: el campo de cms manda y el de la web de siempre queda de respaldo', { skip: !SSH }, () => {
  // Los valores se ponen solo en memoria (filtro de lectura): la base no se toca.
  const salida = wpcli('eval', `global $wpdb;
    $id = (int) $wpdb->get_var("select object_id from {$wpdb->term_relationships} r join {$wpdb->term_taxonomy} t using (term_taxonomy_id) join {$wpdb->terms} using (term_id) where t.taxonomy = 'category' and slug = 'entrevista-cat' limit 1");
    $falsos = [];
    add_filter('get_post_metadata', function ($valor, $objeto, $clave) use (&$falsos, $id) {
      return $objeto === $id && array_key_exists($clave, $falsos) ? [$falsos[$clave]] : $valor;
    }, 10, 3);
    $falsos = ['entrevistado' => 'NOMBRE VIEJO', 'almanzora_entrevistado' => '', 'almanzora_entrevistado_cargo' => ''];
    $viejo = Almanzora\\Astro\\datos_noticia($id);
    $falsos = ['entrevistado' => 'NOMBRE VIEJO', 'almanzora_entrevistado' => 'Ana Pérez', 'almanzora_entrevistado_cargo' => 'Alcaldesa de Turre'];
    $nuevo = Almanzora\\Astro\\datos_noticia($id);
    echo wp_json_encode([$viejo['entrevistado'], $viejo['entrevistadoCargo'], $nuevo['entrevistado'], $nuevo['entrevistadoCargo']]);`);
  assert.deepEqual(JSON.parse(salida), ['NOMBRE VIEJO', null, 'Ana Pérez', 'Alcaldesa de Turre']);
});

test('el editor pide «Entrevistado» y «Cargo» solo en las entrevistas, y sin el recuadro viejo', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb;
    $categoria = fn ($slug) => (int) $wpdb->get_var($wpdb->prepare("select object_id from {$wpdb->term_relationships} r join {$wpdb->term_taxonomy} t using (term_taxonomy_id) join {$wpdb->terms} using (term_id) where t.taxonomy = 'category' and slug = %s limit 1", $slug));
    $grupos = fn ($id) => array_column(acf_get_field_groups(['post_id' => $id, 'post_type' => 'post']), 'key');
    $campos = array_column(acf_get_fields('group_almanzora_entrevista') ?: [], 'name');
    echo wp_json_encode([$grupos($categoria('entrevista-cat')), $grupos($categoria('opinion-cat')), $campos]);`);
  const [entrevista, opinion, campos] = JSON.parse(salida);
  assert.ok(entrevista.includes('group_almanzora_entrevista'), entrevista.join());
  assert.ok(!opinion.includes('group_almanzora_entrevista'), opinion.join());
  // El de la web de siempre («entrevistado portada», «entrevistado texto») confundiría: no se ve en ninguna.
  assert.ok(!entrevista.includes('group_67d1c75971d61') && !opinion.includes('group_67d1c75971d61'));
  // Empiezan por «almanzora_»: traer-del-original no los borra al poner al día una pieza.
  assert.deepEqual(campos, ['almanzora_entrevistado', 'almanzora_entrevistado_cargo']);
});

test('el SEO de Rank Math llega resuelto', { skip: !SSH }, async () => {
  const id = wpcli('eval', `global $wpdb; echo $wpdb->get_var("select m.post_id from {$wpdb->postmeta} m join {$wpdb->posts} p on p.ID = m.post_id where p.post_type = 'post' and p.post_status = 'publish' and m.meta_key = 'rank_math_title' and m.meta_value != '' limit 1");`).trim();
  const [p] = JSON.parse((await pedir(`/wp-json/wp/v2/posts?include=${id}&_fields=almanzora`)).cuerpo);
  assert.ok(p.almanzora.seo.titulo && !p.almanzora.seo.titulo.includes('%'));
});

test('los títulos de Mancomunidad llegan sin HTML', async () => {
  const [cat] = JSON.parse((await pedir('/wp-json/wp/v2/categories?slug=mancomunidad-cat')).cuerpo);
  const filas = JSON.parse((await pedir(`/wp-json/wp/v2/posts?categories=${cat.id}&per_page=5&_fields=title`)).cuerpo);
  for (const f of filas) assert.doesNotMatch(f.title.rendered, /</);
});

test('sin sesión no se listan usuarios', async () => {
  for (const ruta of ['/wp-json/wp/v2/users', '/wp-json/wp/v2/users/1']) {
    assert.ok([401, 404].includes((await pedir(ruta)).status), ruta);
  }
  const filas = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=10&_fields=authors')).cuerpo);
  for (const f of filas) for (const a of f.authors ?? []) assert.deepEqual(Object.keys(a), ['display_name']);
});

test('sin sesión no se ven los autores de PublishPress', async () => {
  // Su slug es el nombre de usuario en casi todas las cuentas.
  const [p] = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=1&_fields=ppma_author')).cuerpo);
  for (const ruta of ['/wp-json/wp/v2/ppma_author', `/wp-json/wp/v2/ppma_author/${p.ppma_author[0]}`]) {
    assert.ok([401, 404].includes((await pedir(ruta)).status), ruta);
  }
  const [conTerminos] = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=1&_embed=wp:term')).cuerpo);
  const terminos = (conTerminos._embedded?.['wp:term'] ?? []).flat();
  assert.ok(terminos.some(t => t.taxonomy === 'category'), 'las categorías siguen embebidas');
  assert.ok(!terminos.some(t => t.taxonomy === 'author'), 'sin términos de autor embebidos');
});

test('con sesión, el editor sigue viendo los autores', { skip: !SSH }, () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  assert.equal(wpcli(`--user=${admin}`, 'eval', 'echo rest_do_request("/wp/v2/ppma_author")->get_status();').trim(), '200');
});

test('con sesión de administrador sí se listan', { skip: !SSH }, () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  assert.equal(wpcli(`--user=${admin}`, 'eval', 'echo rest_do_request("/wp/v2/users")->get_status();').trim(), '200');
});

test('una noticia con contraseña no enseña su entradilla', { skip: !SSH }, () => {
  // La contraseña se pone solo en memoria: la base no se toca.
  const salida = wpcli('eval', `global $wpdb;
    $id = (int) $wpdb->get_var("select m.post_id from {$wpdb->postmeta} m join {$wpdb->posts} p on p.ID = m.post_id where p.post_type = 'post' and p.post_status = 'publish' and m.meta_key = 'entradilla_noticia' and m.meta_value != '' limit 1");
    $abierta = get_post($id); $cerrada = clone $abierta; $cerrada->post_password = 'x';
    echo wp_json_encode([Almanzora\\Astro\\datos_publicos($abierta), Almanzora\\Astro\\datos_publicos($cerrada)]);`);
  const [abierta, cerrada] = JSON.parse(salida);
  assert.ok(abierta.entradilla);
  assert.equal(cerrada.entradilla, null);
  assert.equal(cerrada.entrevistado, null);
  assert.equal(cerrada.entrevistadoCargo, null);
  assert.equal(cerrada.seo.descripcion, null);
});

test('ni el oEmbed ni los mapas del sitio dejan ver los nombres de usuario', async () => {
  const [p] = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=1&_fields=link')).cuerpo);
  const oembed = JSON.parse((await pedir('/wp-json/oembed/1.0/embed?url=' + encodeURIComponent(p.link))).cuerpo);
  assert.ok(oembed.title, 'el oEmbed sigue funcionando');
  assert.doesNotMatch(JSON.stringify(oembed), /\/author\//);
  const mapa = await pedir('/author-sitemap.xml');
  assert.ok(mapa.status !== 200 || !mapa.cuerpo.includes('/author/'), 'el mapa de autores no lista autores');
});

test('menú principal', async () => {
  const r = await pedir('/wp-json/almanzora/v1/menu');
  assert.equal(r.status, 200);
  assert.match(r.headers['cache-control'] ?? '', /public, max-age=60/);
  const { elementos } = JSON.parse(r.cuerpo);
  assert.ok(elementos.some(e => e.slug === 'noticias'));
  for (const e of elementos) {
    assert.ok(['page', 'category', 'custom'].includes(e.tipo));
    assert.doesNotMatch(e.titulo, /[<&]/);
  }
});

test('cuadernillos y flipbooks', async () => {
  const cuadernillos = JSON.parse((await pedir('/wp-json/almanzora/v1/cuadernillos')).cuerpo);
  assert.ok(cuadernillos.length >= 1 && cuadernillos.some(c => c.colecciones.includes('2026')));
  for (const c of cuadernillos) {
    assert.match(c.url, /^https:\/\//);
    assert.equal(typeof c.nuevaPestana, 'boolean');
    assert.doesNotMatch(c.titulo, /[<]/);
  }
  const flipbooks = JSON.parse((await pedir('/wp-json/almanzora/v1/flipbooks')).cuerpo);
  assert.ok(flipbooks.length >= 1 && flipbooks.every(f => f.pdf === null || /\.pdf$/i.test(f.pdf)));
});

test('páginas: el SEO de Rank Math llega a la web (22-dic)', async () => {
  const [p] = JSON.parse((await pedir('/wp-json/wp/v2/pages?slug=feria-de-cuevas-del-almanzora-2026&_fields=almanzora_seo')).cuerpo);
  assert.equal(p.almanzora_seo.titulo, 'Feria de Cuevas del Almanzora 2026 - Actualidad Almanzora');
  assert.match(p.almanzora_seo.descripcion, /^Feria de Cuevas del Almanzora 2026 : .*entrevistas$/);
  assert.match(p.almanzora_seo.imagen, /^https:\/\/cms\.actualidadalmanzora\.es\/wp-content\/uploads\/.+\.jpg$/);
  assert.equal(p.almanzora_seo.noindex, false);
});

test('cuadernillos y flipbooks con contraseña no salen', { skip: !SSH }, () => {
  // La contraseña se pone a los resultados en memoria: la base no se toca.
  const salida = wpcli('eval', `add_filter('posts_results', function ($posts) {
      foreach ($posts as $p) { $p->post_password = 'x'; } return $posts; });
    // Como un visitante que ya dio la contraseña: la respuesta es pública y se guarda en caché.
    add_filter('post_password_required', '__return_false');
    echo wp_json_encode([count(Almanzora\\Astro\\cuadernillos()), count(Almanzora\\Astro\\flipbooks())]);`);
  assert.deepEqual(JSON.parse(salida), [0, 0]);
});

test('flipbooks: el atajo deja la tarjeta del PDF para que Astro monte el libro', { skip: !SSH }, () => {
  // El visor del plugin solo funciona dentro de WordPress (scripts de otros dominios y
  // un esqueleto que el saneado de Astro vacía): se quedaba en «Preparando cuadernillo…» (16-dic).
  const salida = wpcli('eval', `echo wp_json_encode([do_shortcode('[aal_flipbook id="23131"]'),
      do_shortcode('[actualidad_flipbook id="23131"]'), do_shortcode('[aal_flipbook id="999999999"]'), do_shortcode('[aal_flipbook]')]);`);
  const [libro, alias, otro, sinNumero] = JSON.parse(salida);
  assert.match(libro, /^<div class="wp-block-file almanzora-flipbook"><a href="https:\/\/[^"]+\/2026\/11\/fiestascuevas2026\.pdf\?v=\d+">Feria de Cuevas del Almanzora 2026<\/a><a href="https:\/\/[^"]+\/fiestascuevas2026\.pdf\?v=\d+" class="wp-block-file__button">Abrir el PDF<\/a><\/div>$/);
  assert.doesNotMatch(libro, /<script|<style|aalfb|style=/i);
  assert.equal(alias, libro, 'el otro nombre del atajo pinta lo mismo');
  assert.deepEqual([otro, sinNumero], ['', ''], 'un libro que no existe no deja nada');
});

test('flipbooks: uno con contraseña no da su PDF por el atajo', { skip: !SSH }, () => {
  const salida = wpcli('eval', `add_filter('posts_results', function ($posts) {
      foreach ($posts as $p) { $p->post_password = 'x'; } return $posts; });
    add_filter('post_password_required', '__return_false');
    echo wp_json_encode(do_shortcode('[aal_flipbook id="23131"]'));`);
  assert.equal(JSON.parse(salida), '');
});

test('la vista previa exige firma válida', async () => {
  const caduca = Math.floor(Date.now() / 1000) + 600;
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/1?u=1&exp=${caduca}&firma=${'0'.repeat(64)}`)).status, 403);
});

test('vista previa firmada', { skip: !SSH }, async () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  const id = wpcli('post', 'list', '--post_type=post', '--field=ID', '--posts_per_page=1').trim();
  const enlace = new URL(wpcli(`--user=${admin}`, 'eval', `echo get_preview_post_link(${id});`).trim());
  assert.equal(enlace.origin + enlace.pathname, FRENTE + '/vista-previa/');
  const q = enlace.searchParams;
  const ok = await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=${q.get('u')}&exp=${q.get('exp')}&firma=${q.get('firma')}`);
  assert.equal(ok.status, 200);
  const datos = JSON.parse(ok.cuerpo);
  assert.equal(datos.id, Number(id));
  assert.ok(datos.almanzora, 'lleva el campo almanzora');
  // Los autores, como en la API pública: solo el nombre que se muestra.
  for (const a of datos.authors ?? []) assert.deepEqual(Object.keys(a), ['display_name']);
  assert.match(ok.headers['cache-control'], /no-store/);
  const caducada = Math.floor(Date.now() / 1000) - 10;
  const firmaVieja = wpcli('eval', `echo \\Almanzora\\Astro\\firma_vista_previa(${id}, ${admin}, ${caducada});`).trim();
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=${admin}&exp=${caducada}&firma=${firmaVieja}`)).status, 403);
  // Astro tiene ALMANZORA_CLAVE para escribir estadísticas: con ella no se puede firmar una vista previa.
  const conClave = Math.floor(Date.now() / 1000) + 600;
  const firmaDeAstro = wpcli('eval', `echo hash_hmac('sha256', '${id}|${admin}|${conClave}', getenv('ALMANZORA_CLAVE'));`).trim();
  assert.match(firmaDeAstro, /^[a-f0-9]{64}$/);
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=${admin}&exp=${conClave}&firma=${firmaDeAstro}`)).status, 403);
  assert.match(wpcli('eval', `putenv('ALMANZORA_CLAVE='); echo \\Almanzora\\Astro\\enlace_vista_previa(${id}, ${admin});`).trim(), /\/vista-previa\/\?/);
  const sinPermiso = Math.floor(Date.now() / 1000) + 600;
  const firmaAjena = wpcli('eval', `echo \\Almanzora\\Astro\\firma_vista_previa(${id}, 999999, ${sinPermiso});`).trim();
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=999999&exp=${sinPermiso}&firma=${firmaAjena}`)).status, 403);
});

test('el botón Vista previa de un borrador lleva a la vista previa de Astro', { skip: !SSH }, () => {
  // El editor de bloques abre cms/?p=ID&preview=true con los borradores, sin pasar por preview_post_link.
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  const salida = wpcli('eval', `
    $id = get_posts(['post_type' => 'post', 'numberposts' => 1, 'fields' => 'ids'])[0];
    $pagina = get_posts(['post_type' => 'page', 'numberposts' => 1, 'fields' => 'ids'])[0];
    $autor = get_users(['role' => 'author', 'number' => 1, 'fields' => 'ID'])[0];
    $ajena = get_posts(['post_type' => 'post', 'numberposts' => 1, 'fields' => 'ids', 'author__not_in' => [$autor]])[0];
    $d = fn ($q, $u) => \\Almanzora\\Astro\\destino_vista_previa($q, (int) $u);
    echo wp_json_encode(['id' => $id, 'casos' => [
      $d(['p' => "$id", 'preview' => 'true'], ${admin}),
      $d(['p' => "$id", 'preview' => 'true', '_thumbnail_id' => '5'], ${admin}),
      $d(['preview_id' => "$id", 'preview' => 'true'], ${admin}),
      $d(['p' => "$id"], ${admin}),
      $d(['p' => "$id", 'preview' => 'true'], 0),
      $d(['page_id' => "$pagina", 'preview' => 'true'], ${admin}),
      $d(['p' => "$pagina", 'preview' => 'true'], ${admin}),
      $d(['p' => "$ajena", 'preview' => 'true'], $autor),
      $d(['p' => ['x'], 'preview' => 'true'], ${admin}),
    ], 'prioridad' => has_action('template_redirect', 'Almanzora\\Astro\\redirigir_vista_previa')]);`);
  const { id, casos, prioridad } = JSON.parse(salida);
  for (const enlace of casos.slice(0, 3)) {
    const url = new URL(enlace);
    assert.equal(url.origin + url.pathname, FRENTE + '/vista-previa/');
    assert.equal(url.searchParams.get('id'), String(id));
    assert.equal(url.searchParams.get('u'), admin);
  }
  assert.deepEqual(casos.slice(3), [null, null, null, null, null, null]);
  assert.equal(prioridad, 0, 'antes que la redirección del tema');
});

test('el gestor llama a la web solo con su clave: sin ella no manda la de la web (20-dic)', { skip: !SSH }, () => {
  // Valores de mentira, puestos dentro del propio proceso de wp-cli: no se lee ninguna clave real.
  const salida = wpcli('eval', `putenv('ALMANZORA_CLAVE=' . str_repeat('w', 64));
    putenv('ALMANZORA_CLAVE_GESTOR');
    $sin = \\Almanzora\\Astro\\clave_hacia_la_web();
    putenv('ALMANZORA_CLAVE_GESTOR=' . str_repeat('g', 64));
    echo wp_json_encode([$sin, \\Almanzora\\Astro\\clave_hacia_la_web()]);`);
  assert.deepEqual(JSON.parse(salida.trim().split('\n').at(-1)), ['', 'g'.repeat(64)]);
});

test('la vista previa responde 403 a quien no puede editar la noticia, con o sin la clave de Astro', { skip: !SSH }, () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  const salida = wpcli('eval', `
    $autor = get_users(['role' => 'author', 'number' => 1, 'fields' => 'ID'])[0];
    $ajena = get_posts(['post_type' => 'post', 'numberposts' => 1, 'fields' => 'ids', 'author__not_in' => [$autor]])[0];
    $pedir = function ($id, $u) {
      $exp = time() + 600;
      $r = new WP_REST_Request('GET', "/almanzora/v1/vista-previa/$id");
      $r->set_query_params(['u' => $u, 'exp' => $exp, 'firma' => \\Almanzora\\Astro\\firma_vista_previa($id, (int) $u, $exp)]);
      return rest_do_request($r)->get_status();
    };
    $res = [$pedir($ajena, ${admin}), $pedir($ajena, $autor), (bool) get_userdata($autor), user_can($autor, 'edit_post', $ajena)];
    // La firma es solo del gestor: quitar la clave de Astro no cambia nada.
    putenv('ALMANZORA_CLAVE=');
    $res[] = $pedir($ajena, ${admin});
    echo wp_json_encode($res);`);
  assert.deepEqual(JSON.parse(salida), [200, 403, true, false, 200]);
});

test('validar_ajuste sigue las reglas de Astro', { skip: !SSH }, () => {
  const v = (c, x) => `\\Almanzora\\Astro\\validar_ajuste('${c}', '${x}')`;
  const salida = wpcli('eval', `echo wp_json_encode([
    ${v('titularNif', 'b-04242731')}, ${v('titularNif', 'B-1')}, ${v('portadaContrasteColor', 'red')},
    ${v('portadaContrasteColor', '#AABBCC')}, ${v('aemetMunicipio', '4013')}, ${v('aemetMunicipio', '04013')},
    ${v('logoAltoEscritorio', '500')}, ${v('logoAltoEscritorio', '80')}, ${v('contactoEmail', '')},
    ${v('legalRevision', '2026-02-30')}, ${v('portadaEstilo', 'cinta')}, ${v('portadaSlug', 'algo-valido')},
    ${v('aemetMunicipio', '04064')}]);`);
  // Almería capital (04013) ya no vale: no está en el mapa del tiempo.
  assert.deepEqual(JSON.parse(salida), ['B04242731', null, null, '#aabbcc', null, null, null, '80', '', null, 'cinta', null, '04064']);
});

test('el municipio del tiempo se elige de una lista con los catorce del mapa', { skip: !SSH }, () => {
  const salida = wpcli('eval', `ob_start(); \\Almanzora\\Astro\\campo_ajuste('aemetMunicipio', '04064'); $h = ob_get_clean();
    preg_match_all('/<option value="(\\d{5})"/', $h, $m);
    echo wp_json_encode([str_contains($h, '<select'), $m[1], (bool) preg_match('/<option value="04064" selected/', $h)]);`);
  const [esLista, codigos, elegido] = JSON.parse(salida);
  assert.equal(esLista, true);
  assert.deepEqual([...codigos].sort(), MUNICIPIOS_TIEMPO.map((m) => m.codigo).sort());
  assert.equal(elegido, true);
});

test('guardar_ajustes conserva lo anterior ante un valor inválido', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION'); delete_option('aa_astro_ajustes');
    \\Almanzora\\Astro\\guardar_ajustes(['director' => 'Dirección A', 'titularNif' => 'B04242731']);
    $r = \\Almanzora\\Astro\\guardar_ajustes(['titularNif' => 'b-1', 'director' => '']);
    echo wp_json_encode([$r['ajustes'], count($r['errores'])]); $wpdb->query('ROLLBACK');`);
  const [ajustes, errores] = JSON.parse(salida);
  assert.deepEqual(ajustes, { titularNif: 'B04242731' }); // el director vacío vuelve al de fábrica
  assert.equal(errores, 1);
});

test('publicidad: piezas con su empresa, su enlace y sus fechas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{validar_hueco, pieza_vigente, piezas_vigentes, estado_hueco};
    $p = fn ($x = []) => $x + ['id' => 'pabc123', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg',
      'empresa' => 'Óptica', 'destino' => 'https://optica.example/', 'apertura' => 'auto', 'activa' => true];
    $ok = validar_hueco('centro-5', ['formato' => 'pequeno', 'activo' => true, 'piezas' => [$p(),
      $p(['id' => 'pdef456', 'destino' => '', 'sinEnlace' => true]),
      $p(['id' => 'pghi789', 'tipo' => 'youtube', 'url' => 'https://youtu.be/dQw4w9WgXcQ', 'destino' => ''])]], false, [], true);
    $sin = validar_hueco('izq-1', ['piezas' => [$p(['destino' => ''])]], false, [], true);
    $mal = validar_hueco('izq-1', ['piezas' => [$p(['empresa' => '', 'destino' => 'javascript:alert(1)', 'inicio' => '2026-12-20', 'fin' => '2026-12-10'])]], false, [], true);
    $veintiuna = validar_hueco('izq-1', ['piezas' => array_map(fn ($i) => $p(['id' => 'p' . str_pad((string) $i, 6, '0', STR_PAD_LEFT)]), range(1, 21))], false, [], true);
    $red = validar_hueco('der-1', ['html' => '<i>nuevo</i>'], false, ['html' => '<i>guardado</i>'], true);
    $f = $p(['inicio' => '2026-12-10', 'fin' => '2026-12-20']);
    echo wp_json_encode([count($ok['errores']), array_column($ok['campana']['piezas'], 'id'), $ok['campana']['vueltaS'], $ok['campana']['rotacionMs'],
      array_column($sin['errores'], 'campo'), array_column($sin['errores'], 'mensaje'), array_column($mal['errores'], 'campo'), array_column($veintiuna['errores'], 'campo'),
      $red['campana']['html'],
      pieza_vigente($f, '2026-12-09'), pieza_vigente($f, '2026-12-10'), pieza_vigente($f, '2026-12-20'), pieza_vigente($f, '2026-12-21'),
      estado_hueco(null, '2026-12-15'), estado_hueco(['activo' => false] + $ok['campana'], '2026-12-15'),
      estado_hueco(['piezas' => [$f]] + $ok['campana'], '2026-12-15'), estado_hueco($ok['campana'], '2026-12-15'),
      count(piezas_vigentes(['activo' => false] + $ok['campana'], '2026-12-15'))]);`);
  assert.deepEqual(JSON.parse(salida), [0, ['pabc123', 'pdef456', 'pghi789'], 40, 6000,
    ['destino'], ['Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».'], ['empresa', 'destino', 'fechas'], ['piezas'],
    '<i>guardado</i>', false, true, true, false, 'libre', 'parada', 'pronto', 'marcha', 0]);
});

test('publicidad: un banner puede llevar a una página del periódico (Maraú, 16-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{validar_hueco, convertir_campana_vieja};
    $p = fn ($destino) => ['id' => 'pabc123', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg', 'empresa' => 'Marau 9 aniv', 'destino' => $destino];
    $casa = validar_hueco('centro-1', ['piezas' => [$p('/marau-9-aniversario')]], false, [], true);
    $malos = array_map(fn ($d) => array_column(validar_hueco('centro-1', ['piezas' => [$p($d)]], false, [], true)['errores'], 'mensaje'),
      ['//otro.example/x', '/\\\\otro.example', '/a b']);
    // Así venía de la web anterior (Postgres): el enlace se perdía al importar.
    $vieja = convertir_campana_vieja('centro-1', ['anunciante' => 'Marau 9 aniv', 'destino' => '/marau-9-aniversario', 'medios' => ['https://cms.actualidadalmanzora.es/m.jpg']]);
    echo wp_json_encode([$casa['errores'], $casa['campana']['piezas'][0]['destino'] ?? null, $malos, $vieja['piezas'][0]['destino'], $vieja['piezas'][0]['sinEnlace']]);`);
  const mensaje = ['El enlace tiene que empezar por https://, http:// o por / si es una página de este periódico.'];
  assert.deepEqual(JSON.parse(salida), [[], '/marau-9-aniversario', [mensaje, mensaje, mensaje], '/marau-9-aniversario', false]);
});

test('publicidad: las campañas viejas pasan a fichas sin perder nada', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\convertir_campana_vieja;
    $vieja = ['anunciante' => 'Variado', 'destino' => 'https://v.example/', 'apertura' => 'nueva', 'formato' => 'pequeno', 'html' => '', 'rotacionMs' => 6000,
      'activo' => true, 'inicio' => '2026-12-01', 'fin' => '', 'medios' => [['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/1.jpg'],
      ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/2.jpg']]];
    $a = convertir_campana_vieja('centro-5', $vieja); $b = convertir_campana_vieja('centro-5', $vieja);
    $sin = convertir_campana_vieja('centro-1', ['anunciante' => 'Marau 9 aniv', 'destino' => '', 'medios' => ['https://cms.actualidadalmanzora.es/m.jpg']]);
    $vivas = (array) get_option('aa_astro_anuncios', []); $copia = get_option('aa_astro_anuncios_v1');
    $ids = array_merge(...array_map(fn ($c) => array_column($c['piezas'] ?? [], 'id'), array_values($vivas)));
    echo wp_json_encode([array_column($a['piezas'], 'id') === array_column($b['piezas'], 'id'), count($a['piezas']),
      array_values(array_unique(array_column($a['piezas'], 'empresa'))), $a['piezas'][0]['destino'], $a['piezas'][0]['apertura'], $a['piezas'][0]['inicio'],
      $a['vueltaS'], $a['anunciante'], $sin['piezas'][0]['sinEnlace'], $sin['vueltaS'],
      get_option('aa_astro_anuncios_forma'),
      // La copia del 15-dic guarda los 13 huecos de entonces en la forma vieja. Contarlos contra los vivos dejó de valer
      // el 16-dic, cuando se llenaron 19 al copiar la publicidad de la web de siempre.
      is_array($copia) && $copia && !array_filter($copia, fn ($c) => !is_array($c) || isset($c['piezas'])),
      count(array_filter($ids, fn ($id) => preg_match('/^[a-z0-9]{6,20}$/', $id))) === count($ids)]);`);
  assert.deepEqual(JSON.parse(salida), [true, 2, ['Variado'], 'https://v.example/', 'nueva', '2026-12-01', 10, 'Variado', true, 40, '2', true, true]);
});

test('publicidad: el portal publica las fichas y lo que entiende la web de antes', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    $p = fn ($x) => $x + ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/' . $x['id'] . '.jpg', 'destino' => '', 'sinEnlace' => false,
      'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'formato' => null, 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1];
    update_option('aa_astro_anuncios', [
      'centro-5' => $c(['formato' => 'pequeno', 'vueltaS' => 30, 'piezas' => [$p(['id' => 'paaaaaa', 'empresa' => 'Uno', 'destino' => 'https://uno.example/']),
        $p(['id' => 'pbbbbbb', 'empresa' => 'Dos', 'sinEnlace' => true]), $p(['id' => 'pcccccc', 'empresa' => 'Tres', 'fin' => '2020-01-01'])]]),
      'izq-2' => $c(['piezas' => [$p(['id' => 'pdddddd', 'empresa' => 'Cuatro', 'activa' => false])]]),
    ]);
    $r = \\Almanzora\\Astro\\anuncios_publicos('2026-12-15'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([array_column($r['centro-5']['piezas'], 'id'), $r['centro-5']['anunciante'], $r['centro-5']['destino'], count($r['centro-5']['medios']),
      $r['centro-5']['rotacionMs'], $r['centro-5']['vueltaS'], $r['centro-5']['activo'], $r['centro-5']['piezas'][1]['destino'], $r['izq-2']['activo'], $r['izq-2']['medios']]);`);
  assert.deepEqual(JSON.parse(salida), [['paaaaaa', 'pbbbbbb'], 'Uno', 'https://uno.example/', 2, 30000, 30, true, '', false, []]);
});

test('publicidad: imagen de móvil por pieza y cuántas se ven por aparato', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\validar_hueco;
    $p = fn ($x = []) => $x + ['id' => 'pabc123', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg',
      'empresa' => 'Óptica', 'destino' => 'https://optica.example/', 'apertura' => 'auto', 'activa' => true];
    $ancho = validar_hueco('centro-2', ['formato' => 'ancho', 'piezas' => [$p(['urlMovil' => 'https://cms.actualidadalmanzora.es/m.jpg']),
      $p(['id' => 'pdef456', 'urlMovil' => '']), $p(['id' => 'pghi789', 'tipo' => 'youtube', 'url' => 'https://youtu.be/dQw4w9WgXcQ', 'destino' => '', 'urlMovil' => 'https://cms.actualidadalmanzora.es/m.jpg'])]], false, [], true);
    $mala = validar_hueco('centro-2', ['formato' => 'ancho', 'piezas' => [$p(['urlMovil' => 'javascript:alert(1)'])]], false, [], true);
    $peq = validar_hueco('centro-5', ['formato' => 'pequeno', 'visibles' => ['escritorio' => 9, 'tableta' => 0, 'movil' => 'dos'], 'piezas' => [$p()]], false, [], true);
    $vieja = validar_hueco('centro-6', ['formato' => 'pequeno', 'piezas' => [$p()]], false, [], true);
    $lat = validar_hueco('izq-1', ['visibles' => ['escritorio' => 2], 'piezas' => [$p()]], false, [], true);
    echo wp_json_encode([array_map(fn ($x) => $x['urlMovil'] ?? null, $ancho['campana']['piezas']), $ancho['errores'],
      array_column($mala['errores'], 'campo'), array_column($mala['errores'], 'mensaje'),
      $peq['campana']['visibles'] ?? null, $vieja['campana']['visibles'] ?? null, array_key_exists('visibles', $lat['campana'])]);`);
  assert.deepEqual(JSON.parse(salida), [
    ['https://cms.actualidadalmanzora.es/m.jpg', null, null], [],
    ['urlMovil'], ['La dirección de la imagen de móvil no es válida.'],
    { escritorio: 5, tableta: 1, movil: 1 }, { escritorio: 3, tableta: 3, movil: 1 }, false]);
});

// Sin escribir la publicidad de verdad: los huecos de prueba llegan por el filtro de la opción.
test('publicidad: el portal publica la imagen de móvil en los anchos y «visibles» en los pequeños', { skip: !SSH }, () => {
  const salida = wpcli('eval', `
    $p = fn ($x) => $x + ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/' . $x['id'] . '.jpg', 'empresa' => 'E', 'destino' => '',
      'sinEnlace' => true, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1];
    add_filter('pre_option_aa_astro_anuncios', fn () => [
      'centro-2' => $c(['formato' => 'ancho', 'piezas' => [$p(['id' => 'paaaaaa', 'urlMovil' => 'https://cms.actualidadalmanzora.es/movil.jpg']), $p(['id' => 'pbbbbbb'])]]),
      'centro-5' => $c(['formato' => 'pequeno', 'visibles' => ['escritorio' => 4, 'tableta' => 2, 'movil' => 2], 'piezas' => [$p(['id' => 'pcccccc', 'urlMovil' => 'https://cms.actualidadalmanzora.es/x.jpg'])]]),
      'centro-6' => $c(['formato' => 'pequeno', 'piezas' => [$p(['id' => 'pdddddd'])]]),
    ]);
    $r = \\Almanzora\\Astro\\anuncios_publicos('2026-12-19');
    echo wp_json_encode([array_map(fn ($x) => $x['urlMovil'] ?? null, $r['centro-2']['piezas']), $r['centro-2']['visibles'] ?? null,
      $r['centro-5']['visibles'] ?? null, $r['centro-5']['piezas'][0]['urlMovil'] ?? null, $r['centro-6']['visibles'] ?? null]);`);
  assert.deepEqual(JSON.parse(salida), [['https://cms.actualidadalmanzora.es/movil.jpg', null], null,
    { escritorio: 4, tableta: 2, movil: 2 }, null, { escritorio: 3, tableta: 3, movil: 1 }]);
});

test('publicidad: el portal da las imágenes con un nombre que no quitan los bloqueadores (16-dic)', { skip: !SSH }, () => {
  // Pasó con Galasa: EasyList quita todo fichero con «_300x600_» en el nombre,
  // y la redacción pone la medida en el nombre de casi todos los banners.
  const salida = wpcli('eval', `use function Almanzora\\Astro\\url_neutra; global $wpdb;
    $s = wp_upload_dir(null, false); wp_mkdir_p($s['basedir'] . '/2026/12');
    $fuente = $s['basedir'] . '/2026/12/prueba-bloqueador_300x600_A.gif';
    file_put_contents($fuente, base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
    $url = $s['baseurl'] . '/2026/12/prueba-bloqueador_300x600_A.gif'; $copia = '';
    try {
    $n = url_neutra($url); $copia = $s['basedir'] . substr($n, strlen($s['baseurl']));
    $pieza = fn ($x) => $x + ['tipo' => 'image', 'empresa' => 'Galasa', 'destino' => '', 'sinEnlace' => true, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $wpdb->query('START TRANSACTION');
    update_option('aa_astro_anuncios', ['der-3' => ['anunciante' => 'Galasa', 'formato' => null, 'activo' => true, 'html' => '', 'rotacionMs' => 5000, 'vueltaS' => 40,
      'modificado' => 1, 'piezas' => [$pieza(['id' => 'pgalasa1', 'url' => $url]),
      $pieza(['id' => 'pvideo01', 'tipo' => 'youtube', 'url' => 'https://www.youtube.com/watch?v=y97J7YdTSxI'])]]]);
    $r = \\Almanzora\\Astro\\anuncios_publicos('2026-12-16'); $wpdb->query('ROLLBACK');
    $res = [str_starts_with($n, $s['baseurl'] . '/piezas/'), (bool) preg_match('#/piezas/[0-9a-f]{16}\\.gif$#', $n), url_neutra($url) === $n,
      is_file($copia) && md5_file($copia) === md5_file($fuente), $r['der-3']['piezas'][0]['url'] === $n, $r['der-3']['medios'][0]['url'] === $n,
      $r['der-3']['piezas'][1]['url'], url_neutra('https://otro.example/x_300x600_A.gif'), url_neutra($s['baseurl'] . '/../wp-config.php') === $s['baseurl'] . '/../wp-config.php',
      url_neutra($s['baseurl'] . '/2026/12/no-existe_300x600_A.gif') === $s['baseurl'] . '/2026/12/no-existe_300x600_A.gif'];
    echo wp_json_encode($res);
    } finally { @unlink($fuente); if ($copia !== '') @unlink($copia); }`);
  assert.deepEqual(JSON.parse(salida), [true, true, true, true, true, true, 'https://www.youtube.com/watch?v=y97J7YdTSxI', 'https://otro.example/x_300x600_A.gif', true, true]);
});

test('publicidad: el escaparate de la portada cuenta como un hueco más, con su ficha fija (16-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix;
    $hoy = \\Almanzora\\Astro\\fecha_local(time());
    $empresa = fn () => array_map('intval', $wpdb->get_row($wpdb->prepare("select coalesce(sum(impresiones), 0) i, coalesce(sum(clics), 0) c from {$p}almanzora_anuncios
      where fecha = %s and hueco = 'escaparate' and anunciante = 'Comercial Vera'", $hoy), ARRAY_A));
    $pieza = fn ($id) => array_map('intval', $wpdb->get_row($wpdb->prepare("select coalesce(sum(impresiones), 0) i, coalesce(sum(clics), 0) c from {$p}almanzora_anuncios_piezas
      where fecha = %s and hueco = 'escaparate' and pieza = %s", $hoy, $id), ARRAY_A));
    [$antesEmpresa, $antesPieza] = [$empresa(), $pieza('comercialvera50')];
    // Lo guardado en la pantalla de Publicidad no puede cambiar de quién es el escaparate.
    update_option('aa_astro_anuncios', ['escaparate' => ['anunciante' => 'Otra', 'piezas' => [['id' => 'comercialvera50', 'empresa' => 'Otra']]]]
      + (array) get_option('aa_astro_anuncios', []));
    \\Almanzora\\Astro\\guardar_lote([['t' => 'anuncios', 'huella' => bin2hex(random_bytes(32)), 'a' => [
      ['slot' => 'escaparate', 'pieza' => 'comercialvera50', 'impresiones' => 1, 'clics' => 2, 'vistasEmpresa' => 1],
      ['slot' => 'escaparate', 'pieza' => 'pinventada', 'impresiones' => 1, 'clics' => 1, 'vistasEmpresa' => 1]]]], time());
    [$despuesEmpresa, $despuesPieza, $inventada] = [$empresa(), $pieza('comercialvera50'), $pieza('pinventada')];
    $otra = (int) $wpdb->get_var($wpdb->prepare("select count(*) from {$p}almanzora_anuncios where fecha = %s and hueco = 'escaparate' and anunciante = 'Otra'", $hoy));
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$despuesEmpresa['i'] - $antesEmpresa['i'], $despuesEmpresa['c'] - $antesEmpresa['c'],
      $despuesPieza['i'] - $antesPieza['i'], $despuesPieza['c'] - $antesPieza['c'], $inventada, $otra,
      // Fuera de la pantalla de Publicidad: ni es uno de sus huecos ni sale en el portal.
      array_key_exists('escaparate', \\Almanzora\\Astro\\huecos()), array_key_exists('escaparate', \\Almanzora\\Astro\\anuncios_publicos($hoy))]);`);
  // Los 2 clics se quedan en 1: desde el 18-dic cada lector cuenta un clic por imagen y día (TOPE_CLICS_POR_LECTOR).
  assert.deepEqual(JSON.parse(salida), [1, 1, 1, 1, { i: 0, c: 0 }, 0, false, false]);
});

test('publicidad: la API da los 22 huecos con su estado y sus cifras', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} global $wpdb; $wpdb->query('START TRANSACTION');
    $p = fn ($id, $empresa) => ['id' => $id, 'tipo' => 'image', 'url' => "https://cms.actualidadalmanzora.es/$id.jpg", 'empresa' => $empresa,
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    update_option('aa_astro_anuncios', ['centro-5' => ['anunciante' => '', 'formato' => 'pequeno', 'activo' => true, 'html' => '', 'rotacionMs' => 6000,
      'vueltaS' => 40, 'modificado' => 1, 'piezas' => [$p('paaaaaa', 'Uno'), $p('pbbbbbb', 'Dos')]]]);
    \\Almanzora\\Astro\\guardar_lote([['t' => 'anuncios', 'huella' => bin2hex(random_bytes(32)), 'a' => [
      ['slot' => 'centro-5', 'pieza' => 'paaaaaa', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pbbbbbb', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 1]]]], time());
    $r = rest_do_request(new WP_REST_Request('GET', '/almanzora/v1/publicidad')); $d = $r->get_data();
    $de = fn ($id) => array_values(array_filter($d['huecos'], fn ($h) => $h['id'] === $id))[0];
    $editor = get_users(['role' => 'editor', 'number' => 1, 'fields' => 'ID'])[0] ?? 0; wp_set_current_user($editor);
    $e = rest_do_request(new WP_REST_Request('GET', '/almanzora/v1/publicidad'))->get_status(); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$r->get_status(), count($d['huecos']), $de('centro-5')['movimiento'], $de('centro-5')['estado'],
      // Solo las dos de la prueba: el hueco real puede tener ya cifras de sus imágenes de verdad.
      array_values(array_intersect(array_keys((array) $de('centro-5')['cifras']), ['paaaaaa', 'pbbbbbb'])), $de('izq-7')['estado'], $e]);`);
  assert.deepEqual(JSON.parse(salida), [200, 22, 'carrusel', 'marcha', ['paaaaaa', 'pbbbbbb'], 'libre', 403]);
});

test('publicidad: guardar un hueco valida, conserva los ids y no pisa a otro', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} global $wpdb; $wpdb->query('START TRANSACTION');
    $p = fn ($id) => ['id' => $id, 'tipo' => 'image', 'url' => "https://cms.actualidadalmanzora.es/$id.jpg", 'empresa' => 'Uno',
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = ['anunciante' => '', 'formato' => 'pequeno', 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 111,
      'piezas' => [$p('paaaaaa'), $p('pbbbbbb')]];
    update_option('aa_astro_anuncios', ['centro-5' => $c, 'der-1' => ['anunciante' => 'Red', 'formato' => null, 'activo' => true, 'html' => '<i>guardado</i>',
      'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 222, 'piezas' => []]]);
    $poner = function ($hueco, $cuerpo) { $r = new WP_REST_Request('PUT', "/almanzora/v1/publicidad/$hueco");
      $r->set_header('content-type', 'application/json'); $r->set_body(wp_json_encode($cuerpo)); return rest_do_request($r); };
    $orden = ['piezas' => [$p('pbbbbbb'), $p('paaaaaa')]] + $c;
    $a = $poner('centro-5', ['campana' => $orden, 'modificado' => 111]); $ad = $a->get_data();
    $b = $poner('centro-5', ['campana' => $orden, 'modificado' => 111]);
    $mal = ['piezas' => [$p('pbbbbbb'), ['destino' => ''] + $p('pzzzzzz')]] + $c;
    $m = $poner('centro-5', ['campana' => $mal, 'modificado' => $ad['campana']['modificado']]); $me = $m->get_data()['data']['errores'][0];
    add_filter('map_meta_cap', fn ($caps, $cap) => $cap === 'unfiltered_html' ? ['do_not_allow'] : $caps, 10, 2);
    $h = $poner('der-1', ['campana' => ['anunciante' => 'Red', 'html' => '<i>nuevo</i>', 'piezas' => []], 'modificado' => 222]);
    $n = $poner('centro-9', ['campana' => null, 'modificado' => 0]);
    // Sin permiso tampoco se borra el código de red mandando el hueco vacío.
    $d = $poner('der-1', ['campana' => null, 'modificado' => $h->get_data()['campana']['modificado']]);
    $queda = get_option('aa_astro_anuncios')['der-1']['html'] ?? null;
    $editor = get_users(['role' => 'editor', 'number' => 1, 'fields' => 'ID'])[0] ?? 0; wp_set_current_user($editor);
    $s = $poner('centro-5', ['campana' => null, 'modificado' => 0]); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$a->get_status(), array_column($ad['campana']['piezas'], 'id'), $ad['campana']['modificado'] > 111, $b->get_status(),
      $m->get_status(), $me['pieza'], $me['campo'], $h->get_status(), $h->get_data()['campana']['html'], $n->get_status(), $d->get_status(), $queda, $s->get_status()]);`);
  assert.deepEqual(JSON.parse(salida), [200, ['pbbbbbb', 'paaaaaa'], true, 409, 400, 'pzzzzzz', 'destino', 200, '<i>guardado</i>', 404, 200, '<i>guardado</i>', 403]);
});

test('portada: la apertura se elige en Almanzora → Portada y, si no, manda «Entradas → Ordenar» (16-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\apertura_actual; use function Almanzora\\Astro\\elegir_apertura;
    ${COMO_ADMIN} global $wpdb; $wpdb->query('START TRANSACTION');
    $ids = $wpdb->get_col("select ID from {$wpdb->posts} where post_type = 'post' and post_status = 'publish' order by ID desc limit 3");
    [$manco, $normal, $otra] = array_map('intval', $ids);
    $cat = fn ($slug) => (int) get_term_by('slug', $slug, 'category')->term_id;
    // La primera del orden es de Mancomunidad (va en su bloque); la segunda abre.
    $wpdb->update($wpdb->posts, ['menu_order' => -2], ['ID' => $manco]); clean_post_cache($manco);
    $wpdb->update($wpdb->posts, ['menu_order' => -1], ['ID' => $normal]); clean_post_cache($normal);
    wp_set_object_terms($manco, [$cat('mancomunidad-cat')], 'category');
    wp_set_object_terms($normal, [$cat('noticias-cat'), $cat('sucesos-cat')], 'category');
    update_option('sticky_posts', []);
    $auto = apertura_actual();
    $elegir = elegir_apertura($otra); $elegida = apertura_actual(); $fijadas = get_option('sticky_posts');
    ob_start(); Almanzora\\Astro\\pantalla_portada(); $html = ob_get_clean();
    $borrador = wp_insert_post(['post_title' => 'Borrador de prueba', 'post_status' => 'draft', 'post_type' => 'post']);
    $mala = elegir_apertura($borrador); $siguen = get_option('sticky_posts');
    $volver = elegir_apertura(0); $otraVez = apertura_actual();
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$auto['id'] === $normal, $auto['elegida'], $elegir, $elegida['id'] === $otra, $elegida['elegida'], $fijadas === [$otra],
      str_contains($html, 'Noticia de apertura'), (bool) preg_match('/<option value="' . $otra . '"[^>]*selected/', $html),
      str_contains($html, 'edit.php?page=order-post-types-post'), $mala, $siguen === [$otra], $volver, $otraVez['id'] === $normal, $otraVez['elegida'],
      count($auto['lista']) >= 3 && $auto['lista'][0]['id'] === $manco]);`);
  assert.deepEqual(JSON.parse(salida), [true, false, true, true, true, true, true, true, true, false, true, true, true, false, true]);
});

test('original: lo editado en cms se respeta también en las pasadas siguientes (16-dic)', { skip: !SSH }, () => {
  // Pasó el 16-dic: Jorge cambió en cms la foto de la noticia del alcalde de Garrucha; la primera
  // pasada la saltó, pero la segunda —ya con la edición antes de «la última vez»— le devolvió la del original.
  const salida = wpcli('eval', `use function Almanzora\\Astro\\aplicar_original; use const Almanzora\\Astro\\LIMITE_COPIA; global $wpdb;
    $wpdb->query('START TRANSACTION');
    [$a, $b] = array_map('intval', $wpdb->get_col($wpdb->prepare("select ID from {$wpdb->posts} where post_type = 'post' and post_status = 'publish' and ID <= %d order by ID desc limit 2", LIMITE_COPIA)));
    foreach ([$a, $b] as $id) { $wpdb->update($wpdb->posts, ['post_modified' => '2026-12-16 12:42:34', 'post_modified_gmt' => '2026-12-16 11:42:34', 'post_title' => 'Editada en cms'], ['ID' => $id]); clean_post_cache($id); }
    update_option('almanzora_original_hasta', '2026-12-16 12:50:38');
    $fila = fn ($id, $titulo, $cuando) => array_merge((array) $wpdb->get_row($wpdb->prepare("select * from {$wpdb->posts} where ID = %d", $id), ARRAY_A),
      ['post_title' => $titulo, 'post_modified_gmt' => $cuando, 'post_modified' => $cuando]);
    $r = aplicar_original(['version' => 1, 'hasta' => '2026-12-16 12:55:06', 'piezas' => [
      ['ID' => $a, 'fila' => $fila($a, 'Del original, más viejo', '2026-12-15 13:44:41'), 'meta' => [], 'terminos' => []],
      ['ID' => $b, 'fila' => $fila($b, 'Del original, más nuevo', '2026-12-16 12:00:00'), 'meta' => [], 'terminos' => []]]]);
    clean_post_cache($a); clean_post_cache($b);
    $res = [in_array(['id' => $a, 'motivo' => 'editada en cms después que en el original'], $r['saltadas'], true), get_post($a)->post_title, get_post($b)->post_title];
    $wpdb->query('ROLLBACK'); echo wp_json_encode($res, JSON_UNESCAPED_UNICODE);`);
  assert.deepEqual(JSON.parse(salida), [true, 'Editada en cms', 'Del original, más nuevo']);
});

test('original: trae lo nuevo de la web de siempre con números nuevos y sin duplicar al repetir (16-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\aplicar_original; use const Almanzora\\Astro\\LIMITE_COPIA;
    global $wpdb; $wpdb->query('START TRANSACTION'); $hoy = gmdate('Y-m-d H:i:s');
    $e = (int) $wpdb->get_var($wpdb->prepare("select ID from {$wpdb->posts} where post_type = 'post' and post_status = 'publish' and ID <= %d order by ID desc limit 1", LIMITE_COPIA));
    update_post_meta($e, '_almanzora_prueba', 'sigue');
    $convertida = (int) $wpdb->get_var("select post_id from {$wpdb->postmeta} where meta_key = '_almanzora_convertida' limit 1");
    // Una foto compartida con datos que solo escribe cms (derechos y texto alternativo).
    $foto = (int) $wpdb->get_var($wpdb->prepare("select ID from {$wpdb->posts} where post_type = 'attachment' and ID <= %d order by ID desc limit 1", LIMITE_COPIA));
    update_post_meta($foto, '_wp_attachment_image_alt', 'Alt escrito en cms');
    update_post_meta($foto, 'almanzora_estado', 'revisada');
    $sucesos = (int) get_term_by('slug', 'sucesos-cat', 'category')->term_id;
    $fila = fn (array $x) => $x + ['post_author' => 1, 'post_date' => $hoy, 'post_date_gmt' => $hoy, 'post_content' => '', 'post_title' => '',
      'post_excerpt' => '', 'post_status' => 'publish', 'comment_status' => 'closed', 'ping_status' => 'closed', 'post_password' => '',
      'post_name' => '', 'to_ping' => '', 'pinged' => '', 'post_modified' => $hoy, 'post_modified_gmt' => $hoy, 'post_content_filtered' => '',
      'post_parent' => 0, 'guid' => '', 'menu_order' => 0, 'post_type' => 'post', 'post_mime_type' => '', 'comment_count' => 0];
    $www = 'https://www.actualidadalmanzora.es/wp-content/uploads/2026/12/prueba-sincro.jpg';
    $lote = ['version' => 1, 'hasta' => $hoy,
      'piezas' => [
        ['ID' => $e, 'fila' => $fila(array_merge((array) $wpdb->get_row($wpdb->prepare("select * from {$wpdb->posts} where ID = %d", $e), ARRAY_A),
          ['post_title' => 'Título traído del original', 'post_modified_gmt' => $hoy])),
          'meta' => [['entradilla_noticia', 'Entradilla traída']], 'terminos' => ['category' => ['noticias-cat']]],
        ['ID' => 99000001, 'fila' => $fila(['post_title' => 'Nueva del original', 'post_name' => 'nueva-del-original-prueba', 'guid' => 'https://www.actualidadalmanzora.es/?p=99000001',
          'post_content' => '<!-- wp:image {"id":99000002,"sizeSlug":"large"} --><figure><img src="' . $www . '" class="wp-image-99000002"/></figure><!-- /wp:image --><p>Ver <a href="https://www.actualidadalmanzora.es/otra/">otra</a></p>']),
          'meta' => [['_thumbnail_id', '99000002'], ['posts_relacionados', serialize(['99000003', (string) $e])], ['_posts_relacionados', 'field_prueba'],
            ['respuesta_noticia', '99000003'], ['audio_file', $www], ['_almanzora_origen', '1']],
          'terminos' => ['category' => ['noticias-cat'], 'post_tag' => ['etiqueta-de-prueba-sincro']]],
        ['ID' => 99000002, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_parent' => 99000001, 'post_mime_type' => 'image/jpeg',
          'post_title' => 'prueba-sincro', 'guid' => $www]),
          'meta' => [['_wp_attached_file', '2026/12/prueba-sincro.jpg'], ['_wp_attachment_metadata', serialize(['file' => '2026/12/prueba-sincro.jpg', 'sizes' => []])]], 'terminos' => []],
        ['ID' => 99000003, 'fila' => $fila(['post_title' => 'Otra nueva', 'post_name' => 'otra-nueva-prueba']),
          'meta' => [['rank_math_primary_category', '9001']], 'terminos' => ['category' => ['sucesos-cat']]],
        ['ID' => $foto, 'fila' => $fila(array_merge((array) $wpdb->get_row($wpdb->prepare("select * from {$wpdb->posts} where ID = %d", $foto), ARRAY_A), ['post_modified_gmt' => $hoy])),
          'meta' => [['_wp_attached_file', (string) get_post_meta($foto, '_wp_attached_file', true)]], 'terminos' => []],
        ['ID' => $convertida, 'fila' => $fila(['post_type' => 'page', 'post_title' => 'Página cambiada en el original']), 'meta' => [], 'terminos' => []],
        // Rutas de fichero que saldrían de uploads: esas piezas no entran.
        ['ID' => 99000004, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '../../wp-config.php']], 'terminos' => []],
        ['ID' => 99000005, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '2026/12/bien.jpg'], ['_wp_attachment_metadata', serialize(['file' => '/etc/passwd', 'sizes' => []])]], 'terminos' => []],
        ['ID' => 99000006, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '2026/12/bien.jpg'], ['_wp_attachment_metadata', serialize(['file' => '2026/12/bien.jpg', 'sizes' => ['thumbnail' => ['file' => '../../../x.php']]])]], 'terminos' => []],
        ['ID' => 99000007, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '2026/12/bien.jpg'], ['_wp_attachment_metadata', serialize(['file' => '2026/12/bien.jpg', 'original_image' => '../../wp-config.php'])]], 'terminos' => []],
        ['ID' => 99000008, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '2026/12/bien.jpg'], ['_wp_attachment_metadata', serialize(['file' => '2026/12/bien.jpg', 'sizes' => ['large' => ['file' => 'bien-1024.jpg', 'sources' => ['image/webp' => ['file' => '../../x.webp']]]]])]], 'terminos' => []],
        ['ID' => 99000009, 'fila' => $fila(['post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/jpeg']),
          'meta' => [['_wp_attached_file', '2026/12/bien.jpg'], ['_wp_attachment_backup_sizes', serialize(['full-orig' => ['file' => '../../../etc/passwd']])]], 'terminos' => []],
      ],
      'definiciones' => ['post_tag' => ['etiqueta-de-prueba-sincro' => ['name' => 'Etiqueta de prueba', 'padre' => '', 'desc' => '']]],
      'terminos_por_id' => ['9001' => ['category', 'sucesos-cat']],
      'orden' => ['99000001' => -5, (string) $e => -4]];
    $r1 = aplicar_original($lote);
    $id = fn (int $origen) => (int) $wpdb->get_var($wpdb->prepare("select post_id from {$wpdb->postmeta} where meta_key = '_almanzora_origen' and meta_value = %s", $origen));
    [$n1, $a, $n3] = [$id(99000001), $id(99000002), $id(99000003)];
    $contenido = get_post_field('post_content', $n1);
    $datos = [$r1['nuevas'], $r1['actualizadas'], array_column($r1['saltadas'], 'id') === [$convertida, 99000004, 99000005, 99000006, 99000007, 99000008, 99000009],
      $id(99000004) + $id(99000005) + $id(99000006) + $id(99000007) + $id(99000008) + $id(99000009),
      $n1 > LIMITE_COPIA && $n1 !== 99000001, get_post_thumbnail_id($n1) === $a, (int) get_post_field('post_parent', $a) === $n1,
      str_contains($contenido, 'wp-image-' . $a) && str_contains($contenido, '"id":' . $a) && !str_contains($contenido, '99000002'),
      str_contains($contenido, 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/prueba-sincro.jpg'),
      str_contains($contenido, 'https://www.actualidadalmanzora.es/otra/'),
      get_post_meta($n1, 'posts_relacionados', true) === [(string) $n3, (string) $e], (int) get_post_meta($n1, 'respuesta_noticia', true) === $n3,
      get_post_meta($n1, 'audio_file', true) === 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/prueba-sincro.jpg',
      get_post_field('guid', $a) === $www, get_post_meta($n1, '_almanzora_origen', true) === '99000001',
      (int) get_post_field('menu_order', $n1), (int) get_post_field('menu_order', $e),
      get_post_field('post_title', $e), get_post_meta($e, 'entradilla_noticia', true), get_post_meta($e, '_almanzora_prueba', true),
      has_term('etiqueta-de-prueba-sincro', 'post_tag', $n1), has_term('sucesos-cat', 'category', $n3),
      get_post_field('post_title', $convertida) !== 'Página cambiada en el original',
      get_post_meta($foto, '_wp_attachment_image_alt', true), get_post_meta($foto, 'almanzora_estado', true),
      (int) get_post_meta($n3, 'rank_math_primary_category', true) === $sucesos];
    $r2 = aplicar_original($lote);
    $veces = (int) $wpdb->get_var("select count(*) from {$wpdb->postmeta} where meta_key = '_almanzora_origen' and meta_value = '99000001'");
    $datos = array_merge($datos, [$r2['nuevas'], $id(99000001) === $n1, $veces, get_post_thumbnail_id($n1) === $a]);
    $wpdb->query('ROLLBACK');
    echo wp_json_encode($datos);`);
  assert.deepEqual(JSON.parse(salida), [3, 2, true, 0, true, true, true, true, true, true, true, true, true, true, true, -5, -4,
    'Título traído del original', 'Entradilla traída', 'sigue', true, true, true, 'Alt escrito en cms', 'revisada', true, 0, true, 1, true]);
});

test('portal: importar y exportar', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{importar_portal, exportar_portal};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $r = importar_portal(['ajustes' => ['director' => 'Dirección B', 'titularNif' => 'mal'],
      'videos' => [['titulo' => 'V', 'url' => 'https://youtu.be/dQw4w9WgXcQ']],
      'anuncios' => ['izq-2' => ['anunciante' => 'C', 'medios' => [['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg']], 'activo' => true],
                     'falso-9' => ['anunciante' => 'X', 'html' => '<i></i>']]]);
    $e = exportar_portal(); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$r['ajustes'], $r['videos'], $r['campanas'], count($r['errores']), $e['ajustes']['director'], $e['anuncios']['izq-2']['anunciante'], isset($e['anuncios']['falso-9'])]);`);
  assert.deepEqual(JSON.parse(salida), [1, 1, 1, 2, 'Dirección B', 'C', false]);
});

test('lo de Postgres sale en la forma del portal', { skip: !SSH_POSTGRES }, () => {
  const sql = readFileSync(new URL('../wordpress/cms/portal-desde-postgres.sql', import.meta.url), 'utf8');
  const json = execFileSync('ssh', [SSH_POSTGRES, `docker exec -i vodcs07vf0l4suoriusvgjis sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'`],
    { input: sql, encoding: 'utf8' });
  const p = JSON.parse(json);
  assert.equal(Object.keys(p.ajustes).length, 15);
  assert.equal(p.videos.length, 11);
  assert.equal(Object.keys(p.anuncios).length, 13);
  const urls = Object.values(p.anuncios).flatMap(a => a.medios.map(m => m.url));
  assert.ok(urls.length === 19 && urls.every(u => u.startsWith('https://cms.actualidadalmanzora.es/wp-content/uploads/')));
});

test('estadísticas: sin clave no se escribe', async () => {
  for (const cabeceras of SIN_CLAVE) {
    rechazada(await pedir('/wp-json/almanzora/v1/estadisticas', { metodo: 'POST', cabeceras }), 'estadísticas');
  }
});

test('estadísticas: un lote se guarda y lo malformado se descarta', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    $h = str_repeat('a', 64); $ahora = time(); $p = $wpdb->prefix;
    // Cada empresa tiene su fila en el hueco, y el frente de pruebas ya suma impresiones reales a izq-1 hoy:
    // se mide lo que añade este lote a la fila de la empresa de la campaña.
    $izq = fn () => $wpdb->get_row("select impresiones, clics from {$p}almanzora_anuncios where hueco = 'izq-1' and anunciante = 'Marca de prueba' and fecha = '" . \\Almanzora\\Astro\\fecha_local($ahora) . "'", ARRAY_A) ?: ['impresiones' => 0, 'clics' => 0];
    $antes = $izq();
    update_option('aa_astro_anuncios', ['izq-1' => ['anunciante' => 'Marca de prueba']]);
    $r = new WP_REST_Request('POST', '/almanzora/v1/estadisticas');
    $r->set_header('X-Almanzora-Clave', getenv('ALMANZORA_CLAVE')); $r->set_header('Content-Type', 'application/json');
    $r->set_body(wp_json_encode(['sucesos' => [
      ['t' => 'vista', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'huella' => $h, 'titulo' => 'T', 'referenteTipo' => 'Buscador'],
      ['t' => 'vista', 'sesion' => '', 'ruta' => '/x/', 'huella' => $h],
      ['t' => 'vista', 'sesion' => 'prueba-2', 'ruta' => '/y/', 'huella' => 'corta'],
      ['t' => 'salida', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'segundos' => -5, 'profundidad' => 'mucho'],
      ['t' => 'salida', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'segundos' => 4000, 'profundidad' => 250],
      ['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [['slot' => 'izq-1', 'anunciante' => 'M', 'impresiones' => 99, 'clics' => 1], ['slot' => 'falso-9', 'impresiones' => 1]]],
      ['t' => 'anuncios', 'a' => 'no'], ['t' => 'otro'],
    ]]));
    $res = rest_do_request($r);
    $v = $wpdb->get_row($wpdb->prepare("select segundos, profundidad, visitante from {$p}almanzora_visitas where sesion_id = %s", \\Almanzora\\Astro\\sesion_del_dia('prueba-1', \\Almanzora\\Astro\\fecha_local($ahora))), ARRAY_A);
    $despues = $izq(); $a = [$despues['impresiones'] - $antes['impresiones'], $despues['clics'] - $antes['clics']];
    $falso = (int) $wpdb->get_var("select count(*) from {$p}almanzora_anuncios where hueco = 'falso-9'");
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$res->get_status(), $res->get_data(), $v, $a, $falso]);`);
  const [status, datos, visita, anuncio, falso] = JSON.parse(salida);
  assert.equal(status, 200);
  assert.deepEqual(datos, { guardados: 4, descartados: 4 });
  assert.equal(Number(visita.segundos), 1800);
  assert.equal(Number(visita.profundidad), 100);
  assert.match(visita.visitante, /^[a-f0-9]{32}$/);
  assert.deepEqual(anuncio, [20, 1]);
  assert.equal(falso, 0);
});

test('estadísticas: medianoche de Madrid y sal diaria', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{fecha_local, sal_del_dia};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $noche = gmmktime(23, 30, 0, 12, 31, 2026);
    $r = [fecha_local($noche), sal_del_dia('2027-01-01') === sal_del_dia('2027-01-01'), sal_del_dia('2027-01-01') !== sal_del_dia('2027-01-02')];
    $wpdb->query('ROLLBACK'); echo wp_json_encode($r);`);
  assert.deepEqual(JSON.parse(salida), ['2027-01-01', true, true]);
});

test('informe y CSV de estadísticas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas, csv_publicidad, fecha_local};
    global $wpdb; $wpdb->query('START TRANSACTION');
    // Un día sin tráfico real: el frente de pruebas ya suma impresiones de verdad al día de hoy.
    $ahora = gmmktime(10, 0, 0, 6, 15, 2030); $hoy = fecha_local($ahora); $h = str_repeat('b', 64);
    update_option('aa_astro_anuncios', ['der-2' => ['anunciante' => 'Anunciante "uno"; S.L.']]);
    guardar_lote([
      ['t' => 'vista', 'sesion' => 'inf-1', 'ruta' => '/una/', 'huella' => $h, 'titulo' => 'Una', 'seccion' => 'Cultura', 'referenteTipo' => 'Redes', 'referente' => 'facebook.com'],
      ['t' => 'vista', 'sesion' => 'inf-1', 'ruta' => '/dos/', 'huella' => $h, 'titulo' => 'Dos'],
      ['t' => 'salida', 'sesion' => 'inf-1', 'ruta' => '/una/', 'segundos' => 30, 'profundidad' => 50],
      ['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [['slot' => 'der-2', 'impresiones' => 10, 'clics' => 1]]],
    ], $ahora);
    // El informe acaba ayer: el día de los datos es el último de la serie.
    $i = informe_estadisticas(7, '2030-06-16'); $csv = csv_publicidad($hoy, $hoy); $wpdb->query('ROLLBACK');
    $u = array_values(array_filter($i['paginas'], fn ($p) => $p['ruta'] === '/una/'))[0];
    $an = array_values(array_filter($i['anunciantes'], fn ($a) => str_starts_with($a['anunciante'], 'Anunciante')))[0];
    echo wp_json_encode([count($i['serie']), end($i['serie'])['fecha'] === $hoy, $u['segundosMedia'], $an['ctr'],
      in_array('Redes', array_column($i['procedencias']['filas'], 'etiqueta'), true), substr($csv, 0, 3) === "\\xEF\\xBB\\xBF", explode("\\n", substr($csv, 3))[0],
      str_contains($csv, '"Anunciante ""uno""; S.L."')]);`);
  assert.deepEqual(JSON.parse(salida), [7, true, 30, 0.1, true, true, 'fecha;hueco;anunciante;impresiones;clics', true]);
});

test('estadísticas: el anunciante sale de la campaña, no del lector', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\guardar_lote;
    global $wpdb; $wpdb->query('START TRANSACTION');
    $dia = gmmktime(10, 0, 0, 6, 15, 2030);
    update_option('aa_astro_anuncios', ['der-3' => ['anunciante' => 'Marca']]);
    guardar_lote([['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [
      ['slot' => 'der-3', 'anunciante' => 'Intruso', 'impresiones' => 2],
      ['slot' => 'der-4', 'anunciante' => 'Otro', 'impresiones' => 3],
    ]]], $dia);
    $filas = $wpdb->get_results("select hueco, anunciante, impresiones from {$wpdb->prefix}almanzora_anuncios where fecha = '2030-06-15' order by hueco", ARRAY_N);
    $wpdb->query('ROLLBACK'); echo wp_json_encode($filas);`);
  assert.deepEqual(JSON.parse(salida), [['der-3', 'Marca', '2']]);
});

test('estadísticas: cada imagen y cada empresa suman lo suyo', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, cifras_de_hueco};
    global $wpdb; $wpdb->query('START TRANSACTION'); $dia = gmmktime(10, 0, 0, 6, 15, 2030);
    $p = fn ($id, $empresa, $fichero) => ['id' => $id, 'tipo' => 'image', 'url' => "https://cms.actualidadalmanzora.es/$fichero", 'empresa' => $empresa,
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'formato' => null, 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1, 'piezas' => []];
    update_option('aa_astro_anuncios', ['centro-5' => $c(['formato' => 'pequeno', 'piezas' => [$p('paaaaaa', 'Uno', 'uno.jpg'), $p('pbbbbbb', 'Dos', 'dos.jpg'), $p('pcccccc', 'Uno', 'uno-b.jpg')]]),
      'der-1' => $c(['anunciante' => 'Red', 'html' => '<ins></ins>'])]);
    guardar_lote([['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [
      ['slot' => 'centro-5', 'pieza' => 'paaaaaa', 'impresiones' => 1, 'clics' => 1, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pcccccc', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 0],
      ['slot' => 'centro-5', 'pieza' => 'pbbbbbb', 'impresiones' => 1, 'clics' => 2, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pzzzzzz', 'impresiones' => 5, 'clics' => 5, 'vistasEmpresa' => 1],
      ['slot' => 'der-1', 'impresiones' => 3, 'clics' => 1],
    ]]], $dia);
    $t = $wpdb->prefix . 'almanzora_';
    $piezas = $wpdb->get_results("select pieza, empresa, imagen, impresiones, clics from {$t}anuncios_piezas where fecha = '2030-06-15' order by pieza", ARRAY_N);
    $empresas = $wpdb->get_results("select hueco, anunciante, impresiones, clics from {$t}anuncios where fecha = '2030-06-15' order by hueco, anunciante", ARRAY_N);
    $cifras = cifras_de_hueco('centro-5', '2030-06-15'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$piezas, $empresas, $cifras['paaaaaa']]);`);
  assert.deepEqual(JSON.parse(salida), [
    // De «Dos» llegan dos pulsaciones del mismo lector: cuenta una (TOPE_CLICS_POR_LECTOR, 18-dic).
    [['paaaaaa', 'Uno', 'uno.jpg', '1', '1'], ['pbbbbbb', 'Dos', 'dos.jpg', '1', '1'], ['pcccccc', 'Uno', 'uno-b.jpg', '1', '0']],
    [['centro-5', 'Dos', '1', '1'], ['centro-5', 'Uno', '1', '1'], ['der-1', 'Red', '3', '1']],
    { mes: { impresiones: 1, clics: 1 }, total: { impresiones: 1, clics: 1 } },
  ]);
});

test('estadísticas: con código de red, las vistas son de la red aunque haya imágenes', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\guardar_lote;
    global $wpdb; $wpdb->query('START TRANSACTION'); $dia = gmmktime(10, 0, 0, 6, 16, 2030);
    $foto = ['id' => 'paaaaaa', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/f.jpg', 'empresa' => 'Foto',
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    update_option('aa_astro_anuncios', ['der-2' => ['anunciante' => 'Red X', 'formato' => null, 'activo' => true, 'html' => '<ins></ins>',
      'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1, 'piezas' => [$foto]]]);
    guardar_lote([['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [['slot' => 'der-2', 'impresiones' => 2, 'clics' => 1]]]], $dia);
    $t = $wpdb->prefix . 'almanzora_';
    $filas = $wpdb->get_results("select hueco, anunciante, impresiones, clics from {$t}anuncios where fecha = '2030-06-16' order by hueco, anunciante", ARRAY_N);
    $wpdb->query('ROLLBACK'); echo wp_json_encode($filas);`);
  assert.deepEqual(JSON.parse(salida), [['der-2', 'Red X', '2', '1']]);
});

test('estadísticas: el panel lista cada empresa de cada hueco', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $dia = gmmktime(10, 0, 0, 6, 15, 2030);
    $p = fn ($id, $empresa) => ['id' => $id, 'tipo' => 'image', 'url' => "https://cms.actualidadalmanzora.es/$id.jpg", 'empresa' => $empresa,
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    update_option('aa_astro_anuncios', ['centro-5' => ['anunciante' => '', 'formato' => 'pequeno', 'activo' => true, 'html' => '', 'rotacionMs' => 6000,
      'vueltaS' => 40, 'modificado' => 1, 'piezas' => [$p('paaaaaa', 'Uno'), $p('pbbbbbb', 'Dos')]]]);
    guardar_lote([['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [
      ['slot' => 'centro-5', 'pieza' => 'paaaaaa', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pbbbbbb', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 1],
    ]]], $dia);
    $i = informe_estadisticas(7, '2030-06-16'); $wpdb->query('ROLLBACK');
    $filas = array_values(array_filter($i['huecos'], fn ($f) => $f['hueco'] === 'centro-5'));
    echo wp_json_encode(array_map(fn ($f) => [$f['hueco'], $f['anunciante'], (int) $f['impresiones']], $filas));`);
  assert.deepEqual(JSON.parse(salida), [['centro-5', 'Dos', 1], ['centro-5', 'Uno', 1]]);
});

test('estadísticas: la tabla de empresas admite varias por hueco', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $t = $wpdb->prefix . 'almanzora_';
    echo wp_json_encode([$wpdb->get_col("show keys from {$t}anuncios where Key_name = 'PRIMARY'", 4),
      (bool) $wpdb->get_var("show tables like '{$t}anuncios_piezas'"), get_option('almanzora_bd') === \\Almanzora\\Astro\\VERSION_BD]);`);
  assert.deepEqual(JSON.parse(salida), [['fecha', 'hueco', 'anunciante'], true, true]);
});

test('estadísticas: la sesión se corta a medianoche y no se guarda tal cual', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, sesion_del_dia};
    global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix;
    $d1 = gmmktime(10, 0, 0, 6, 15, 2030); $h = str_repeat('c', 64);
    guardar_lote([['t' => 'vista', 'sesion' => 'corte-1', 'ruta' => '/a/', 'huella' => $h],
      ['t' => 'salida', 'sesion' => 'corte-1', 'ruta' => '/a/', 'segundos' => 30]], $d1);
    guardar_lote([['t' => 'vista', 'sesion' => 'corte-1', 'ruta' => '/b/', 'huella' => $h]], $d1 + 86400);
    $v = $wpdb->get_results("select sesion_id, ruta, segundos from {$p}almanzora_visitas where fecha in ('2030-06-15', '2030-06-16') order by id", ARRAY_A);
    $crudas = (int) $wpdb->get_var("select count(*) from {$p}almanzora_sesiones where id = 'corte-1'")
      + (int) $wpdb->get_var("select count(*) from {$p}almanzora_visitas where sesion_id = 'corte-1'");
    $r = [count($v), $v[0]['sesion_id'] !== $v[1]['sesion_id'], $v[0]['sesion_id'] === sesion_del_dia('corte-1', '2030-06-15'), (int) $v[0]['segundos'], $crudas];
    $wpdb->query('ROLLBACK'); echo wp_json_encode($r);`);
  assert.deepEqual(JSON.parse(salida), [2, true, true, 30, 0]);
});

test('informe: se guarda diez minutos, lleva el último título y tiene su índice', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas, informe_guardado};
    global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix;
    $dia = gmmktime(10, 0, 0, 6, 15, 2030); $h = str_repeat('d', 64);
    guardar_lote([['t' => 'vista', 'sesion' => 'tit-1', 'ruta' => '/t/', 'huella' => $h, 'titulo' => 'Viejo', 'seccion' => 'Cultura'],
      ['t' => 'vista', 'sesion' => 'tit-2', 'ruta' => '/t/', 'huella' => $h, 'titulo' => 'Nuevo', 'seccion' => 'Cultura']], $dia);
    $t = array_values(array_filter(informe_estadisticas(7, '2030-06-16')['paginas'], fn ($f) => $f['ruta'] === '/t/'))[0]['titulo'];
    $n = $wpdb->num_queries; informe_guardado(30, '2030-06-16'); $primera = $wpdb->num_queries - $n;
    $n = $wpdb->num_queries; informe_guardado(30, '2030-06-16'); $segunda = $wpdb->num_queries - $n;
    $indice = (bool) $wpdb->get_var("show index from {$p}almanzora_visitas where Key_name = 'fecha_visitante'");
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$t, $primera > 0, $segunda, $indice]);`);
  assert.deepEqual(JSON.parse(salida), ['Nuevo', true, 0, true]);
});

// Las claves del informe que lee la pantalla (wordpress/estadisticas-panel): las mismas que el ejemplo de las pruebas.
const CLAVES_INFORME = ['anterior', 'anunciantes', 'campanas', 'ciudades', 'desde', 'dias', 'dispositivos', 'generado', 'hasta',
  'horas', 'hoy', 'huecos', 'idiomas', 'navegadores', 'paginas', 'paises', 'pico', 'procedencias', 'referentes', 'regiones',
  'resumen', 'resumenAnterior', 'secciones', 'serie', 'serieAnterior', 'sistemas'];
const CLAVES_RESUMEN = ['paginasPorSesion', 'profundidad', 'rebote', 'segundosLectura', 'segundosSesion', 'sesiones', 'visitantes', 'visitas'];

test('las claves del informe de cms son las del ejemplo de la pantalla', async () => {
  const { informeEjemplo } = await import('./fixtures/informe-estadisticas.mjs');
  const ejemplo = informeEjemplo();
  assert.deepEqual(Object.keys(ejemplo).sort(), CLAVES_INFORME);
  assert.deepEqual(Object.keys(ejemplo.resumen).sort(), CLAVES_RESUMEN);
});

test('informe 2: periodo hasta ayer, anterior comparable y forma completa', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\informe_estadisticas;
    global $wpdb; $wpdb->query('START TRANSACTION'); $i = informe_estadisticas(7, '2030-06-16'); $wpdb->query('ROLLBACK');
    $orden = function ($a) { $k = array_keys($a ?? []); sort($k); return $k; };
    echo wp_json_encode([$i['dias'], $i['desde'], $i['hasta'], $i['anterior'], $orden($i), $orden($i['resumen']), $orden($i['resumenAnterior']),
      count($i['serie']), count($i['serieAnterior']), count($i['horas']), $i['serie'][0]['fecha'], $i['serieAnterior'][0]['fecha'],
      (bool) preg_match('/^\\d\\d:\\d\\d$/', $i['generado']), $i['hoy']['fecha'], $i['pico']]);`);
  assert.deepEqual(JSON.parse(salida), [7, '2030-06-09', '2030-06-15', { desde: '2030-06-02', hasta: '2030-06-08', comparable: true },
    CLAVES_INFORME, CLAVES_RESUMEN, CLAVES_RESUMEN, 7, 7, 24, '2030-06-09', '2030-06-02', true, '2030-06-16', null]);
});

test('informe 2: 365 días nunca compara y un periodo antes de los datos tampoco', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\informe_estadisticas;
    global $wpdb; $wpdb->query('START TRANSACTION');
    $a = informe_estadisticas(365, '2030-06-16');
    $primera = $wpdb->get_var("select min(fecha) from {$wpdb->prefix}almanzora_visitas");
    $b = informe_estadisticas(7, (new DateTimeImmutable($primera))->modify('+10 days')->format('Y-m-d'));
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$a['anterior']['comparable'], $a['resumenAnterior'], $a['serieAnterior'], count($a['serie']),
      $b['anterior']['comparable'], $b['resumenAnterior'], $b['serieAnterior']]);`);
  assert.deepEqual(JSON.parse(salida), [false, null, null, 365, false, null, null]);
});

test('informe 2: solo noticias en lo más leído, secciones y pico', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('e', 64); $l = [];
    for ($n = 0; $n < 3; $n++) { $l[] = ['t' => 'vista', 'sesion' => "not-$n", 'ruta' => '/a/', 'huella' => $h, 'titulo' => 'Noticia A', 'seccion' => 'Sucesos']; }
    for ($n = 0; $n < 5; $n++) { $l[] = ['t' => 'vista', 'sesion' => "por-$n", 'ruta' => '/', 'huella' => $h, 'titulo' => 'Portada']; }
    guardar_lote($l, gmmktime(10, 0, 0, 6, 15, 2030));
    $i = informe_estadisticas(7, '2030-06-16'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([array_map(fn ($p) => [$p['ruta'], $p['seccion'], $p['visitas'], $p['titulo']], $i['paginas']),
      $i['secciones'], $i['pico'], $i['resumen']['visitas']]);`);
  assert.deepEqual(JSON.parse(salida), [[['/a/', 'Sucesos', 3, 'Noticia A']],
    { total: 3, sinDato: 0, filas: [{ etiqueta: 'Sucesos', valor: 3 }] },
    { fecha: '2030-06-15', visitas: 8, titulo: 'Noticia A', ruta: '/a/' }, 8]);
});

test('informe 2: sin medir hasta dónde se lee, la profundidad va vacía y no a cero', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('d4', 32);
    guardar_lote([['t' => 'vista', 'sesion' => 'pf-1', 'ruta' => '/a/', 'huella' => $h, 'titulo' => 'A', 'seccion' => 'Sucesos']], gmmktime(10, 0, 0, 6, 15, 2030));
    $i = informe_estadisticas(7, '2030-06-16'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$i['resumen']['profundidad'], $i['paginas'][0]['profundidadMedia'], $i['resumen']['visitas']]);`);
  assert.deepEqual(JSON.parse(salida), [null, null, 1]);
});

test('informe 2: hora de Madrid en verano, en invierno y en el cambio de hora', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('f', 64);
    $v = fn ($ts, $s) => guardar_lote([['t' => 'vista', 'sesion' => $s, 'ruta' => '/h/', 'huella' => $h]], $ts);
    $v(gmmktime(10, 0, 0, 6, 15, 2030), 'h1'); $verano = informe_estadisticas(7, '2030-06-16')['horas'];
    $v(gmmktime(10, 0, 0, 12, 15, 2030), 'h2'); $invierno = informe_estadisticas(7, '2030-12-16')['horas'];
    $v(gmmktime(0, 30, 0, 10, 27, 2030), 'h3'); $v(gmmktime(1, 30, 0, 10, 27, 2030), 'h4');
    $cambio = informe_estadisticas(7, '2030-10-30'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$verano, $invierno, $cambio['horas'], array_column($cambio['serie'], 'fecha'), $cambio['serie'][4]['visitas']]);`);
  const [verano, invierno, cambio, fechas, dia27] = JSON.parse(salida);
  const suma = (h) => h.reduce((a, b) => a + b, 0);
  assert.equal(verano.length, 24);
  assert.deepEqual([verano[12], suma(verano)], [1, 1], 'las 10:00 UTC de junio son las 12 en Madrid');
  assert.deepEqual([invierno[11], suma(invierno)], [1, 1], 'las 10:00 UTC de diciembre son las 11 en Madrid');
  assert.deepEqual([cambio[2], suma(cambio)], [2, 2], 'las 00:30 y la 01:30 UTC del 27 de octubre son las 2:30 en Madrid');
  assert.deepEqual(fechas, ['2030-10-23', '2030-10-24', '2030-10-25', '2030-10-26', '2030-10-27', '2030-10-28', '2030-10-29']);
  assert.equal(dia27, 2);
});

test('informe 2: repartos con total, sin dato y tope', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('a1', 32); $dia = gmmktime(10, 0, 0, 6, 15, 2030); $l = [];
    foreach ([['ES', 'Móvil'], ['ES', 'Móvil'], ['FR', 'Escritorio'], [null, 'Tablet'], ['', null]] as $n => [$pais, $disp]) {
      $l[] = ['t' => 'vista', 'sesion' => "pa-$n", 'ruta' => '/p/', 'huella' => $h, 'pais' => $pais, 'dispositivo' => $disp];
    }
    guardar_lote($l, $dia); $a = informe_estadisticas(7, '2030-06-16'); $l = [];
    // Otra semana: los días cerrados se guardan en totales la primera vez que se piden.
    for ($n = 0; $n < 5; $n++) { $l[] = ['t' => 'vista', 'sesion' => "sc-$n", 'ruta' => '/p/', 'huella' => $h]; }
    for ($n = 0; $n < 20; $n++) { $l[] = ['t' => 'vista', 'sesion' => "ci-$n", 'ruta' => '/c/', 'huella' => $h, 'ciudad' => "Ciudad $n"]; }
    guardar_lote($l, gmmktime(10, 0, 0, 7, 15, 2030)); $b = informe_estadisticas(7, '2030-07-16'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$a['paises'], $a['dispositivos'], $a['regiones'], count($b['ciudades']['filas']), $b['ciudades']['total'],
      $b['ciudades']['sinDato'], $b['ciudades']['filas'][0]]);`);
  assert.deepEqual(JSON.parse(salida), [
    { total: 3, sinDato: 2, filas: [{ etiqueta: 'ES', valor: 2 }, { etiqueta: 'FR', valor: 1 }] },
    { total: 4, sinDato: 1, filas: [{ etiqueta: 'Móvil', valor: 2 }, { etiqueta: 'Escritorio', valor: 1 }, { etiqueta: 'Tablet', valor: 1 }] },
    { total: 0, sinDato: 5, filas: [] },
    15, 20, 5, { etiqueta: 'Ciudad 0', valor: 1 },
  ]);
});

test('informe 2: campañas y hoy', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('b2', 32);
    guardar_lote([['t' => 'vista', 'sesion' => 'cam-1', 'ruta' => '/c/', 'huella' => $h, 'utmSource' => 'boletin', 'utmMedium' => 'email', 'utmCampaign' => 'navidad'],
      ['t' => 'vista', 'sesion' => 'cam-2', 'ruta' => '/c/', 'huella' => $h, 'utmSource' => 'whatsapp']], gmmktime(10, 0, 0, 6, 15, 2030));
    guardar_lote([['t' => 'vista', 'sesion' => 'hoy-1', 'ruta' => '/h/', 'huella' => $h],
      ['t' => 'vista', 'sesion' => 'hoy-1', 'ruta' => '/i/', 'huella' => $h]], gmmktime(10, 0, 0, 6, 16, 2030));
    $i = informe_estadisticas(7, '2030-06-16'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$i['campanas'], $i['hoy'], $i['resumen']['visitas']]);`);
  assert.deepEqual(JSON.parse(salida), [
    [{ fuente: 'boletin', medio: 'email', campana: 'navidad', sesiones: 1 }, { fuente: 'whatsapp', medio: null, campana: null, sesiones: 1 }],
    { fecha: '2030-06-16', visitas: 2, visitantes: 1, sesiones: 1 }, 2,
  ]);
});

test('informe 2: campañas que solo cambian de sitio el medio no se juntan', { skip: !SSH }, () => {
  // La colación de las tablas no ve el separador: «boletin, email, —» y «boletin, —, email» parecían iguales.
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $h = str_repeat('b4', 32);
    guardar_lote([['t' => 'vista', 'sesion' => 'cs-1', 'ruta' => '/c/', 'huella' => $h, 'utmSource' => 'boletin', 'utmMedium' => 'email'],
      ['t' => 'vista', 'sesion' => 'cs-2', 'ruta' => '/c/', 'huella' => $h, 'utmSource' => 'boletin', 'utmCampaign' => 'email']], gmmktime(10, 0, 0, 9, 15, 2030));
    $i = informe_estadisticas(7, '2030-09-16'); $wpdb->query('ROLLBACK');
    echo wp_json_encode($i['campanas']);`);
  assert.deepEqual(JSON.parse(salida), [
    { fuente: 'boletin', medio: null, campana: 'email', sesiones: 1 }, { fuente: 'boletin', medio: 'email', campana: null, sesiones: 1 },
  ]);
});

test('informe 2: si falla un total, el día no queda hecho y se repite la vez siguiente', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{asegurar_totales, guardar_lote};
    global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix . 'almanzora_'; $h = str_repeat('b5', 32);
    guardar_lote([['t' => 'vista', 'sesion' => 'fa-1', 'ruta' => '/f/', 'huella' => $h]], gmmktime(10, 0, 0, 10, 15, 2030));
    // Se estropea la consulta de las horas, como si a MariaDB le faltara sitio para su tabla temporal.
    $romper = fn ($q) => str_contains($q, "'hora'") ? 'INSERT INTO tabla_que_no_existe VALUES (1)' : $q;
    add_filter('query', $romper); $wpdb->suppress_errors(true);
    asegurar_totales('2030-10-15', '2030-10-15');
    remove_filter('query', $romper); $wpdb->suppress_errors(false);
    $hecho = (int) $wpdb->get_var("select count(*) from {$p}dias where fecha = '2030-10-15'");
    asegurar_totales('2030-10-15', '2030-10-15');
    $despues = [(int) $wpdb->get_var("select count(*) from {$p}dias where fecha = '2030-10-15'"),
      (int) $wpdb->get_var("select sum(valor) from {$p}dias_repartos where clave = 'hora' and fecha = '2030-10-15'")];
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$hecho, $despues]);`);
  assert.deepEqual(JSON.parse(salida), [0, [1, 1]]);
});

test('estadísticas: al pasar de la versión 5, las campañas de los totales se rehacen', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix . 'almanzora_';
    $wpdb->insert("{$p}dias", ['fecha' => '2030-11-01', 'visitas' => 1]);
    $wpdb->insert("{$p}dias_repartos", ['clave' => 'campana', 'fecha' => '2030-11-01', 'etiqueta' => 'vieja', 'valor' => 1]);
    $wpdb->insert("{$p}dias_repartos", ['clave' => 'pais', 'fecha' => '2030-11-01', 'etiqueta' => 'ES', 'valor' => 1]);
    update_option('almanzora_bd', '5', false); \\Almanzora\\Astro\\rehacer_totales_de_campanas();
    $quedan = [(int) $wpdb->get_var("select count(*) from {$p}dias where fecha = '2030-11-01'"),
      $wpdb->get_col("select clave from {$p}dias_repartos where fecha = '2030-11-01'")];
    $wpdb->query('ROLLBACK'); echo wp_json_encode($quedan);`);
  assert.deepEqual(JSON.parse(salida), [0, ['pais']]);
});

test('informe 2: los días cerrados salen de los totales por día, sin datos de personas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas};
    global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix . 'almanzora_'; $h = str_repeat('c3', 32);
    guardar_lote([['t' => 'vista', 'sesion' => 'tot-1', 'ruta' => '/t1/', 'huella' => $h, 'titulo' => 'Uno', 'seccion' => 'Cultura', 'pais' => 'ES'],
      ['t' => 'vista', 'sesion' => 'tot-1', 'ruta' => '/t2/', 'huella' => $h, 'titulo' => 'Dos', 'seccion' => 'Cultura'],
      ['t' => 'salida', 'sesion' => 'tot-1', 'ruta' => '/t2/', 'segundos' => 40, 'profundidad' => 80]], gmmktime(18, 0, 0, 8, 14, 2030));
    $a = informe_estadisticas(7, '2030-08-16');
    $dias = (int) $wpdb->get_var("select count(*) from {$p}dias where fecha between '2030-08-02' and '2030-08-15'");
    // Un día cerrado no se vuelve a leer: lo que llegara tarde no lo cambia.
    guardar_lote([['t' => 'vista', 'sesion' => 'tot-2', 'ruta' => '/t3/', 'huella' => $h, 'seccion' => 'Cultura', 'pais' => 'FR']], gmmktime(19, 0, 0, 8, 14, 2030));
    $b = informe_estadisticas(7, '2030-08-16');
    $columnas = [];
    foreach (['dias', 'dias_repartos', 'dias_paginas'] as $tabla) { $columnas = array_merge($columnas, $wpdb->get_col("show columns from {$p}$tabla")); }
    $wpdb->query('ROLLBACK');
    $quitar = fn ($i) => array_diff_key($i, ['generado' => 1]);
    echo wp_json_encode([$dias, $quitar($a) == $quitar($b), $b['resumen']['visitas'], $b['resumen']['segundosLectura'], $b['paises']['filas'],
      array_values(array_intersect($columnas, ['visitante', 'sesion_id', 'id'])), $b['horas'][20]]);`);
  assert.deepEqual(JSON.parse(salida), [14, true, 2, 40, [{ etiqueta: 'ES', valor: 1 }], [], 2]);
});

test('estadísticas: los totales por día se borran con la retención', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION'); $p = $wpdb->prefix . 'almanzora_';
    $wpdb->insert("{$p}dias", ['fecha' => '2020-01-01', 'visitas' => 1]);
    $wpdb->insert("{$p}dias_repartos", ['clave' => 'pais', 'fecha' => '2020-01-01', 'etiqueta' => 'ES', 'valor' => 1]);
    $wpdb->insert("{$p}dias_paginas", ['fecha' => '2020-01-01', 'ruta' => '/vieja/', 'visitas' => 1]);
    \\Almanzora\\Astro\\limpiar_estadisticas(wp_date('Y-m-d'));
    $quedan = (int) $wpdb->get_var("select count(*) from {$p}dias where fecha = '2020-01-01'")
      + (int) $wpdb->get_var("select count(*) from {$p}dias_repartos where fecha = '2020-01-01'")
      + (int) $wpdb->get_var("select count(*) from {$p}dias_paginas where fecha = '2020-01-01'");
    $wpdb->query('ROLLBACK'); echo wp_json_encode($quedan);`);
  assert.equal(JSON.parse(salida), 0);
});

test('correo: por el SMTP de Resend, desde la dirección de la web', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$a = \\Almanzora\\Astro\\ajustes_de_correo('re_prueba');
    $o = class_exists('\\\\WPMailSMTP\\\\Options') ? \\WPMailSMTP\\Options::init() : null;
    echo wp_json_encode([$a['WPMS_SMTP_HOST'], $a['WPMS_SMTP_USER'], $a['WPMS_SMTP_PASS'], $a['WPMS_MAIL_FROM'], $a['WPMS_MAIL_FROM_FORCE'],
      getenv('RESEND_API_KEY') !== false && getenv('RESEND_API_KEY') !== '', defined('WPMS_ON'),
      $o ? $o->get('mail', 'mailer') : null, $o ? $o->get('mail', 'from_email') : null, defined('WPMS_DO_NOT_SEND')]);`);
  const [host, usuario, clave, remitente, forzado, conClave, encendido, envio, desde, bloqueado] = JSON.parse(salida);
  assert.deepEqual([host, usuario, clave, remitente, forzado], ['smtp.resend.com', 'resend', 're_prueba', 'web@actualidadalmanzora.es', true]);
  // Con la clave en Coolify, WP Mail SMTP manda por Resend; sin ella, nada cambia.
  assert.equal(encendido, conClave);
  if (conClave) assert.deepEqual([envio, desde, bloqueado], ['smtp', 'web@actualidadalmanzora.es', false]);
});

test('API del informe: sin sesión 401', async () => {
  const r = await pedir('/wp-json/almanzora/v1/estadisticas/informe?dias=7');
  assert.equal(r.status, 401);
});

test('API del informe: sin permiso 403, con permiso 200 y forma', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} global $wpdb; $wpdb->query('START TRANSACTION');
    $pedir = function ($dias) { $q = new WP_REST_Request('GET', '/almanzora/v1/estadisticas/informe'); $q->set_param('dias', $dias); return rest_do_request($q); };
    $r = $pedir(7); $d = $r->get_data(); $raro = $pedir(15)->get_data()['dias'];
    add_filter('user_has_cap', function ($caps) { unset($caps['edit_others_posts']); return $caps; });
    $sin = $pedir(7)->get_status(); $wpdb->query('ROLLBACK');
    $k = array_keys($d); sort($k);
    $ayer = (new DateTimeImmutable(wp_date('Y-m-d')))->modify('-1 day')->format('Y-m-d');
    echo wp_json_encode([$r->get_status(), $k, $d['dias'], $d['hasta'] === $ayer, $raro, $sin]);`);
  assert.deepEqual(JSON.parse(salida), [200, CLAVES_INFORME, 7, true, 30, 403]);
});

test('la pantalla carga su JS, su CSS y sus fuentes', async () => {
  for (const fichero of ['build/estadisticas.js', 'build/estadisticas.css', 'fuentes/playfair-display-700.woff2']) {
    const r = await pedir('/wp-content/plugins/almanzora-astro/' + fichero);
    assert.equal(r.status, 200, fichero);
  }
});

test('la pantalla carga su JS y su CSS en el escritorio y pinta su carcasa', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} \\Almanzora\\Astro\\registrar_pantalla_estadisticas();
    ob_start(); \\Almanzora\\Astro\\pantalla_estadisticas(); $html = ob_get_clean();
    echo wp_json_encode([wp_script_is('almanzora-estadisticas', 'enqueued'), wp_style_is('almanzora-estadisticas', 'enqueued'),
      wp_scripts()->registered['almanzora-estadisticas']->deps, str_contains($html, 'id="almanzora-estadisticas"'),
      (bool) preg_match('/data-csv-nonce="[a-f0-9]{10}"/', $html), str_contains($html, 'data-hoy="' . wp_date('Y-m-d') . '"'),
      str_contains($html, 'admin-post.php')]);`);
  assert.deepEqual(JSON.parse(salida), [true, true, ['wp-element', 'wp-api-fetch'], true, true, true, true]);
});

// Antes lo ponía Solid Security en .htaccess; ahora, wordpress/cms/apache.
test('seguridad: el servidor no ejecuta PHP de wp-content ni enseña ficheros internos', async () => {
  const cerradas = [
    '/wp-content/uploads/no-existe.php', '/wp-content/uploads/2026/no-existe.phtml', '/wp-content/uploads/no-existe.php/foto.jpg',
    '/wp-content/plugins/almanzora-astro/almanzora-astro.php', '/wp-content/themes/almanzora-sin-cabeza/functions.php',
    '/wp-config.php', '/xmlrpc.php', '/wp-admin/install.php', '/wp-admin/includes/file.php', '/wp-includes/load.php',
    '/wp-includes/theme-compat/header.php', '/readme.html', '/.git/config', '/wp-content/uploads/',
  ];
  for (const ruta of cerradas) assert.equal((await pedir(ruta)).status, 403, ruta);
  for (const ruta of ['/wp-includes/images/blank.gif', '/wp-content/plugins/almanzora-astro/build/publicidad.js', '/wp-json/']) {
    assert.equal((await pedir(ruta)).status, 200, ruta);
  }
});

test('seguridad: sin Solid, sin sus restos y sin editor de código', { skip: !SSH }, () => {
  const salida = wpcli('eval', `require_once ABSPATH . 'wp-admin/includes/plugin.php';
    $restos = fn ($f) => (bool) preg_match('/Kadence Security|iThemes Security|ITSEC/', (string) file_get_contents(ABSPATH . $f));
    echo wp_json_encode([is_plugin_active('ithemes-security-pro/ithemes-security-pro.php'), $restos('.htaccess'), $restos('wp-config.php'),
      file_exists(WPMU_PLUGIN_DIR . '/aaa-wp-cerber.php'), defined('DISALLOW_FILE_EDIT') && DISALLOW_FILE_EDIT]);`);
  assert.deepEqual(JSON.parse(salida), [false, false, false, false, true]);
});

test('seguridad: la página de acceso no pide un captcha que en cms no funciona', async () => {
  const r = await pedir('/wp-login.php');
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.cuerpo, /hcaptcha|recaptcha|turnstile/i);
});

test('contacto: sin clave no se guarda', async () => {
  for (const cabeceras of SIN_CLAVE) {
    rechazada(await pedir('/wp-json/almanzora/v1/contacto', { metodo: 'POST', cabeceras: { 'content-type': 'application/json', ...cabeceras } }), 'contacto');
  }
});

test('contacto: se guarda como mensaje privado y avisa a publicidad con copia al general', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    foreach (['publicidad', 'redaccion', 'copia'] as $b) { delete_option('almanzora_contacto_' . $b); }
    $correos = [];
    add_filter('pre_wp_mail', function ($nulo, $a) use (&$correos) { $correos[] = $a; return true; }, PHP_INT_MAX, 2);
    $enviar = function (array $cuerpo) {
      $r = new WP_REST_Request('POST', '/almanzora/v1/contacto');
      $r->set_header('X-Almanzora-Clave', getenv('ALMANZORA_CLAVE')); $r->set_header('Content-Type', 'application/json');
      $r->set_body(wp_json_encode($cuerpo)); return rest_do_request($r);
    };
    $base = ['intencion' => 'anunciarse', 'nombre' => "Ana\\r\\nBcc: robo@example.org", 'email' => 'ana@example.org',
      'servicio' => 'lateral', 'presupuesto' => 'hasta-150', 'mensaje' => 'Quiero anunciar mi tienda en Vera.', 'origen' => 'https://www.google.com/'];
    $res = $enviar($base); $id = (int) ($res->get_data()['id'] ?? 0);
    $malos = [$enviar(['intencion' => 'otra'] + $base)->get_status(), $enviar(['email' => 'no-es-correo'] + $base)->get_status()];
    $p = $id ? get_post($id) : null;
    $fila = [$res->get_status(), $p ? $p->post_type : null, $p ? $p->post_status : null,
      get_post_meta($id, 'almanzora_estado', true), get_post_meta($id, 'almanzora_email', true)];
    $c = $correos[0] ?? [];
    $cab = is_array($c['headers'] ?? null) ? implode("\\n", $c['headers']) : (string) ($c['headers'] ?? '');
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$fila, $p ? $p->post_content : null, count($correos), $c['to'] ?? null, $cab, (string) ($c['subject'] ?? ''), $malos]);`);
  const [fila, mensaje, correos, para, cabeceras, asunto, malos] = JSON.parse(salida);
  assert.deepEqual(fila, [201, 'almanzora_mensaje', 'private', 'nuevo', 'ana@example.org']);
  assert.equal(mensaje, 'Quiero anunciar mi tienda en Vera.');
  assert.deepEqual([correos, para], [1, 'publicidad@grupoactualidadalmanzora.com']);
  assert.match(cabeceras, /^Reply-To: .*ana@example\.org/m);
  // La copia es la única cabecera de destino, y es la del correo general.
  assert.deepEqual(cabeceras.match(/^(bcc|cc|to):.*$/gim), ['Cc: actualidadalmanzora@gmail.com']);
  // Sin saltos de línea no hay cabeceras inyectadas: «Bcc:» queda como texto del nombre.
  assert.doesNotMatch(cabeceras, /robo@example\.org/);
  assert.doesNotMatch(asunto, /[\r\n]/);
  assert.deepEqual(malos, [400, 400]);
});

test('contacto: si el correo no sale, se ve en Mensajes y se vuelve a intentar; y el texto llega como se escribió (26-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_mensaje, avisar_y_apuntar, estado_del_aviso};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $va = false; $correos = [];
    add_filter('pre_wp_mail', function ($nulo, $a) use (&$va, &$correos) { $correos[] = $a; return $va; }, PHP_INT_MAX, 2);
    $id = guardar_mensaje(['intencion' => 'redaccion', 'nombre' => 'Pérez & Hijos', 'email' => 'ana@example.org',
      'mensaje' => 'Ruta C:\\\\fotos & <3 «Vera»']);
    $pasos = [estado_del_aviso($id)];
    avisar_y_apuntar($id); $pasos[] = estado_del_aviso($id);
    $va = true; do_action('almanzora_contacto_aviso', $id); $pasos[] = estado_del_aviso($id);
    do_action('almanzora_contacto_aviso', $id);
    $guardado = get_post($id)->post_content;
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$pasos, count($correos), $correos[0]['subject'], $correos[0]['message'], $guardado]);`);
  const [pasos, correos, asunto, texto, guardado] = JSON.parse(salida);
  assert.deepEqual(pasos, ['', 'No ha salido: se intentará otra vez', 'Enviado']);
  assert.equal(correos, 2, 'con el aviso ya enviado no se repite');
  assert.equal(asunto, '[Web] Tiene una noticia: Pérez & Hijos');
  assert.ok(texto.includes('Ruta C:\\fotos & <3 «Vera»'), texto);
  assert.ok(guardado.includes('C:\\fotos'), guardado);
});

test('contacto: los mensajes solo los ven editores y administradores', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$t = get_post_type_object('almanzora_mensaje');
    $autor = get_users(['role' => 'author', 'number' => 1, 'fields' => 'ID'])[0] ?? 0;
    $editor = get_users(['role' => 'editor', 'number' => 1, 'fields' => 'ID'])[0] ?? 0;
    echo wp_json_encode($t ? [$t->public, $t->show_in_rest, $autor ? user_can($autor, $t->cap->edit_posts) : null,
      $editor ? user_can($editor, $t->cap->edit_posts) : null, $editor ? user_can($editor, $t->cap->create_posts) : null] : null);`);
  assert.deepEqual(JSON.parse(salida), [false, false, false, true, false]);
});

test('contacto: el mensaje del lector no se puede editar', { skip: !SSH }, () => {
  // Sin título ni editor: la caja «Mensaje» lo enseña, y al cambiar el estado nada lo reescribe.
  const salida = wpcli('eval', `echo wp_json_encode([post_type_supports('almanzora_mensaje', 'title'), post_type_supports('almanzora_mensaje', 'editor')]);`);
  assert.deepEqual(JSON.parse(salida), [false, false]);
});

test('contacto: cada mensaje va a su buzón, con copia al general, y Ajustes los cambia', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\destinos_contacto;
    global $wpdb; $wpdb->query('START TRANSACTION');
    foreach (['publicidad', 'redaccion', 'copia'] as $b) { delete_option('almanzora_contacto_' . $b); }
    $fabrica = array_map('Almanzora\\Astro\\destinos_contacto', ['anunciarse', 'redaccion', 'institucional']);
    update_option('almanzora_contacto_publicidad', 'anuncios@example.org');
    update_option('almanzora_contacto_copia', 'no-vale');
    $cambiados = [destinos_contacto('anunciarse'), destinos_contacto('redaccion')];
    update_option('almanzora_contacto_copia', 'ANUNCIOS@example.org');
    $igual = destinos_contacto('anunciarse');
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$fabrica, $cambiados, $igual]);`);
  const [fabrica, cambiados, igual] = JSON.parse(salida);
  const copia = 'actualidadalmanzora@gmail.com';
  assert.deepEqual(fabrica, [
    { para: 'publicidad@grupoactualidadalmanzora.com', copia },
    { para: 'redaccion@grupoactualidadalmanzora.com', copia },
    { para: 'redaccion@grupoactualidadalmanzora.com', copia },
  ]);
  // Una dirección mal escrita en Ajustes vuelve a la de fábrica.
  assert.deepEqual(cambiados, [{ para: 'anuncios@example.org', copia }, { para: 'redaccion@grupoactualidadalmanzora.com', copia }]);
  // Copia y destino iguales: un solo correo.
  assert.deepEqual(igual, { para: 'anuncios@example.org', copia: '' });
});

test('asistente: sin clave no se lee ni se escribe', async () => {
  for (const cabeceras of SIN_CLAVE) {
    rechazada(await pedir('/wp-json/almanzora/v1/asistente?llave=noticia:ensayo:facil::', { cabeceras }), 'leer');
    rechazada(await pedir('/wp-json/almanzora/v1/asistente', { metodo: 'POST', cabeceras: { 'content-type': 'application/json', ...cabeceras } }), 'escribir');
  }
});

test('asistente: guarda, devuelve y rechaza lo raro', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    $pedir = function (string $metodo, array $datos) {
      $r = new WP_REST_Request($metodo, '/almanzora/v1/asistente');
      $r->set_header('X-Almanzora-Clave', getenv('ALMANZORA_CLAVE'));
      if ($metodo === 'GET') { $r->set_query_params($datos); }
      else { $r->set_header('Content-Type', 'application/json'); $r->set_body(wp_json_encode($datos)); }
      return rest_do_request($r);
    };
    $llave = 'noticia:ensayo:facil::0123456789abcdef';
    $a = $pedir('POST', ['llave' => $llave, 'texto' => 'Explicado fácil']);
    $b = $pedir('GET', ['llave' => $llave]);
    $c = $pedir('GET', ['llave' => 'noticia:no-existe:facil::']);
    $d = $pedir('POST', ['llave' => 'con espacios', 'texto' => 'x']);
    $e = $pedir('POST', ['llave' => $llave, 'texto' => str_repeat('a', 20001)]);
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$a->get_status(), $b->get_status(), $b->get_data()['texto'] ?? null, $c->get_status(), $d->get_status(), $e->get_status()]);`);
  assert.deepEqual(JSON.parse(salida), [200, 200, 'Explicado fácil', 404, 400, 400]);
});

/** La foto de prueba: 40×20, con la orientación de cámara «girar 90°» y ubicación GPS. */
const fotoMovil = readFileSync(new URL('./fixtures/movil-gps.jpg', import.meta.url));

/** Dónde acaba el bloque EXIF (APP1) de la foto de prueba, y dónde empieza su TIFF. */
function bloqueExif() {
  for (let i = 2; i + 4 <= fotoMovil.length;) {
    const largo = fotoMovil.readUInt16BE(i + 2);
    if (fotoMovil[i + 1] === 0xe1) return { fin: i + 2 + largo, tiff: i + 4 + 6 };
    i += 2 + largo;
  }
  throw new Error('la foto de prueba no tiene EXIF');
}

/** La misma foto cortada justo después de su bloque EXIF: lleva GPS pero no hay imagen que leer. */
const fotoCortada = () => fotoMovil.subarray(0, bloqueExif().fin);

/** Un WebP sin imagen con el mismo EXIF (y su GPS) en un bloque «EXIF». */
function webpDanado() {
  const { fin, tiff: desde } = bloqueExif();
  const tiff = fotoMovil.subarray(desde, fin);
  const relleno = Buffer.alloc(tiff.length % 2);
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  return Buffer.concat([Buffer.from('RIFF'), u32(4 + 8 + tiff.length + relleno.length), Buffer.from('WEBPEXIF'), u32(tiff.length), tiff, relleno]);
}

test('medios: una foto de móvil pierde el GPS y queda derecha', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\limpiar_metadatos; use function Almanzora\\Astro\\tiene_gps;
    $ruta = get_temp_dir() . 'almanzora-prueba-' . wp_generate_password(8, false) . '.jpg';
    file_put_contents($ruta, base64_decode('${fotoMovil.toString('base64')}'));
    $antes = tiene_gps($ruta); $limpia = limpiar_metadatos($ruta, 'image/jpeg'); $despues = tiene_gps($ruta);
    [$ancho, $alto] = getimagesize($ruta); $exif = @exif_read_data($ruta); $giro = (int) ($exif['Orientation'] ?? 0);
    // La mitad izquierda de la foto es azul: girada 90° a la derecha, queda arriba.
    $color = imagecolorsforindex($gd = imagecreatefromjpeg($ruta), imagecolorat($gd, 10, 5)); $arribaAzul = $color['blue'] > $color['red'];
    unlink($ruta); echo wp_json_encode([$antes, $limpia, $despues, $ancho, $alto, $giro, $arribaAzul]);`);
  assert.deepEqual(JSON.parse(salida), [true, true, false, 20, 40, 0, true]);
});

test('medios: el JPEG limpio conserva su perfil de color', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\limpiar_metadatos; use function Almanzora\\Astro\\perfil_de_color_jpeg;
    ob_start(); imagejpeg(imagecreatetruecolor(8, 8)); $jpeg = ob_get_clean();
    $perfil = "\\xFF\\xE2" . pack('n', 2 + 12 + 2 + 9) . "ICC_PROFILE\\0\\x01\\x01" . 'perfil-p3';
    $ruta = get_temp_dir() . 'almanzora-icc-' . wp_generate_password(8, false) . '.jpg';
    file_put_contents($ruta, "\\xFF\\xD8" . $perfil . substr($jpeg, 2));
    $limpia = limpiar_metadatos($ruta, 'image/jpeg'); $queda = file_get_contents($ruta); unlink($ruta);
    echo wp_json_encode([$limpia, strpos($queda, 'perfil-p3') !== false, getimagesizefromstring($queda)[0] ?? null]);`);
  assert.deepEqual(JSON.parse(salida), [true, true, 8]);
});

test('medios: una imagen dañada se sube si no lleva GPS y se rechaza si lo lleva', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$dir = get_temp_dir(); $azar = wp_generate_password(8, false);
    $rota = $dir . "almanzora-rota-$azar.jpg"; $cortada = $dir . "almanzora-cortada-$azar.jpg"; $webp = $dir . "almanzora-webp-$azar.webp";
    file_put_contents($rota, 'no es una foto'); file_put_contents($cortada, base64_decode('${fotoCortada().toString('base64')}'));
    file_put_contents($webp, base64_decode('${webpDanado().toString('base64')}'));
    $subir = fn (string $ruta, string $tipo = 'image/jpeg') => apply_filters('wp_handle_upload', ['file' => $ruta, 'url' => '', 'type' => $tipo], 'upload');
    $a = $subir($rota); $b = $subir($cortada); $c = $subir($webp, 'image/webp'); @unlink($rota); @unlink($cortada); @unlink($webp);
    echo wp_json_encode([isset($a['error']), $b['error'] ?? null, $c['error'] ?? null]);`);
  const [errorRota, errorCortada, errorWebp] = JSON.parse(salida);
  assert.equal(errorRota, false);
  assert.match(errorCortada ?? '', /GPS/);
  assert.match(errorWebp ?? '', /GPS/);
});

/** El TIFF del EXIF de la foto de prueba, con su GPS. */
const tiffConGps = () => { const { fin, tiff } = bloqueExif(); return fotoMovil.subarray(tiff, fin); };
/** Un TIFF mínimo sin GPS: solo la orientación. */
const tiffSinGps = () => Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0]);
/** Una caja ISOBMFF, como las de HEIC y AVIF. */
function caja(tipo, ...partes) {
  const cuerpo = Buffer.concat(partes.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1'))));
  const largo = Buffer.alloc(4); largo.writeUInt32BE(8 + cuerpo.length);
  return Buffer.concat([largo, Buffer.from(tipo), cuerpo]);
}
/** Un HEIC sin imagen con el EXIF como lo guarda el iPhone: desplazamiento, «Exif\0\0» y el TIFF. */
const heic = (tiff) => Buffer.concat([caja('ftyp', 'heic\0\0\0\0mif1heic'), caja('mdat', Buffer.from([0, 0, 0, 6]), 'Exif\0\0', tiff)]);
/** Un AVIF sin imagen con la ubicación en su XMP. */
const avifXmp = () => Buffer.concat([caja('ftyp', 'avif\0\0\0\0mif1avif'), caja('mdat',
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="37,14.5N" exif:GPSLongitude="1,51.2W"/></rdf:RDF></x:xmpmeta>')]);
/** Un PNG sin imagen con el EXIF en su bloque «eXIf». */
function pngExif(tiff) {
  const bloque = (tipo, datos) => { const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); return Buffer.concat([l, Buffer.from(tipo), datos, Buffer.alloc(4)]); };
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloque('eXIf', tiff), bloque('IEND', Buffer.alloc(0))]);
}

test('medios: HEIC, AVIF o PNG con GPS se rechazan, y sin GPS entran', { skip: !SSH }, () => {
  const b64 = (b) => b.toString('base64');
  const salida = wpcli('eval', `$dir = get_temp_dir(); $azar = wp_generate_password(8, false);
    $subir = function (string $nombre, string $datos, string $tipo) use ($dir, $azar) {
      $ruta = $dir . "almanzora-$azar-$nombre"; file_put_contents($ruta, base64_decode($datos));
      $r = apply_filters('wp_handle_upload', ['file' => $ruta, 'url' => '', 'type' => $tipo], 'upload');
      $queda = file_exists($ruta); @unlink($ruta); return [$r['error'] ?? null, $queda];
    };
    echo wp_json_encode([$subir('a.heic', '${b64(heic(tiffConGps()))}', 'image/heic'), $subir('b.avif', '${b64(avifXmp())}', 'image/avif'),
      $subir('c.png', '${b64(pngExif(tiffConGps()))}', 'image/png'), $subir('d.heic', '${b64(heic(tiffSinGps()))}', 'image/heic')]);`);
  const [conHeic, conAvif, conPng, sinHeic] = JSON.parse(salida);
  for (const [error, queda] of [conHeic, conAvif, conPng]) {
    assert.match(error ?? '', /GPS/);
    assert.equal(queda, false, 'el fichero con GPS se queda en el servidor');
  }
  assert.deepEqual(sinHeic, [null, true]);
});

test('medios: una foto demasiado grande para limpiarla entra si no lleva GPS y se rechaza si lo lleva', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$dir = get_temp_dir(); $azar = wp_generate_password(8, false);
    // Como si no cupiera en memoria: GD no la abre, porque se pararía PHP con el fichero ya en uploads.
    add_filter('almanzora_foto_cabe', '__return_false');
    $con = $dir . "almanzora-grande-$azar.jpg"; file_put_contents($con, base64_decode('${fotoMovil.toString('base64')}'));
    $sin = $dir . "almanzora-grande-sin-$azar.jpg"; ob_start(); imagejpeg(imagecreatetruecolor(8, 8)); $antes = ob_get_clean(); file_put_contents($sin, $antes);
    $subir = fn (string $ruta) => apply_filters('wp_handle_upload', ['file' => $ruta, 'url' => '', 'type' => 'image/jpeg'], 'upload');
    $a = $subir($con); $b = $subir($sin); $quedaCon = file_exists($con); $igual = file_get_contents($sin) === $antes; @unlink($con); @unlink($sin);
    echo wp_json_encode([$a['error'] ?? null, $quedaCon, $b['error'] ?? null, $igual]);`);
  const [errorCon, quedaCon, errorSin, igual] = JSON.parse(salida);
  assert.match(errorCon ?? '', /GPS/);
  assert.equal(quedaCon, false);
  assert.equal(errorSin, null);
  assert.equal(igual, true, 'la foto sin GPS se ha tocado');
});

test('medios: el título y el pie de agencia (IPTC) llegan a WordPress aunque el fichero quede limpio', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\tiene_gps; require_once ABSPATH . 'wp-admin/includes/image.php';
    $ruta = get_temp_dir() . 'almanzora-iptc-' . wp_generate_password(8, false) . '.jpg';
    file_put_contents($ruta, base64_decode('${fotoMovil.toString('base64')}'));
    $iptc = fn (int $campo, string $valor) => "\\x1C\\x02" . chr($campo) . pack('n', strlen($valor)) . $valor;
    file_put_contents($ruta, iptcembed($iptc(5, 'Titular de agencia') . $iptc(120, 'Pie de EFE en Vera') . $iptc(110, 'EFE') . $iptc(116, 'EFE 2026'), $ruta));
    $r = apply_filters('wp_handle_upload', ['file' => $ruta, 'url' => '', 'type' => 'image/jpeg'], 'upload');
    $m = wp_read_image_metadata($ruta); getimagesize($ruta, $info); $gps = tiene_gps($ruta); unlink($ruta);
    echo wp_json_encode([$r['error'] ?? null, $m['title'] ?? null, $m['caption'] ?? null, $m['credit'] ?? null, $m['copyright'] ?? null, isset($info['APP13']), $gps]);`);
  assert.deepEqual(JSON.parse(salida), [null, 'Titular de agencia', 'Pie de EFE en Vera', 'EFE', 'EFE 2026', false, false]);
});

test('medios: crédito y licencia se guardan y el crédito llega a la noticia', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\datos_noticia;
    global $wpdb; $wpdb->query('START TRANSACTION');
    $noticia = (int) $wpdb->get_var("select p.ID from {$wpdb->posts} p join {$wpdb->postmeta} m on m.post_id = p.ID and m.meta_key = '_thumbnail_id' where p.post_type = 'post' and p.post_status = 'publish' order by p.post_date desc limit 1");
    $foto = (int) get_post_thumbnail_id($noticia);
    $guardar = fn (array $campos) => apply_filters('attachment_fields_to_save', ['ID' => $foto, 'post_type' => 'attachment'], $campos);
    $guardar(['almanzora_credito' => 'EFE / Juan', 'almanzora_licencia' => 'agencia', 'almanzora_licencia_hasta' => '2027-01-31']);
    $credito = datos_noticia($noticia)['fotoCredito'] ?? null; $licencia = get_post_meta($foto, 'almanzora_licencia', true);
    $guardar(['almanzora_credito' => 'EFE / Juan', 'almanzora_licencia' => 'robada', 'almanzora_licencia_hasta' => '']);
    $robada = get_post_meta($foto, 'almanzora_licencia', true);
    $campos = apply_filters('attachment_fields_to_edit', [], get_post($foto));
    $tres = isset($campos['almanzora_credito'], $campos['almanzora_licencia'], $campos['almanzora_licencia_hasta']);
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$credito, $licencia, $robada, $tres]);`);
  assert.deepEqual(JSON.parse(salida), ['EFE / Juan', 'agencia', '', true]);
});

/** PHP de prueba: el primer administrador como usuario actual. */
const COMO_ADMIN = `$admin = get_users(['role' => 'administrator', 'number' => 1, 'orderby' => 'ID'])[0]; wp_set_current_user($admin->ID);`;
/** PHP de prueba: un falso para wp_remote_*; guarda [url, args] en $visto y contesta $respuesta. */
const FALSO_HTTP = `$visto = null;
  add_filter('pre_http_request', function ($pre, $args, $url) use (&$visto, &$respuesta, &$codigoFalso) {
    $visto = [$url, $args];
    return ['headers' => [], 'body' => $respuesta, 'response' => ['code' => $codigoFalso ?: 200, 'message' => 'OK'], 'cookies' => [], 'filename' => null];
  }, 10, 3);`;

test('medios IA: sin sesión no se pide nada', async () => {
  const r = await pedir('/wp-json/almanzora/v1/medios/1/alt', { metodo: 'POST' });
  assert.equal(r.status, 401);
});

test('medios IA: el texto alternativo se pide al frente con la clave y una foto pequeña', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\frente;
    global $wpdb; $wpdb->query('START TRANSACTION'); ${COMO_ADMIN}
    $ruta = get_temp_dir() . 'almanzora-alt-' . wp_generate_password(8, false) . '.jpg';
    imagejpeg(imagecreatetruecolor(1200, 800), $ruta, 80);
    $id = wp_insert_attachment(['post_mime_type' => 'image/jpeg', 'post_title' => 'Prueba alt', 'post_status' => 'inherit'], $ruta);
    $respuesta = '{"alt":"Un pastor con ovejas"}'; ${FALSO_HTTP}
    $temporales = fn () => count(glob(get_temp_dir() . '*') ?: []); $antes = $temporales();
    $r = rest_do_request(new WP_REST_Request('POST', "/almanzora/v1/medios/$id/alt"));
    $sinRestos = $temporales() === $antes;
    $cuerpo = json_decode((string) ($visto[1]['body'] ?? ''), true); $img = (string) ($cuerpo['imagen'] ?? '');
    $tam = @getimagesizefromstring((string) base64_decode(substr($img, (int) strpos($img, ',') + 1)));
    $clave = hash_equals((string) getenv('ALMANZORA_CLAVE_GESTOR'), (string) ($visto[1]['headers']['x-almanzora-clave'] ?? ''));
    $guardado = get_post_meta($id, '_wp_attachment_image_alt', true);
    $wpdb->query('ROLLBACK'); @unlink($ruta);
    echo wp_json_encode([$r->get_status(), $r->get_data()['alt'] ?? null, ($visto[0] ?? '') === frente() . '/api/gestor/alt', $clave,
      str_starts_with($img, 'data:image/jpeg;base64,'), strlen($img) <= 400000, ($tam[0] ?? 9999) <= 768, $guardado, $sinRestos]);`);
  // El último: la copia reducida no deja ficheros en la carpeta temporal.
  assert.deepEqual(JSON.parse(salida), [200, 'Un pastor con ovejas', true, true, true, true, true, 'Un pastor con ovejas', true]);
});

test('medios IA: transcribir pide el texto a la web con la clave, rechaza lo grande y lo guarda (16-dic)', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{transcribir_audio, frente};
    global $wpdb; $wpdb->query('START TRANSACTION'); ${COMO_ADMIN}
    $dir = get_temp_dir(); $azar = wp_generate_password(8, false);
    $peque = $dir . "almanzora-audio-$azar.mp3"; file_put_contents($peque, str_repeat("\\0", 1024));
    $grande = $dir . "almanzora-grande-$azar.mp3"; $f = fopen($grande, 'w'); ftruncate($f, 19 * 1048576); fclose($f);
    $alta = fn (string $ruta) => wp_insert_attachment(['post_mime_type' => 'audio/mpeg', 'post_title' => 'Audio', 'post_status' => 'inherit'], $ruta);
    $a = $alta($peque); $b = $alta($grande); $direccion = wp_get_attachment_url($a);
    $respuesta = '{"texto":"Hola desde el pleno"}'; ${FALSO_HTTP}
    $estado = fn ($r) => is_wp_error($r) ? (int) ($r->get_error_data()['status'] ?? 0) : 200;
    $guardado = (string) getenv('ALMANZORA_FRENTE'); putenv('ALMANZORA_FRENTE');
    $sin = $estado(transcribir_audio($a)); $sinLlamar = $visto === null;
    putenv("ALMANZORA_FRENTE=$guardado");
    $g = $estado(transcribir_audio($b)); $sinSubir = $visto === null;
    $p = $estado(transcribir_audio($a));
    $descripcion = get_post_field('post_content', $a);
    $cuerpo = json_decode((string) ($visto[1]['body'] ?? ''), true);
    $clave = hash_equals((string) getenv('ALMANZORA_CLAVE_GESTOR'), (string) ($visto[1]['headers']['x-almanzora-clave'] ?? ''));
    $respuesta = '{"error":"sin saldo"}'; $codigoFalso = 402; $s = transcribir_audio($a);
    $saldo = is_wp_error($s) ? $s->get_error_message() : '';
    $wpdb->query('ROLLBACK'); @unlink($peque); @unlink($grande);
    echo wp_json_encode([$sin, $sinLlamar, $g, $sinSubir, $p, $descripcion, ($visto[0] ?? '') === frente() . '/api/gestor/transcribir',
      $clave, ($cuerpo['audio'] ?? null) === $direccion, stripos(wp_json_encode($visto), 'groq') === false,
      str_contains($saldo, 'saldo') && !str_contains($saldo, 'otra vez')]);`);
  // Sin la web configurada no se llama a nadie; lo que pasa de 18 MB no se sube.
  // Sin saldo en OpenRouter se dice eso, no «inténtalo otra vez».
  assert.deepEqual(JSON.parse(salida), [503, true, 413, true, 200, 'Hola desde el pleno', true, true, true, true, true]);
});

test('medios IA: más de 60 peticiones por minuto se frenan', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\limite_ia;
    global $wpdb; $wpdb->query('START TRANSACTION'); ${COMO_ADMIN}
    $r = []; for ($i = 0; $i < 61; $i++) { $r[] = limite_ia($admin->ID); }
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([count(array_filter(array_slice($r, 0, 60))), end($r)]);`);
  assert.deepEqual(JSON.parse(salida), [60, false]);
});

test('páginas: se convierten las especiales y no las secciones', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\bloques_de_elementor; use function Almanzora\\Astro\\convertir_pagina;
    $b = fn (int $id) => (string) bloques_de_elementor($id);
    [$cuevas, $antas, $canteros, $indice] = [$b(23127), $b(21714), $b(16598), $b(19476)];
    echo wp_json_encode([
      // El flipbook pasa a su atajo, que Astro convierte en el libro (16-dic); antes era solo el PDF.
      str_contains($cuevas, '<!-- wp:shortcode -->' . chr(10) . '[aal_flipbook id="23131"]' . chr(10) . '<!-- /wp:shortcode -->') && !str_contains($cuevas, '<!-- wp:file'),
      str_contains($antas, 'antas2026.pdf'),
      str_contains($canteros, '.pdf') && str_contains($canteros, '<!-- wp:embed') && str_contains($canteros, '"providerNameSlug":"youtube"'),
      str_contains($indice, '[aa_ediciones coleccion="2026"]'),
      convertir_pagina(2393, false) === 'no-convertible', convertir_pagina(17957, false) === 'no-convertible',
      convertir_pagina(2085, false) === 'sin-elementor']);`);
  assert.deepEqual(JSON.parse(salida), [true, true, true, true, true, true, true]);
});

test('páginas: convertir guarda bloques, aparta a Elementor y no se repite', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\convertir_pagina;
    global $wpdb; $wpdb->query('START TRANSACTION');
    // Nada sale a la red: si algo lo intenta (el aviso de Rank Math a IndexNow), queda apuntado.
    $salidas = []; add_filter('pre_http_request', function ($pre, $args, $url) use (&$salidas) { $salidas[] = $url; return new WP_Error('prueba', 'sin red'); }, 10, 3);
    // Desde la tarea 10 la página ya está convertida: aquí vuelve a como la dejó Elementor (sin la marca ni los bloques).
    update_post_meta(23127, '_elementor_edit_mode', 'builder'); delete_post_meta(23127, '_almanzora_convertida');
    $wpdb->update($wpdb->posts, ['post_content' => ''], ['ID' => 23127]); clean_post_cache(23127);
    $primera = convertir_pagina(23127, true); $segunda = convertir_pagina(23127, true);
    $contenido = get_post_field('post_content', 23127); $modo = get_post_meta(23127, '_elementor_edit_mode', true);
    $datos = get_post_meta(23127, '_elementor_data', true) !== '';
    $lista = rest_do_request(new WP_REST_Request('GET', '/almanzora/v1/paginas'))->get_data();
    $sale = in_array(23127, array_column(is_array($lista) ? $lista : [], 'id'), true);
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$primera, $segunda, str_contains($contenido, '[aal_flipbook id="23131"]'), $modo === '', $datos, $sale, $salidas]);`);
  // El último: ninguna petición a la red al guardar.
  assert.deepEqual(JSON.parse(salida), ['convertida', 'ya', true, true, true, true, []]);
});

test('autores antiguos: usuario y nombre de la web de WordPress, solo con la clave de la web (20-dic)', { skip: !SSH }, async () => {
  const r = await pedir('/wp-json/almanzora/v1/autores-antiguos');
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  const lista = JSON.parse(r.cuerpo);
  assert.ok(lista.every((par) => Array.isArray(par) && par.length === 2 && par.every((x) => typeof x === 'string')));
  assert.ok(lista.some(([usuario, nombre]) => usuario === 'joseignaciodom' && nombre === 'JOSÉ IGNACIO DOMÍNGUEZ'));
  // Sin la clave, nada: la API pública no da nombres de usuario (seguridad.php).
  const sin = wpcli('eval', "echo rest_do_request(new WP_REST_Request('GET', '/almanzora/v1/autores-antiguos'))->get_status();");
  assert.equal(sin.trim().split('\n').at(-1), '401');
});

test('páginas: el listado público solo trae páginas de bloques', async () => {
  const r = await pedir('/wp-json/almanzora/v1/paginas');
  assert.equal(r.status, 200);
  const slugs = JSON.parse(r.cuerpo).map((p) => p.slug);
  assert.ok(slugs.includes('aviso-legal'), 'falta aviso-legal');
  // marau-9-aniversario no se puede convertir: se queda siempre en Elementor.
  assert.ok(!slugs.includes('marau-9-aniversario'), 'sale una página que sigue en Elementor');
  assert.ok(!slugs.includes('themencode-pdf-viewer'), 'sale una página clásica');
});

test('cuadernillos: el atajo pinta tarjetas', { skip: !SSH }, () => {
  const html = wpcli('eval', `echo do_shortcode('[aa_ediciones coleccion="2026"]');`);
  assert.equal(html.split('class="almanzora-cuadernillo"').length - 1, 10);
  assert.ok(!/<script|<style/i.test(html), 'lleva scripts o estilos en línea');
});

/** Los plugins que retira configurar.php y los que tienen que seguir activos. */
const RETIRADOS = [
  'elementor/elementor.php', 'pro-elements/pro-elements.php', 'anywhere-elementor/anywhere-elementor.php',
  'actualidad-post-grid-ultra/actualidad-post-grid-ultra.php', 'independent-analytics-pro/iawp.php',
  'code-snippets-pro/code-snippets.php', 'code-snippets/code-snippets.php',
  'cookie-law-info/cookie-law-info.php', 'wp-rocket/wp-rocket.php', 'gp-premium/gp-premium.php', 'imagify/imagify.php',
  'ithemes-security-pro/ithemes-security-pro.php', 'seo-by-rank-math-pro/rank-math-pro.php',
];
const SE_QUEDAN = [
  'advanced-custom-fields/acf.php', 'publishpress-authors/publishpress-authors.php', 'post-types-order/post-types-order.php',
  'seriously-simple-podcasting/seriously-simple-podcasting.php', 'seriously-simple-stats/seriously-simple-stats.php',
  'seo-by-rank-math/rank-math.php',
  'wp-mail-smtp-pro/wp_mail_smtp.php', 'duplicate-post/duplicate-post.php',
  'aa-ediciones-especiales/aa-ediciones-especiales.php', 'actualidad-almanzora-flipbook/actualidad-almanzora-flipbook.php',
  'almanzora-astro/almanzora-astro.php',
];

test('plugins: solo quedan los que hacen falta', { skip: !SSH }, () => {
  const salida = wpcli('eval', `require_once ABSPATH . 'wp-admin/includes/plugin.php';
    $retirados = ${JSON.stringify(RETIRADOS)}; $quedan = ${JSON.stringify(SE_QUEDAN)};
    echo wp_json_encode([
      'retiradosActivos' => array_values(array_filter($retirados, 'is_plugin_active')),
      'quedanApagados' => array_values(array_filter($quedan, fn ($p) => !is_plugin_active($p))),
    ]);`);
  assert.deepEqual(JSON.parse(salida), { retiradosActivos: [], quedanApagados: [] });
});

test('escritorio: el CSS de ACF sigue en el editor', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} set_current_screen('post'); do_action('admin_enqueue_scripts', 'post.php');
    echo wp_json_encode(wp_style_is('almanzora-escritorio'));`);
  assert.equal(JSON.parse(salida), true);
});

test('publicidad: el código de red avisa de las cookies', { skip: !SSH }, () => {
  const html = wpcli('eval', `${COMO_ADMIN} ob_start(); \\Almanzora\\Astro\\pantalla_publicidad(); echo ob_get_clean();`);
  assert.ok(html.includes('Código de red'), 'la prueba no ve el campo de código de red');
  assert.ok(html.includes('Si este código pone cookies (AdSense y otras redes), antes de activarlo hace falta el aviso de cookies: díselo a quien mantiene la web.'),
    'falta el aviso de cookies junto al código de red');
});

test('publicidad: la pantalla carga su script compilado', { skip: !SSH }, () => {
  const salida = wpcli('eval', `${COMO_ADMIN} \\Almanzora\\Astro\\registrar_pantalla_publicidad();
    $s = wp_scripts()->registered['almanzora-publicidad'] ?? null; $f = WP_PLUGIN_DIR . '/almanzora-astro/build/publicidad.js';
    echo wp_json_encode([$s ? str_ends_with($s->src, '/build/publicidad.js') : null, $s && is_readable($f) && $s->ver === (string) filemtime($f),
      $s ? array_values(array_intersect(['wp-element', 'wp-api-fetch'], $s->deps)) : null, isset(wp_styles()->registered['almanzora-publicidad'])]);`);
  assert.deepEqual(JSON.parse(salida), [true, true, ['wp-element', 'wp-api-fetch'], true]);
});

test('estadísticas: una imagen renombrada el mismo día lleva el nombre nuevo en sus cifras', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\guardar_lote;
    global $wpdb; $wpdb->query('START TRANSACTION'); $dia = gmmktime(10, 0, 0, 6, 17, 2030);
    $c = fn ($empresa, $url) => ['centro-5' => ['anunciante' => '', 'formato' => 'pequeno', 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40,
      'modificado' => 1, 'piezas' => [['id' => 'paaaaaa', 'tipo' => 'image', 'url' => $url, 'empresa' => $empresa,
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true]]]];
    $lote = [['t' => 'anuncios', 'huella' => str_repeat('c', 64), 'a' => [['slot' => 'centro-5', 'pieza' => 'paaaaaa', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 1]]]];
    update_option('aa_astro_anuncios', $c('Variado', 'https://cms.actualidadalmanzora.es/vieja.jpg')); guardar_lote($lote, $dia);
    update_option('aa_astro_anuncios', $c('Óptica Vera', 'https://cms.actualidadalmanzora.es/nueva.jpg')); guardar_lote($lote, $dia);
    $fila = $wpdb->get_row("select empresa, imagen, impresiones from {$wpdb->prefix}almanzora_anuncios_piezas where fecha = '2030-06-17' and pieza = 'paaaaaa'", ARRAY_N);
    $wpdb->query('ROLLBACK'); echo wp_json_encode($fila);`);
  assert.deepEqual(JSON.parse(salida), ['Óptica Vera', 'nueva.jpg', '2']);
});

test('publicidad: una campaña vieja que solo tenía código de red respeta sus fechas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\convertir_campana_vieja;
    $red = fn ($x) => convertir_campana_vieja('der-1', $x + ['anunciante' => 'Red', 'html' => '<ins></ins>', 'activo' => true])['activo'];
    $hoy = wp_date('Y-m-d');
    echo wp_json_encode([$red(['fin' => '2020-01-31']), $red(['inicio' => '2099-01-01']), $red(['inicio' => '2020-01-01', 'fin' => '2099-12-31']),
      $red(['fin' => $hoy]), $red([]), convertir_campana_vieja('der-1', ['html' => '<ins></ins>', 'activo' => false])['activo']]);`);
  assert.deepEqual(JSON.parse(salida), [false, false, true, true, true, false]);
});

test('publicidad: la copia de antes de convertir guarda la opción tal cual estaba', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    update_option('aa_astro_anuncios', 'roto', false); delete_option('aa_astro_anuncios_forma'); delete_option('aa_astro_anuncios_v1');
    Almanzora\\Astro\\migrar_anuncios(); $copia = get_option('aa_astro_anuncios_v1'); $ahora = get_option('aa_astro_anuncios');
    $wpdb->query('ROLLBACK'); echo wp_json_encode([$copia, $ahora]);`);
  assert.deepEqual(JSON.parse(salida), ['roto', []]);
});

test('publicidad: un guardado espera a que acabe otro, para no pisarse', { skip: !SSH }, async () => {
  // Otro guardado «en marcha»: un proceso que solo tiene cogido el cerrojo unos segundos, sin escribir nada.
  const { execFile } = await import('node:child_process');
  const cerrojo = `global $wpdb; $n = $wpdb->prefix . Almanzora\\Astro\\CERROJO_PUBLICIDAD;`;
  const otro = new Promise((resolver) => execFile('ssh', [SSH, '/root/migracion-almanzora/wp.sh', 'eval',
    `'${cerrojo} echo $wpdb->get_var($wpdb->prepare("SELECT GET_LOCK(%s, 5)", $n)); sleep(6); $wpdb->get_var($wpdb->prepare("SELECT RELEASE_LOCK(%s)", $n));'`],
    { timeout: 120_000 }, (error, salida) => resolver(error ? 'error' : salida.trim())));
  // Este guardado espera a ver el cerrojo cogido, guarda dentro de una transacción y la deshace.
  const salida = wpcli('eval', `${COMO_ADMIN} ${cerrojo}
    for ($i = 0; $i < 200 && !$wpdb->get_var($wpdb->prepare('SELECT IS_USED_LOCK(%s)', $n)); $i++) { usleep(100000); }
    $visto = (bool) $wpdb->get_var($wpdb->prepare('SELECT IS_USED_LOCK(%s)', $n));
    $wpdb->query('START TRANSACTION'); $m = (int) ((array) get_option('aa_astro_anuncios', []))['centro-8']['modificado'] ?? 0;
    $r = new WP_REST_Request('PUT', '/almanzora/v1/publicidad/centro-8'); $r->set_header('content-type', 'application/json');
    $r->set_body(wp_json_encode(['campana' => null, 'modificado' => $m])); $t = microtime(true); $s = rest_do_request($r)->get_status();
    $espera = microtime(true) - $t; $wpdb->query('ROLLBACK'); echo wp_json_encode([$visto, $s, $espera]);`);
  const [visto, estado, espera] = JSON.parse(salida);
  assert.equal(await otro, '1', 'el otro proceso tuvo el cerrojo');
  assert.ok(visto, 'el cerrojo estaba cogido al empezar a guardar');
  assert.equal(estado, 200);
  assert.ok(espera >= 2, `el guardado no esperó (${espera.toFixed(2)} s)`);
});

test('los audios se pueden oír y medir desde la web, que está en otro dominio', async () => {
  // El reproductor de la web pasa el sonido por un analizador para pintar las barras.
  // Sin este permiso el navegador le da silencio y no se oye nada (15-dic).
  const origen = { origin: FRENTE };
  const [ep] = JSON.parse((await pedir('/wp-json/wp/v2/podcast?per_page=1&_fields=id,meta,download_link')).cuerpo);
  const descarga = await pedir(new URL(ep.download_link).pathname, { cabeceras: origen });
  assert.equal(descarga.status, 302);
  assert.equal(descarga.headers['access-control-allow-origin'], '*', 'la descarga del episodio');
  const mp3 = new URL(ep.meta.audio_file).pathname;
  const entero = await pedir(mp3, { metodo: 'HEAD', cabeceras: origen });
  assert.equal(entero.status, 200);
  assert.equal(entero.headers['access-control-allow-origin'], '*', 'el MP3');
  const trozo = await pedir(mp3, { cabeceras: { ...origen, range: 'bytes=0-1023' } });
  assert.equal(trozo.status, 206);
  assert.equal(trozo.headers['access-control-allow-origin'], '*', 'el MP3 por trozos, como lo pide el navegador');
  // El permiso es solo para los audios: el resto de cms sigue cerrado a otras webs.
  assert.equal((await pedir('/wp-login.php', { cabeceras: origen })).headers['access-control-allow-origin'], undefined);
  assert.equal((await pedir('/wp-includes/images/blank.gif', { metodo: 'HEAD', cabeceras: origen })).headers['access-control-allow-origin'], undefined);
});
