# Imagen del portal para Coolify.
#
# Dos etapas: la primera instala y construye, la segunda se queda sólo con lo
# necesario para servir. Sin separarlas, la imagen final arrastraría las
# dependencias de compilación y todo el código fuente, que ni se usan ni deben
# viajar al servidor.

FROM node:24-alpine AS build
WORKDIR /app

# Las dependencias se copian antes que el código: mientras package.json no
# cambie, Docker reutiliza la capa de npm y la construcción tarda segundos en
# vez de minutos.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# El build sale a buscar las noticias a WordPress y Blogger para congelar la
# portada, así que el contenedor necesita red en esta etapa.
RUN npm run build


FROM node:24-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
# 0.0.0.0 y no localhost: dentro de un contenedor, escuchar sólo en localhost
# deja el servidor inalcanzable desde fuera aunque el puerto esté publicado.
ENV HOST=0.0.0.0
ENV PORT=4321

# `--omit=dev` deja fuera lo que sólo hacía falta para construir.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
# Certificado de la CA de Aiven. No es secreto y va versionado; sin él, la
# conexión con la base no puede verificarse.
COPY --from=build /app/certs ./certs

EXPOSE 4321

# Comprobación de salud: si el proceso sigue vivo pero no sirve, Coolify lo
# reinicia en vez de dejar el portal caído esperando a que alguien lo mire.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:4321/ || exit 1

CMD ["node", "./dist/server/entry.mjs"]
