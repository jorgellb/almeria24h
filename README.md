# Actualidad Almanzora · Astro y WordPress

La redacción publica desde WordPress. El servidor de Astro convierte las
entradas y los podcasts públicos en las páginas del rediseño; todo se pinta en
el servidor, con la caché de Cloudflare delante. Para probarlo con Node.js 26
basta ejecutar `npm ci` y `npm run dev -- --background` con `WORDPRESS_URL`
apuntando a un WordPress (el de producción está tras Cloudflare Access).

**[Guía de redacción, pruebas y despliegue](WORDPRESS.md)** ·
[Servidor y Coolify](docs/servidor-nuevo.md) ·
[Plugin del gestor](wordpress/almanzora-astro/)

## Referencia histórica del gestor PostgreSQL

La documentación que sigue corresponde a la versión anterior de Almería 24h.
El panel anterior queda disponible al configurar exclusivamente `DATABASE_URL`
y omitir `WORDPRESS_URL`. La portada, el RSS y el sitemap ahora se sirven bajo
demanda con ambos gestores. Los pasos de Coolify y los webhooks que se
describen a continuación no son necesarios para WordPress.

<details>
<summary>Documentación del proyecto original</summary>

Portal de noticias y radio online de Almería. **El diario escribe lo suyo**: el
contenido sale de su propio gestor, en `/admin`, sobre una base de Postgres.

Hasta hace poco no era así. Esto nació como agregador de dos cabeceras
—actualidadalmanzora.es en WordPress y almeriahoy.com en Blogger— y las ingería
en cada build. El archivo de Actualidad Almanzora se volcó aquí entero (1.507
entradas y 1.775 ficheros), Almería Hoy quedó fuera, y con ello desapareció la
ingesta: ni `src/lib/sources/`, ni el workflow que preguntaba cada diez minutos
si había novedades. Se cuenta porque el código conserva la forma de entonces
—el tipo `Article`, la deduplicación— y sin este párrafo no se entiende por qué.

## Cómo funciona

Mitad congelada y mitad viva, a propósito:

- **La portada es estática.** Se arma en el build y ahí se queda, que es lo que
  la hace instantánea. Quien pide el siguiente build es el propio panel al
  publicar (`src/lib/cms/reconstruir.ts`), porque es lo único que sabe cuándo
  hay algo nuevo.
- **Lo demás se pinta en el servidor**: las fichas de entrada, los archivos de
  sección, la Agenda, el podcast y el panel. Se marcan una a una con
  `export const prerender = false`.
- Los anuncios y los ajustes del sitio se leen en caliente, así que cambiarlos
  en el panel no exige desplegar.

```
src/lib/
├── cms/               # el gestor: entradas, categorías, medios, usuarios…
│   ├── entradas.ts    #   altas, bajas y consultas del archivo
│   ├── buscar.ts      #   el buscador, sin tildes y en dos pasos
│   ├── sanitize.ts    #   lista blanca del HTML que escribe la redacción
│   └── reconstruir.ts #   pide el despliegue cuando se publica
├── news.ts            # la portada y sus bandas, sobre lo del gestor
├── adminAuth.ts       # sesión del panel y quién puede hacer qué
├── stats/             # analítica propia, sin cookies ni terceros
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
| `DATABASE_URL` | Postgres del gestor. Si la base va sin TLS —la del propio servidor—, tiene que llevar `?sslmode=disable`. |
| `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` | Entrada al panel. |
| `DEPLOY_HOOK_URL`, `DEPLOY_HOOK_TOKEN` | Redespliegue al publicar (ver 2). |
| `ANTHROPIC_API_KEY` | Redactor de guardia, con Claude Haiku 5.5. Sólo de ejecución. Sin ella, o si falla, contesta la reserva gratuita de OpenRouter. |
| `OPENROUTER_API_KEY` | Agente comercial, texto alternativo de las fotos, transcripciones y reserva del redactor de guardia. |
| `TURNSTILE_SECRET`, `TURNSTILE_HOSTNAMES` | Comprobación anti-robots (Cloudflare Turnstile) de contacto, asistente comercial y asistente de noticias. La clave secreta es la del widget «Actualidad Almanzora — formularios» (la pública va en `src/lib/turnstile-navegador.ts`); `TURNSTILE_HOSTNAMES` = `www.actualidadalmanzora.es`, nunca `localhost` en producción. Sin la clave no se comprueba nada (en local). |
| `PUBLIC_RADIO_STREAM_URL` | URL HTTPS del stream (ver abajo). |

> El tiempo no necesita clave: se pide a MET Norway (`src/lib/tiempoMet.ts`), que
> no tiene cupo diario por servidor. Open-Meteo, que se usó antes, sí lo tiene, y otra
> aplicación de galeon lo agotaba. `AEMET_API_KEY` era de cuando lo servía AEMET,
> no la lee nadie y la que hay está caducada. MET pide que la web se identifique:
> lo hace con `SITE_URL`.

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
—y al cambiar el estilo o el color de la portada— llama a `pedirReconstruccion`
(`src/lib/cms/reconstruir.ts`), que hace un POST a `DEPLOY_HOOK_URL` con
`DEPLOY_HOOK_TOKEN` como Bearer.

La URL sale de la aplicación en Coolify, sección «Webhooks»
(`.../api/v1/deploy?uuid=<uuid>&force=false`), y el token de «Keys & Tokens» →
«API tokens». **Las dos van como variables de ejecución, no como «Build
Variable»**: al revés que `SITE_URL`, porque éstas se usan en caliente y una
`DEPLOY_HOOK_URL` presente al construir puede quedarse incrustada en el paquete.

Sin `DEPLOY_HOOK_URL` no se pide nada, y el panel lo dice en ámbar en vez de
callarse: antes anunciaba «Guardado» y prometía un despliegue que nunca ocurría,
que desde el panel es indistinguible de que la función esté rota. Hay un minuto de espera entre
peticiones, así que guardar tres veces seguidas no encadena tres builds: la
última queda en cola y sale al vencer la espera. **Aplaza, no descarta** —antes
las descartaba, y la segunda pieza de una ráfaga podía quedarse fuera de portada
sin que nada lo dijera.

### 2 bis. Quién puede hacer qué

Cada persona entra con su usuario, y hay dos papeles:

| | Editor | Administrador |
| :-- | :--: | :--: |
| Escribir, publicar, papelera, medios, podcast, categorías | ✅ | ✅ |
| Elegir la apertura de portada | ✅ | ✅ |
| Estadísticas | ✅ | ✅ |
| Usuarios (altas, bajas, contraseñas, papeles) | — | ✅ |
| Publicidad | — | ✅ |
| Ajustes del sitio (director, datos registrales, logo) | — | ✅ |

La publicidad es de administración porque un hueco admite HTML de red
publicitaria y eso se sirve tal cual en todas las páginas del diario.

Lo decide el servidor (`requireRol`, en `src/lib/adminAuth.ts`), no el panel: la
API se alcanza con `curl` y esconder una pestaña no protege nada. El panel sólo
oculta lo que no se va a poder hacer, para no ofrecer un botón que responde 403.

**Dar de baja a alguien surte efecto en menos de un minuto**, sin esperar a que
caduque su sesión: cada petición comprueba contra la tabla que quien trae la
cookie sigue estando de alta.

La contraseña maestra (`ADMIN_PASSWORD`, sin usuario) sigue entrando y siempre
como administradora. Es la salida de emergencia: no depende de que la base
responda ni de que quede alguien con mando en la tabla.

Aquí hubo un workflow que cada diez minutos preguntaba a Actualidad Almanzora y
a Almería Hoy si habían publicado algo, y desplegaba sólo en ese caso. Se retiró
al dejar de ingerir: el diario ya no vigila fuentes ajenas, publica lo suyo, y
sabe exactamente cuándo hay algo nuevo porque lo escribe él.

### 3. Radio (pendiente de acción)

El stream responde en `http://94.177.245.40:8000/actualidadalmanzora` y **no
tiene HTTPS**. En una web servida por HTTPS el navegador bloquea el audio por
mixed content, así que el reproductor no sonará hasta resolverlo. Opciones:

1. **Poner TLS en el Icecast** — lo mejor si controlas el servidor.
2. **Un proxy delante con HTTPS** (el Worker de la época de Vercel se retiró el
   20-dic sin haberse usado).

Mientras no haya ninguna de las dos, el portal hace de puente él mismo en
`src/pages/radio/stream.ts`: pide el audio por HTTP y lo reenvía por HTTPS, así
que la radio suena. Tiene un coste, y conviene saberlo: cada oyente mantiene una
conexión abierta contra el contenedor durante todo el rato que escucha.

Después, apunta `PUBLIC_RADIO_STREAM_URL` a la URL HTTPS resultante.

## Publicidad

14 huecos de 300×600 (`izq-1`…`izq-7` y `der-1`…`der-7`) definidos en
`src/data/ads.ts`.

**Para poner un anuncio no hace falta tocar el código**: se hace en
`/admin` → Publicidad, que guarda en la base y se ve en menos de un minuto sin
desplegar. Lo de abajo es la forma de la creatividad, que es la misma que rellena
el panel:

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
| `npm run build` | Build de producción a `./dist/` (necesita la base: congela la portada) |
| `npm run preview` | Previsualiza el build |
| `npm run check` | Comprueba tipos en todo el proyecto |

</details>
