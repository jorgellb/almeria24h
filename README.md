# Almería 24h Noticias

Portal de noticias y radio online de Almería. El contenido no se escribe aquí:
se ingiere automáticamente de nuestros dos medios en cada build.

| Fuente | Tecnología | Endpoint |
| :-- | :-- | :-- |
| actualidadalmanzora.es | WordPress | `https://www.actualidadalmanzora.es/wp-json/wp/v2/posts` |
| almeriahoy.com | Blogger | `https://www.almeriahoy.com/feeds/posts/default?alt=json` |

> Ojo: almeriahoy.com **no es WordPress**. Su `/wp-json` redirige a otro host y
> devuelve HTML; la API válida es el feed GData de Blogger.

## Cómo funciona

Build estático. En cada despliegue, `src/lib/news.ts` pide las últimas 30
noticias a cada fuente, las normaliza a un tipo `Article` común, deduplica las
que publican los dos medios y genera:

- `/` — portada (SSR + hidratación React, indexable sin JavaScript)
- `/noticia/<slug>` — una página por noticia, con JSON-LD `NewsArticle`
- `/rss.xml` y `/sitemap.xml`

Si **una** fuente falla, el build continúa con la otra y lo avisa en el log. Si
fallan **las dos**, el build se aborta a propósito: así Vercel mantiene el
despliegue anterior con noticias reales en vez de publicar una web vacía.

```
src/lib/
├── news.ts            # agregador: dedup, orden, elección de portada
├── categories.ts      # etiquetas reales de cada medio → secciones del portal
├── sources/
│   ├── wordpress.ts   # adaptador Actualidad Almanzora
│   └── blogger.ts     # adaptador Almería Hoy
├── html.ts            # limpieza de HTML y entidades
├── format.ts          # fechas, "hace X", tiempo de lectura
└── slug.ts
```

## Puesta en marcha

### 1. Coolify

Se despliega como contenedor a partir del `Dockerfile`, y arranca por
`servidor.mjs` —nunca por `dist/server/entry.mjs` directamente, que sirve el
portal igual pero sin ninguna cabecera de seguridad.

Variables de entorno:

| Variable | Para qué |
| :-- | :-- |
| `SITE_URL` | **Obligatoria, y marcada como «Build Variable».** Ver el aviso de abajo. |
| `DATABASE_URL` | Postgres de Aiven, para el panel. |
| `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` | Entrada al panel. |
| `DEPLOY_HOOK_URL`, `DEPLOY_HOOK_TOKEN` | Redespliegue al publicar (ver 2). |
| `AEMET_API_KEY` | El tiempo en la cabecera. |
| `OPENROUTER_API_KEY` | Modo Servicio. Sin ella no aparece. |
| `PUBLIC_RADIO_STREAM_URL` | URL HTTPS del stream (ver abajo). |

> **`SITE_URL` tiene que estar disponible al construir, no sólo al arrancar.**
> Es cuando Astro congela los canónicos, el RSS y el sitemap. En Coolify hay que
> marcarla como variable de construcción; si sólo está como variable de entorno,
> llega al servidor pero no al `npm run build` y las tres cosas salen apuntando
> a `http://localhost:4321`.

El TLS lo termina el proxy de Coolify, así que la petición llega al contenedor
por HTTP plano. Astro sólo se cree las cabeceras `x-forwarded-*` de los dominios
declarados en `security.allowedDomains` (`astro.config.mjs`, derivado de
`SITE_URL`). Sin eso, `Astro.url` sale como `http://` y se rompen tres cosas a
la vez, en silencio: la cookie de sesión del panel pierde el flag `Secure`, el
cierre de sesión responde 403 y la analítica rechaza cada visita con 403.

La lista completa de variables, con explicación de cada una, está en
`.env.example`.

### 2. Que se actualice al publicar

La portada es estática: se arma en el build y ahí se congela. Las fichas de
entrada y los archivos de sección van por servidor y se refrescan solos, pero
una entrada nueva no aparecería en su banda de portada hasta el siguiente
despliegue.

De eso se encarga el propio panel: al publicar, editar o borrar una entrada
llama a `pedirReconstruccion` (`src/lib/cms/reconstruir.ts`), que pide el
despliegue a Coolify con `DEPLOY_HOOK_URL`. Hay un minuto de espera entre
peticiones, así que guardar tres veces seguidas no encadena tres builds.

Aquí hubo un workflow que cada diez minutos preguntaba a Actualidad Almanzora y
a Almería Hoy si habían publicado algo, y desplegaba sólo en ese caso. Se retiró
al dejar de ingerir: el diario ya no vigila fuentes ajenas, publica lo suyo, y
sabe exactamente cuándo hay algo nuevo porque lo escribe él.

### 3. Radio (pendiente de acción)

El stream responde en `http://94.177.245.40:8000/actualidadalmanzora` y **no
tiene HTTPS**. En una web servida por HTTPS el navegador bloquea el audio por
mixed content, así que el reproductor no sonará hasta resolverlo. Opciones:

1. **Poner TLS en el Icecast** — lo mejor si controlas el servidor.
2. **Proxy en Cloudflare Workers** — `proxy-radio/worker.js`, ya escrito.

Mientras no haya ninguna de las dos, el portal hace de puente él mismo en
`src/pages/radio/stream.ts`: pide el audio por HTTP y lo reenvía por HTTPS, así
que la radio suena. Tiene un coste, y conviene saberlo: cada oyente mantiene una
conexión abierta contra el contenedor durante todo el rato que escucha.

Después, apunta `PUBLIC_RADIO_STREAM_URL` a la URL HTTPS resultante.

## Publicidad

14 huecos de 300×600 (`izq-1`…`izq-7` y `der-1`…`der-7`) definidos en
`src/data/ads.ts`. Para poner un anuncio, rellena el hueco que toque:

```ts
// Creatividad propia
LEFT_RAIL[0].creative = {
  image: '/anuncios/muebles-vera.jpg',   // 300×600, en public/anuncios/
  href: 'https://cliente.es',
  alt: 'Muebles Vera',
};

// O código de una red (AdSense, Ad Manager…)
RIGHT_RAIL[0].html = '<ins class="adsbygoogle" …></ins>';
```

**Se sube una sola vez.** No hay inventario aparte para móvil: el mismo hueco
se coloca en el raíl o entre las noticias según el ancho de pantalla, y nunca
se ve dos veces a la vez.

| Ancho | `izq-*` | `der-*` |
| :-- | :-- | :-- |
| < 1400px | intercalado entre noticias | intercalado entre noticias |
| 1400 – 1799px | intercalado entre noticias | raíl derecho |
| ≥ 1800px | raíl izquierdo | raíl derecho |

El corte va por hueco y no global: como el raíl izquierdo necesita más ancho
que el derecho, entre 1400 y 1799px los `izq-*` siguen saliendo intercalados.
Si el corte fuera único, ese anunciante se quedaría sin impresiones en ese
tramo de pantallas.

En móvil se reparten por orden alternando raíles (`izq-1`, `der-1`, `izq-2`…),
de modo que los huecos que primero se ven en escritorio son también los que
antes aparecen en móvil.

Dos cosas más:

- **Un hueco sin creatividad no se pinta.** Si vendes cuatro, salen cuatro; no
  quedan cajas grises ni se estira la página.
- **Las posiciones en móvil son finitas.** Se coloca uno tras la apertura, uno
  a mitad de cada bloque de sección y otro al cerrarlo: con las secciones
  habituales salen unas 10-13 posiciones. Si se venden los 14 huecos, los
  últimos sólo se verían en pantallas anchas.

Para probar la colocación rápido hay una creatividad de ejemplo en
`public/anuncios/demo.svg`.

## Comandos

| Comando | Acción |
| :-- | :-- |
| `npm install` | Instala dependencias |
| `npm run dev` | Servidor local en `localhost:4321` |
| `npm run build` | Build de producción a `./dist/` (hace red: ingiere noticias) |
| `npm run preview` | Previsualiza el build |
