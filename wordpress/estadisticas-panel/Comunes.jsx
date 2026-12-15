import { anchoBarra, numero, porcentaje } from './logica.js';

export const VACIO = 'Todavía no hay datos.';

/** Un bloque de la pantalla: titular con su filete y el contenido debajo. */
export function Bloque({ titulo, ancho = false, children }) {
  return (
    <section className={ancho ? 'aa-est-bloque aa-est-ancho' : 'aa-est-bloque'}>
      <h2 className="aa-est-titulo">{titulo}</h2>
      {children}
    </section>
  );
}

export function Vacio({ texto = VACIO }) {
  return <p className="aa-est-vacio">{texto}</p>;
}

/** La variación frente al periodo anterior, con su color según sea buena o mala noticia. */
export function Delta({ variacion }) {
  if (!variacion?.texto) return null;
  return <span className={`aa-est-delta aa-est-${variacion.tono}`}>{variacion.texto}</span>;
}

/**
 * Un reparto en barras: cada fila con su valor y su parte del total de los que
 * tienen el dato. Los que no lo tienen se dicen aparte, sin mezclarlos.
 */
export function Reparto({ reparto, tope = Infinity, nombre = (e) => e, vacio = VACIO }) {
  const filas = (reparto?.filas ?? []).slice(0, tope);
  if (!filas.length) return <Vacio texto={vacio} />;
  const maximo = filas[0].valor;
  return (
    <div className="aa-est-reparto">
      <ul className="aa-est-filas">
        {filas.map((f) => (
          <li className="aa-est-fila" key={f.etiqueta}>
            <span className="aa-est-etiqueta" title={nombre(f.etiqueta)}>{nombre(f.etiqueta)}</span>
            <span className="aa-est-barra" aria-hidden="true">
              <span className="aa-est-relleno" style={{ width: `${anchoBarra(f.valor, maximo)}%` }} />
            </span>
            <span className="aa-est-valor">{numero(f.valor)}</span>
            <span className="aa-est-cuota">{porcentaje(reparto.total ? f.valor / reparto.total : 0)}</span>
          </li>
        ))}
      </ul>
      {reparto.sinDato > 0 && <p className="aa-est-nota">{numero(reparto.sinDato)} sin dato</p>}
    </div>
  );
}
