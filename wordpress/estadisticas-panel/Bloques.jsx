import { Bloque, Reparto, Vacio } from './Comunes.jsx';
import { NOMBRE_DISPOSITIVO, anchoBarra, nombreHueco, nombreIdioma, nombrePais, numero, porcentaje } from './logica.js';

export function Secciones({ secciones }) {
  return <Bloque titulo="Secciones"><Reparto reparto={secciones} /></Bloque>;
}

export function Procedencia({ procedencias, referentes }) {
  return (
    <Bloque titulo="De dónde llegan" ancho>
      <div className="aa-est-columnas">
        <div>
          <h3 className="aa-est-subtitulo">Por tipo</h3>
          <Reparto reparto={procedencias} />
        </div>
        <div>
          <h3 className="aa-est-subtitulo">Webs que enlazan</h3>
          <Reparto reparto={referentes} />
        </div>
      </div>
    </Bloque>
  );
}

export function Campanas({ campanas }) {
  return (
    <Bloque titulo="Campañas">
      {campanas.length ? (
        <table className="aa-est-tabla">
          <thead><tr><th>Fuente</th><th>Medio</th><th>Campaña</th><th className="aa-est-num">Sesiones</th></tr></thead>
          <tbody>
            {campanas.map((c) => (
              <tr key={`${c.fuente}|${c.medio}|${c.campana}`}>
                <td>{c.fuente}</td><td>{c.medio ?? '—'}</td><td>{c.campana ?? '—'}</td>
                <td className="aa-est-num">{numero(c.sesiones)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Vacio texto="Ninguna visita con etiquetas de campaña. Para medir un enlace, añádele ?utm_source=…&utm_medium=…&utm_campaign=… al compartirlo." />
      )}
    </Bloque>
  );
}

export function DondeEstan({ paises, regiones, ciudades }) {
  if (!paises.total && !regiones.total && !ciudades.total) {
    return (
      <Bloque titulo="Dónde están" ancho>
        <Vacio texto="Todavía no hay datos de lugar: llegarán cuando la web esté detrás de Cloudflare." />
      </Bloque>
    );
  }
  return (
    <Bloque titulo="Dónde están" ancho>
      <div className="aa-est-columnas aa-est-tres">
        <div><h3 className="aa-est-subtitulo">Países</h3><Reparto reparto={paises} nombre={nombrePais} /></div>
        <div><h3 className="aa-est-subtitulo">Regiones</h3><Reparto reparto={regiones} /></div>
        <div><h3 className="aa-est-subtitulo">Ciudades</h3><Reparto reparto={ciudades} /></div>
      </div>
      <p className="aa-est-nota">Aproximado: sale de la dirección de internet, y con datos móviles mucha gente aparece en la capital.</p>
    </Bloque>
  );
}

const ORDEN_DISPOSITIVOS = ['Móvil', 'Escritorio', 'Tablet'];

export function ConQueLeen({ dispositivos, navegadores, sistemas, idiomas }) {
  const valor = (etiqueta) => dispositivos.filas.find((f) => f.etiqueta === etiqueta)?.valor ?? 0;
  if (![dispositivos, navegadores, sistemas, idiomas].some((r) => r.total || r.sinDato)) {
    return <Bloque titulo="Con qué leen" ancho><Vacio /></Bloque>;
  }
  return (
    <Bloque titulo="Con qué leen" ancho>
      {dispositivos.total ? (
        <div className="aa-est-dispositivos">
          {ORDEN_DISPOSITIVOS.map((d) => (
            <div key={d} className={`aa-est-dispositivo aa-est-dispositivo-${d === 'Móvil' ? 'movil' : d.toLowerCase()}`}>
              <p className="aa-est-cifra-valor">{porcentaje(valor(d) / dispositivos.total)}</p>
              <p className="aa-est-cifra-nombre">{NOMBRE_DISPOSITIVO[d]}</p>
            </div>
          ))}
        </div>
      ) : (
        <Vacio />
      )}
      <div className="aa-est-columnas aa-est-tres">
        <div><h3 className="aa-est-subtitulo">Navegadores</h3><Reparto reparto={navegadores} tope={6} /></div>
        <div><h3 className="aa-est-subtitulo">Sistemas</h3><Reparto reparto={sistemas} tope={6} /></div>
        <div><h3 className="aa-est-subtitulo">Idiomas</h3><Reparto reparto={idiomas} tope={6} nombre={nombreIdioma} /></div>
      </div>
    </Bloque>
  );
}

function TablaPublicidad({ filas, conHueco }) {
  if (!filas.length) return <Vacio />;
  const maximo = Math.max(...filas.map((f) => f.impresiones));
  return (
    <table className="aa-est-tabla">
      <thead>
        <tr>
          {conHueco && <th>Hueco</th>}
          <th>Anunciante</th><th>Impresiones</th><th className="aa-est-num">Clics</th><th className="aa-est-num">Proporción de clics</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={`${f.hueco ?? ''}|${f.anunciante}`}>
            {conHueco && <td>{nombreHueco(f.hueco)}</td>}
            <td>{f.anunciante || '—'}</td>
            <td>
              <span className="aa-est-celda-barra">
                <span className="aa-est-barra" aria-hidden="true">
                  <span className="aa-est-relleno" style={{ width: `${anchoBarra(f.impresiones, maximo)}%` }} />
                </span>
                <span className="aa-est-num">{numero(f.impresiones)}</span>
              </span>
            </td>
            <td className="aa-est-num">{numero(f.clics)}</td>
            <td className="aa-est-num">{porcentaje(f.ctr, 1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Publicidad({ anunciantes, huecos, desde, csv }) {
  return (
    <Bloque titulo="Publicidad" ancho>
      {anunciantes.length || huecos.length ? (
        <>
          <h3 className="aa-est-subtitulo">Por anunciante</h3>
          <TablaPublicidad filas={anunciantes} />
          <h3 className="aa-est-subtitulo">Por hueco</h3>
          <TablaPublicidad filas={huecos} conHueco />
        </>
      ) : (
        <Vacio />
      )}
      <form className="aa-est-csv" method="post" action={csv.url}>
        <input type="hidden" name="action" value="almanzora_csv_publicidad" />
        <input type="hidden" name="_wpnonce" value={csv.nonce} />
        <label>Desde <input type="date" name="desde" defaultValue={desde} /></label>
        <label>Hasta <input type="date" name="hasta" defaultValue={csv.hoy} /></label>
        <button type="submit" className="aa-est-boton">Descargar CSV de publicidad</button>
      </form>
    </Bloque>
  );
}
