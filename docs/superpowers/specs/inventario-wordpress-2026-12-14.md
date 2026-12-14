# Inventario del WordPress (copia en cms, 14-dic-2026)

## Contenido y tipos
- post (1.749 publ. + 35 borradores), page (30 + 5 borr. + 3 priv.), podcast/SSP (689; ~36 al mes: «Informativo dd/mm/aaaa» diario y «Agenda Cultural»), attachment (3.591).
- actividad (CPT de ACF, 3; taxonomía `pueblo` de ACF con campo imagen) — REST sí (rest_base por defecto).
- aa_edicion «Cuadernillos» (10; taxonomía aa_coleccion «2026») — plugin propio aa-ediciones-especiales, shortcode [aa_ediciones]; NO en REST.
- aal_flipbook (5) — plugin propio actualidad-almanzora-flipbook (+ widget Elementor), shortcodes [aal_flipbook]/[actualidad_flipbook]; NO en REST.
- advanced_ads (4 «Horizontal 1-4»): restos de un plugin que ya no está.
- Taxonomías: category (40; jerarquía «pueblos-cat» con 14 municipios como hijas; «noticias-cat» en 1.455), post_tag (19, casi vacías), series (1: actualidad-almanzora, 689), author (PublishPress Authors), pueblo, aa_coleccion.
- Comentarios: 0. Usuarios: 2 admin, 2 editor, 7 autor, 10 autores invitados (PublishPress). Roles extra: podcast_editor, podcast_manager.

## Campos ACF (ninguno expuesto en REST)
- Entradillas: entradilla_portada, entradilla_noticia (post)
- entrevista: entrevistado, entrevistado_texto (post)
- Firma: autor_de_la_noticia (post)
- opinion: autor (post)
- Posts Relacionados: posts_relacionados (relationship, post)
- Respuesta noticia: respuesta_noticia (post_object, post)
- Actividades: Titular_anucio (post)
- Img dest cat Actividades: imagen_destacada_pubelos (taxonomía pueblo)

## Code Snippets activos (todos de presentación; en sin cabeza pasan a Astro o sobran)
- #5 Podcast automático: en cada noticia pinta arriba el podcast del mismo día («Informativo» primero). Sin cron.
- #6 Posts relacionados ACF: tarjetas al final de la noticia.
- #7 Mejorar botones ACF: CSS del escritorio (se queda).
- #10 CORS para PDFs: cabeceras CORS para .pdf de *.actualidadalmanzora.es (lo necesitará Astro si lee PDF de cms).
- #11 Mancomunidad: etiqueta «Mancomunidad» en el título (filtro the_title: ensucia el título en REST, se ve en la API).

## Páginas (30) — casi todas Elementor
- Portada /pagina-de-inicio/ (Elementor + plantillas), secciones (noticias, agricultura, turismo, sucesos, cultura, mancomunidad, actividades, opinión) con plantillas de Elementor.
- Especiales 2026 en Elementor: ferias (Cuevas, Huércal-Overa, Vera, Antas), fiestas (San Miguel, Turre, patronales Antas/Garrucha/Vera), fotos carnaval, «canteros y caciques Macael», «fiestas y celebraciones» ([aa_ediciones]), marau 9 aniversario, accidentes de trenes.
- informativos (Elementor), informativo-del-dia, legales (privacidad, aviso legal, cookies), visores PDF themencode (restos).
- Menús: Principal (8 secciones), Legal (3).

## Publicidad
- sidebar-1 y sidebar-2: 7 + 7 plantillas de Elementor (14 posiciones laterales). «publicidad home vera». Sin plugin de anuncios ni estadísticas de clics en WP.

## Plugins (activos)
- Propios: aa-ediciones-especiales, actualidad-almanzora-flipbook, actualidad-post-grid-ultra (rejilla de Elementor; sobra en sin cabeza).
- Contenido: ACF, PublishPress Authors, Seriously Simple Podcasting (+Stats), Post Types Order, Duplicate Post, Code Snippets (+Pro).
- SEO: Rank Math (+Pro; módulos: sitemap, news-sitemap, redirections (0), rich-snippet, instant-indexing, analytics, image-seo…).
- Presentación (sobran sin cabeza): Elementor, PRO Elements, Anywhere Elementor, GeneratePress Pro + tema hijo, WP Rocket, Imagify (optimiza fotos: puede seguir siendo útil), CookieYes.
- Seguridad: iThemes/«Kadence» Security Pro + WP Cerber (mu-plugin). Correo: WP Mail SMTP Pro. Estadísticas: Independent Analytics Pro (~1,5 GB de la base; dejará de contar cuando los lectores vayan a Astro).

## Cómo se trabaja hoy
- Redacción publica desde el editor de bloques (autosaves desde 2 conexiones); sin contraseñas de aplicación ni integraciones externas; sin cron del sistema propio.
- Feed de podcast: /feed/podcast/ (sin URLs de Apple/Spotify guardadas en SSP).
