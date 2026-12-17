import { Bloque, Vacio } from './Comunes.jsx';
import { duracion, numero, porcentaje } from './logica.js';
import { useState } from '../comun/react-de-wordpress.js';

const A_LA_VISTA = 10;

/** Las noticias más leídas del periodo: diez a la vista y el resto al pedirlas. */
export function MasLeido({ paginas }) {
  const [todas, setTodas] = useState(false);
  if (!paginas.length) return <Bloque titulo="Lo más leído"><Vacio /></Bloque>;
  const vistas = todas ? paginas : paginas.slice(0, A_LA_VISTA);
  return (
    <Bloque titulo="Lo más leído">
      <ol className="aa-est-lista">
        {vistas.map((p, i) => (
          <li className="aa-est-noticia" key={p.ruta}>
            <span className="aa-est-puesto" aria-hidden="true">{i + 1}</span>
            <div className="aa-est-noticia-texto">
              <p className="aa-est-noticia-titulo" title={p.titulo ?? p.ruta}>{p.titulo ?? p.ruta}</p>
              <p className="aa-est-meta">
                {[
                  p.seccion,
                  // Las visitas de la web antigua no saben hasta dónde se leyó.
                  p.profundidadMedia !== null && `leído hasta ${porcentaje(p.profundidadMedia / 100)}`,
                  duracion(p.segundosMedia),
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <span className="aa-est-vistas">{numero(p.visitas)}</span>
          </li>
        ))}
      </ol>
      {paginas.length > A_LA_VISTA && (
        <button type="button" className="aa-est-boton" onClick={() => setTodas(!todas)} aria-expanded={todas ? 'true' : 'false'}>
          {todas ? `Ver solo las ${A_LA_VISTA}` : `Ver las ${paginas.length}`}
        </button>
      )}
    </Bloque>
  );
}
