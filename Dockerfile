# Imagen del portal para Coolify.
#
# Dos etapas: la primera instala y construye, la segunda se queda sólo con lo
# necesario para servir. Sin separarlas, la imagen final arrastraría las
# dependencias de compilación y todo el código fuente, que ni se usan ni deben
# viajar al servidor.

# Node con versión exacta, la misma en las dos etapas. Con «26-alpine» lo que se
# despliega dependía del día de la construcción y no se veía en el repo; así se
# sabe qué parches lleva (26.15.0 ya trae el arreglo de Brotli, CVE-2026-111497,
# que llegó en la 26.12.1). Se sube a mano con cada versión de seguridad de
# Node que tenga más de 7 días; scripts/probar-imagen.mjs vigila el mínimo.
FROM node:26.15.0-alpine AS build
WORKDIR /app

# Misma versión de npm que la que escribió package-lock.json.
#
# La imagen trae la suya, y va por delante de la del portátil. Dos versiones de
# npm no resuelven igual las dependencias opcionales: la nueva esperaba tres
# paquetes que la vieja no había apuntado en el candado, y `npm ci` —que exige
# que candado y package.json coincidan al milímetro— se plantó. Fijándola aquí,
# quien lee el candado es siempre quien lo escribió, y la imagen base puede
# seguir recibiendo parches de Node sin romper la construcción.
ARG NPM_VERSION=11.21.3
RUN npm install --global npm@${NPM_VERSION}

# Las dependencias se copian antes que el código: mientras package.json no
# cambie, Docker reutiliza la capa de npm y la construcción tarda segundos en
# vez de minutos.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# La URL pública hace falta AL CONSTRUIR, no al arrancar: es cuando Astro
# congela los canónicos, el RSS y el sitemap. Sin declararla aquí, la variable
# de Coolify no llega hasta el `npm run build` —Docker descarta los build-arg
# que el Dockerfile no nombra— y las tres cosas salen apuntando a
# http://localhost:4321, que es lo que estaba pasando.
#
# En Coolify hay que marcarla además como variable de construcción («Build
# Variable?»); si sólo está como variable de entorno, llega al servidor pero no
# al build, y el síntoma es exactamente el mismo.
ARG SITE_URL
ENV SITE_URL=$SITE_URL

# El build sale a buscar las noticias a WordPress y Blogger para congelar la
# portada, así que el contenedor necesita red en esta etapa.
RUN npm run build


# Las dependencias de producción, en su propia etapa: así npm no tiene que estar en
# la imagen que corre (auditoría del 18-dic, hallazgo 25). La misma versión de npm
# que en la etapa de construcción, por lo mismo; `--omit=dev` deja fuera lo que
# sólo hacía falta para construir.
FROM node:26.15.0-alpine AS dependencias
WORKDIR /app
ARG NPM_VERSION=11.21.3
RUN npm install --global npm@${NPM_VERSION}
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force


FROM node:26.15.0-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
# 0.0.0.0 y no localhost: dentro de un contenedor, escuchar sólo en localhost
# deja el servidor inalcanzable desde fuera aunque el puerto esté publicado.
ENV HOST=0.0.0.0
ENV PORT=4321

# El portal sólo necesita node. Fuera los gestores de paquetes que trae la imagen
# base (npm, npx, corepack y yarn): quien llegara a ejecutar algo dentro no tendría
# con qué instalar nada.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

COPY package.json ./
COPY --from=dependencias /app/node_modules ./node_modules

COPY --from=build /app/dist ./dist
# El servidor propio, que pone las cabeceras de seguridad delante de todo.
COPY --from=build /app/servidor.mjs ./servidor.mjs
# Y lo que carga: los ficheros de /_astro/ de versiones anteriores (servidor/astroAnteriores.mjs).
COPY --from=build /app/servidor ./servidor
# Aquí se copiaba certs/, con la CA de la base gestionada que había antes. La
# base es ahora propia y va en la misma red, sin TLS: la conexión se pide en
# claro con `?sslmode=disable` en DATABASE_URL y no se lee ningún certificado.
#
# El camino con TLS sigue en src/lib/db.ts, que es donde tiene que estar. El día
# que la base vuelva a estar fuera hará falta su CA, y entonces se vuelve a
# copiar la carpeta aquí: son tres líneas, y tenerlas puestas mientras tanto
# sólo servía para que alguien creyera que se está verificando algo.

# Auditoría de metadatos del archivo de medios.
#
# Viaja en la imagen porque es una herramienta de PRODUCCIÓN: lo que audita son
# las fotos del volumen, que sólo existen en el servidor. Fuera de aquí no hay
# nada que revisar, y un script de mantenimiento que no se puede ejecutar donde
# está el problema no sirve de nada.
#
#     docker exec <contenedor> node scripts/auditar-exif.mjs
#
# Se copian los dos ficheros exactos y no las carpetas enteras: el resto de
# `scripts/` importa cosas del gestor que no están en esta etapa, así que
# copiarlo todo dejaría en la imagen media docena de scripts que fallarían al
# arrancar. Node 26 lee el .ts directamente, sin compilarlo.
COPY --from=build /app/scripts/auditar-exif.mjs ./scripts/auditar-exif.mjs
COPY --from=build /app/src/lib/medios/exif.ts ./src/lib/medios/exif.ts

# Fotos reducidas (/foto/…): una carpeta con volumen propio en Coolify
# («fotos-reducidas», montado aquí) para que no se pierdan al redesplegar. En el
# temporal del contenedor se perdían todas en cada despliegue, y cada foto se
# rehacía la primera vez que alguien la veía (1,4-1,9 s una de la agenda).
#
# La carpeta se crea en la imagen y es de `node`: Docker estrena el volumen con
# el dueño que la carpeta tenga aquí, y sin eso el proceso no podría escribir.
# Si el volumen falta (en local, o en un servidor nuevo antes de crearlo), todo
# funciona igual: las copias van a la capa del contenedor y se pierden al
# redesplegar, como antes. El tope (FOTOS_TOPE_MB, 300) se vuelve a contar
# desde el disco tras cada arranque.
ENV FOTOS_DIR=/var/cache/almanzora-fotos
RUN mkdir -p /var/cache/almanzora-fotos && chown node:node /var/cache/almanzora-fotos

EXPOSE 4321

# Comprobación de salud: si el proceso sigue vivo pero no sirve, Coolify lo
# reinicia en vez de dejar el portal caído esperando a que alguien lo mire.
# /salud no pregunta a WordPress: un gestor lento no tumba la web (src/pages/salud.ts).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:4321/salud || exit 1

# El portal NO corre como root.
#
# Es la diferencia entre un fallo y un desastre. Este proceso recibe ficheros de
# fuera —la redacción sube fotos y audios al volumen— y escribe en disco; si
# alguna vez se le escapa algo por ahí, siendo root eso es el contenedor entero,
# y siendo `node` es un usuario sin permisos que sólo puede tocar lo suyo.
#
# `node:26-alpine` ya trae el usuario `node` (uid 1000) creado; sólo hay que
# usarlo. La aplicación no necesita root para nada: escucha en el 4321, que está
# por encima de los puertos privilegiados, y no instala nada al arrancar.
#
# EL VOLUMEN DE MEDIOS TIENE QUE PERTENECERLE. Está montado desde el anfitrión,
# así que sus permisos NO los decide este fichero: si el volumen es de root, la
# subida de fotos empezará a fallar con EACCES en cuanto se despliegue esto. En
# el servidor, una vez:
#
#     chown -R 1000:1000 <ruta del volumen en el anfitrión>
#
# Lo que ya está subido se sigue LEYENDO igual pase lo que pase; lo que exige el
# cambio de dueño es poder escribir.
USER node

# servidor.mjs y no dist/server/entry.mjs: arrancar el segundo directamente
# sirve el portal igual pero sin ninguna cabecera de seguridad, y nadie lo
# notaría.
CMD ["node", "./servidor.mjs"]
