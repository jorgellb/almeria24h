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

### 2. Rebuild programado

El contenido se refresca al desplegar, así que hay que redesplegar cada hora:

1. Vercel → Project Settings → Git → **Deploy Hooks**. Crea uno sobre `main`.
2. GitHub → Settings → Secrets and variables → Actions → New secret:
   `VERCEL_DEPLOY_HOOK_URL` con la URL del hook.
3. Listo: `.github/workflows/rebuild.yml` lo dispara cada hora.

Dos avisos sobre el cron de GitHub Actions: se ejecuta con retraso variable
cuando hay cola, y **se desactiva solo tras 60 días sin actividad en el repo**
(GitHub avisa por email; se reactiva desde la pestaña Actions).

Para forzar una actualización ya: pestaña Actions → *Rebuild programado de
noticias* → Run workflow.

### 3. Radio (pendiente de acción)

El stream responde en `http://94.177.245.40:8000/actualidadalmanzora` y **no
tiene HTTPS**. En una web servida por HTTPS el navegador bloquea el audio por
mixed content, así que el reproductor no sonará hasta resolverlo. Opciones:

1. **Poner TLS en el Icecast** — lo mejor si controlas el servidor.
2. **Proxy en Cloudflare Workers** — `proxy-radio/worker.js`, ya escrito.
   Una función de Vercel no vale: corta la emisión al llegar a su límite de
   duración.

Después, apunta `PUBLIC_RADIO_STREAM_URL` a la URL HTTPS resultante.

## Comandos

| Comando | Acción |
| :-- | :-- |
| `npm install` | Instala dependencias |
| `npm run dev` | Servidor local en `localhost:4321` |
| `npm run build` | Build de producción a `./dist/` (hace red: ingiere noticias) |
| `npm run preview` | Previsualiza el build |
