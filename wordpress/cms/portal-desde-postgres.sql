-- El portal configurado en el Astro con Postgres, en la forma que lee
-- `wp almanzora portal importar`. Solo lee. Uso (desde el repo):
--
--   ssh galeon 'docker exec -i vodcs07vf0l4suoriusvgjis sh -c '\''psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'\''' \
--     < wordpress/cms/portal-desde-postgres.sql | ssh galeon '/root/migracion-almanzora/wp.sh almanzora portal importar -'
--
-- Las claves pasan a los nombres de `AjustesSitio`, y `portada_slug` se
-- queda fuera: en WordPress la apertura la decide la entrada fijada. Las
-- fotos de las campañas pasan a servirse desde cms, que tiene la misma
-- carpeta de subidas.
with claves(pg, wp) as (
  values
    ('logo_alto_escritorio', 'logoAltoEscritorio'), ('logo_alto_movil', 'logoAltoMovil'), ('logo_alto_pie', 'logoAltoPie'),
    ('aemet_municipio', 'aemetMunicipio'), ('portada_estilo', 'portadaEstilo'), ('portada_contraste_color', 'portadaContrasteColor'),
    ('director', 'director'), ('descripcion_diario', 'descripcionDiario'), ('radio_frecuencia', 'radioFrecuencia'),
    ('contacto_email', 'contactoEmail'), ('contacto_telefono', 'contactoTelefono'),
    ('titular_razon_social', 'titularRazonSocial'), ('titular_nif', 'titularNif'), ('titular_domicilio', 'titularDomicilio'),
    ('legal_revision', 'legalRevision')
),
subidas(antes, ahora) as (
  values ('https://www.actualidadalmanzora.es/wp-content/uploads/', 'https://cms.actualidadalmanzora.es/wp-content/uploads/')
)
select json_build_object(
  'ajustes', (
    select coalesce(json_object_agg(c.wp, a.valor order by c.wp), '{}'::json)
    from ajustes a join claves c on c.pg = a.clave
  ),
  'videos', (
    select coalesce(json_agg(json_build_object('titulo', v.titulo, 'url', 'https://www.youtube.com/watch?v=' || v.youtube_id)
                             order by v.orden, v.id), '[]'::json)
    from videos v where v.activo
  ),
  'anuncios', (
    select coalesce(json_object_agg(s.id, json_build_object(
      'anunciante', coalesce(s.advertiser, ''),
      'destino', coalesce(s.href, ''),
      'apertura', coalesce(s.destino, 'auto'),
      'formato', s.formato,
      'medios', (
        select coalesce(json_agg(json_build_object(
          'tipo', m.pieza->>'type',
          'url', replace(m.pieza->>'url', sb.antes, sb.ahora),
          'poster', replace(m.pieza->>'poster', sb.antes, sb.ahora)
        ) order by m.n), '[]'::json)
        from jsonb_array_elements(s.media) with ordinality as m(pieza, n), subidas sb
      ),
      'html', coalesce(s.html, ''),
      'rotacionMs', s.rotation_ms,
      'activo', s.active,
      'inicio', '',
      'fin', ''
    ) order by s.id), '{}'::json)
    from ad_slots s
    where jsonb_array_length(s.media) > 0 or coalesce(s.html, '') <> ''
  )
);
