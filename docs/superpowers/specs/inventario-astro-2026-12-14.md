# Inventario de Astro (repo ActualidadAL, rama codex/wordpress-astro 1c095b0; main bc28df3) — 14-dic-2026

Modo: `src/lib/wordpress/cliente.ts` → WORDPRESS_URL; sin ella y con DATABASE_URL = Postgres; sin ninguna = www.actualidadalmanzora.es. En modo WP, middleware: /admin→wp-admin, /admin/* y /api/admin/* 404, /api/stats/registro 204, /api/contacto 404, /entrada/<slug> 301 → /<slug>/. Todo prerender=false (@astrojs/node, servidor.mjs).

| # | Función | Postgres | En la rama WP |
|---|---|---|---|
| 1 | Entradas (borrador/programada, papelera, versiones, SEO por entrada meta_*/canonical/noindex, relacionadas manuales, imagen_alt) | entradas, entrada_categoria, entrada_versiones | Lectura por wp/v2/posts; se pierden relacionadas y SEO por entrada |
| 2 | Categorías/menú (orden, visible, padre, SEO) | categorias | wp/v2/categories; menú fijo en código (data/categorias.ts enMenu) |
| 3 | Portada: apertura (portada_slug / sticky), 7 maquetas, color Contraste, bloques Opinión/Entrevista/Mancomunidad/FESTEJOS, vista previa | ajustes | sticky + plugin; sin vista previa |
| 4 | Vídeos de portada (YouTube, sugerencias del canal) | videos | opción aa_astro_videos (sin sugerencias) |
| 5 | Publicidad 22 huecos izq-1..7, der-1..7, centro-1..8 (HTML de red, rotation_ms, active, destino) | ad_slots | parcial: aa_astro_anuncios (sin HTML, rotación, active, destino) |
| 6 | Estadísticas propias: beacon /api/stats/registro (vistas, salida con segundos y profundidad, impresiones y clics de anuncios), sin cookies, sal diaria, retención 400/800 días, país por cabeceras x-vercel-ip-* (vacías fuera de Vercel) | estadisticas_sal/_sesiones/_visitas/_anuncios | apagadas, sin sustituto |
| 7 | Archivo de medios propio /img: quitar EXIF/GPS, marca de agua, recortes con foco, caras/OCR (WASM), duplicados, color, crédito/licencia con caducidad, usos, papelera 30 días | medios, medios_papelera | no; biblioteca de WP |
| 8 | Alt con IA (OpenRouter visión, borrador) | — | se pierde |
| 9 | Transcripción de audios (Groq Whisper; TRANSCRIPCION_*) a medios.transcripcion | medios | se pierde |
| 10 | Podcast: /podcast, feed /feed/podcast/ (lo genera Astro), /podcast-download/<id>/<nombre> | episodios | wp/v2/podcast (SSP meta audio_file, duration…); descarga = 307 |
| 11 | Contacto (señuelo + límite; guarda, NO envía correo; PanelContactos) | contactos | mailto:, /api/contacto 404 |
| 11b | Agente comercial (OpenRouter, no guarda) | — | sigue activo |
| 12 | Ajustes (logo, municipio tiempo, portada, director, descripción, frecuencia, contacto, datos registrales, revisión legal) | ajustes | plugin cubre 7 de 16 |
| 13 | Usuarios/login del panel (cookie HMAC, ADMIN_PASSWORD) | usuarios | usuarios de WP |
| 14 | Asistente «Modo Servicio» para lectores (explicar fácil, traducir en/de/fr/nl, preguntar a la pieza o al archivo; 10/min) | asistente_cache | activo sin caché (paga cada vez); archivo limitado a 120 piezas |
| 15 | Lectura en voz alta (speechSynthesis) | — | no afecta |
| 16 | Radio (Icecast 94.177.245.40:8000, puente HTTPS /radio/stream, estado) | — | no afecta |
| 17 | Tiempo (Open-Meteo; AEMET retirado) | ajuste municipio | municipio fijo |
| 18 | Agenda (The Events Calendar de turismolevantealmeriense.es) | — | no afecta |
| 19 | Búsqueda, RSS, sitemap | — | posts?search=, getNews, indiceWP |
| 20 | Deploy hook (Coolify) | — | sobra |

Panel Astro: Redacción (Estadísticas, Portada, Contactos, Vídeos, Entradas, Medios, Podcast, Categorías); Dirección (Publicidad, Usuarios, Ajustes).
Rutas: /entrada/<slug> (Postgres; importadas con -aa<idWP>), /<slug>/ (WP), /noticia/<slug> 301, /pueblos-cat/<slug> 301, /podcast-download, /feed/podcast/, /podcasts/actualidad-almanzora. Hueco: /entrada/<x>-aa<id> en modo WP → /<x>-aa<id>/ → 404 (falta quitar -aa<id>).
Plugin de la rama: wordpress/almanzora-astro/ («Portada Astro»: estilo, color, vídeos ≤40; admin: datos públicos, 22 anuncios con URLs de medios); opciones aa_astro_ajustes/_videos/_anuncios; GET /wp-json/almanzora/v1/portal público; Astro lo lee con WORDPRESS_PORTAL=1 (caché 30 s).
