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

### 1. Vercel

Importa el repo. El preset de Astro detecta todo solo (`astro build` → `dist`).
Comprueba que la versión de Node del proyecto sea **22.x o superior**
(Settings → General → Node.js Version), como pide `engines` en `package.json`.

Variables de entorno (Settings → Environment Variables):

| Variable | Para qué |
| :-- | :-- |
| `SITE_URL` | Sólo si usas dominio propio. Si no, se deduce de Vercel. |
| `PUBLIC_RADIO_STREAM_URL` | URL HTTPS del stream (ver abajo). |

### 2. Que se actualice al publicar

El contenido se congela en cada build, así que hay que redesplegar cuando las
fuentes publican. Hay dos vías, y conviene tener las dos:

**a) Aviso inmediato desde WordPress.** Sube
`wordpress/almeria24h-deploy-hook.php` a `wp-content/mu-plugins/` en
actualidadalmanzora.es y define la URL del hook en `wp-config.php`. Al publicar
una noticia avisa a Vercel y la portada se rehace en un par de minutos. Los
avisos se agrupan para que guardar una entrada varias veces no encadene builds.

**b) Comprobación periódica.** Almería Hoy es Blogger y no tiene webhooks, así
que hay que preguntar. `.github/workflows/rebuild.yml` mira cada 10 minutos si
alguna fuente ha publicado algo que la web todavía no tiene y **sólo entonces**
despliega. La comparación la hace `scripts/check-updates.mjs` contra el
`/rss.xml` de la propia web, de modo que no hay estado que guardar ni caché que
caduque, y un build fallido se reintenta solo al ciclo siguiente.

Configuración:

1. Vercel → Project Settings → Git → **Deploy Hooks**. Crea uno sobre `main`.
2. GitHub → Settings → Secrets and variables → Actions:
   - Secret `VERCEL_DEPLOY_HOOK_URL` con la URL del hook.
   - Variable `SITE_URL` con la URL pública (p. ej. `https://almeria24h.es`).

Dos avisos sobre el cron de GitHub Actions: se ejecuta con retraso variable
cuando hay cola, y **se desactiva solo tras 60 días sin actividad en el repo**
(GitHub avisa por email; se reactiva desde la pestaña Actions). Por eso el
workflow incluye además una reconstrucción diaria incondicional.

Para forzar una actualización ya: pestaña Actions → *Actualizar noticias* →
Run workflow → marcar «Desplegar aunque no haya noticias nuevas».

### 3. Radio (pendiente de acción)

El stream responde en `http://94.177.245.40:8000/actualidadalmanzora` y **no
tiene HTTPS**. En una web servida por HTTPS el navegador bloquea el audio por
mixed content, así que el reproductor no sonará hasta resolverlo. Opciones:

1. **Poner TLS en el Icecast** — lo mejor si controlas el servidor.
2. **Proxy en Cloudflare Workers** — `proxy-radio/worker.js`, ya escrito.
   Una función de Vercel no vale: corta la emisión al llegar a su límite de
   duración.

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
