import { TEXTOS_ESTADO, TEXTOS_FORMATO, disposicion, resumenEmpresas } from './logica.js';

function Hueco({ hueco, elegido, alElegir }) {
  const resumen = resumenEmpresas(hueco.campana);
  return (
    <button
      type="button"
      data-hueco={hueco.id}
      className={`aa-hueco aa-${hueco.estado} aa-${hueco.grupo === 'centro' ? 'central' : 'lateral'}${elegido ? ' aa-elegido' : ''}`}
      aria-pressed={elegido}
      title={`${hueco.nombre}: ${TEXTOS_ESTADO[hueco.estado]}`}
      onClick={() => alElegir(hueco.id)}
    >
      {hueco.nombre}
      <small>{resumen || TEXTOS_ESTADO[hueco.estado]}</small>
      {hueco.campana && TEXTOS_FORMATO[hueco.formato] && <small className="aa-formato">{TEXTOS_FORMATO[hueco.formato]}</small>}
    </button>
  );
}

/** Los 22 huecos colocados como en la web, con un color por estado. */
export function Mapa({ huecos, elegido, alElegir }) {
  const { izq, centro, der } = disposicion(huecos);
  const pinta = (hueco) => <Hueco key={hueco.id} hueco={hueco} elegido={hueco.id === elegido} alElegir={alElegir} />;
  return (
    <div className="aa-mapa-caja">
      <ul className="aa-leyenda">
        {Object.entries(TEXTOS_ESTADO).map(([estado, texto]) => (
          <li key={estado}>
            <i className={`aa-${estado}`} aria-hidden="true" />
            {texto}
          </li>
        ))}
      </ul>
      <div className="aa-mapa">
        <div className="aa-riel">{izq.map(pinta)}</div>
        {/* Todos los centrales cruzan el carril, como en la web; dentro de cada uno se elige el formato. */}
        <div className="aa-centro">{centro.map(pinta)}</div>
        <div className="aa-riel">{der.map(pinta)}</div>
      </div>
    </div>
  );
}
