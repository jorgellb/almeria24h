import { diasHasta, medidasHueco, proporcionEncaja, validarPieza } from './logica.js';

const APERTURAS = [
  ['auto', 'Automático'],
  ['misma', 'Esta pestaña'],
  ['nueva', 'Pestaña nueva'],
];

const numero = (n) => Number(n ?? 0).toLocaleString('es-ES');
const cifra = (c) => `${numero(c?.impresiones)} vistas · ${numero(c?.clics)} clics`;

function Miniatura({ pieza }) {
  if (pieza.tipo === 'youtube') return <span className="aa-mini aa-mini-texto">YouTube</span>;
  if (pieza.tipo === 'video') return <video className="aa-mini" src={pieza.url} muted preload="metadata" />;
  return <img className="aa-mini" src={pieza.url} alt="" loading="lazy" />;
}

/** Los avisos de la ficha: los que bloquean el guardado y los que solo avisan. */
function avisosDe({ pieza, hoy, medida, medidaMovil, grupo, formato, erroresServidor }) {
  const bloquean = [...validarPieza(pieza)];
  for (const error of erroresServidor) {
    if (!bloquean.some((aviso) => aviso.campo === error.campo)) bloquean.push(error);
  }
  const avisan = [];
  if (medida && !proporcionEncaja(medida.ancho, medida.alto, grupo, formato)) {
    const hueco = medidasHueco(grupo, formato);
    avisan.push(`La imagen mide ${medida.ancho}×${medida.alto} y el hueco es ${hueco.ancho}×${hueco.alto}: se verá con bandas.`);
  }
  if (pieza.urlMovil && medidaMovil && !proporcionEncaja(medidaMovil.ancho, medidaMovil.alto, 'centro', 'pequeno')) {
    avisan.push(`La imagen de móvil mide ${medidaMovil.ancho}×${medidaMovil.alto} y el hueco del móvil es 300×250: se verá con bandas.`);
  }
  const dias = diasHasta(pieza.fin, hoy);
  if (dias !== null && dias < 0) avisan.push('Ya ha caducado: no se ve en la web.');
  else if (dias === 0) avisan.push('Acaba hoy.');
  else if (dias !== null && dias <= 7) avisan.push(`Acaba en ${dias} ${dias === 1 ? 'día' : 'días'}.`);
  if (pieza.inicio && pieza.inicio > hoy) avisan.push(`Empieza el ${pieza.inicio.split('-').reverse().join('/')}.`);
  return { bloquean, avisan };
}

/**
 * La imagen que sale en el móvil en un hueco ancho (19-dic): el banner de 970×330
 * encogido a la columna del móvil no se lee. Es la misma pieza, con sus cifras.
 */
function ImagenMovil({ pieza, cambiar }) {
  function elegir() {
    const marco = wp.media({ title: 'Imagen para el móvil', library: { type: 'image' }, multiple: false });
    marco.on('select', () => {
      const medio = marco.state().get('selection').first()?.toJSON();
      if (medio?.url) cambiar('urlMovil', medio.url);
    });
    marco.open();
  }
  return (
    <div className="aa-movil">
      <span className="aa-movil-titulo">Imagen para el móvil (300 × 250)</span>
      {pieza.urlMovil ? (
        <img className="aa-mini aa-mini-movil" src={pieza.urlMovil} alt="" loading="lazy" />
      ) : (
        <small>Sin imagen de móvil: en el móvil sale esta misma, con bandas.</small>
      )}
      <button type="button" className="button button-small" onClick={elegir}>Elegir imagen</button>
      {pieza.urlMovil && (
        // Se borra el campo (no se deja vacío) para que quitarla deje la ficha como estaba.
        <button type="button" className="button-link aa-quitar" onClick={() => cambiar('urlMovil', undefined)} aria-label="Quitar la imagen para el móvil">
          Quitar
        </button>
      )}
    </div>
  );
}

/** Una ficha por imagen: miniatura, campos, cifras y avisos. */
export function FichaPieza(props) {
  const { pieza, indice, total, hoy, medida, medidaMovil, cifras, grupo, formato, erroresServidor, cambiar, mover, quitar, arrastre } = props;
  const { bloquean, avisan } = avisosDe({ pieza, hoy, medida, medidaMovil, grupo, formato, erroresServidor });
  const youtube = pieza.tipo === 'youtube';
  const posicion = `la imagen ${indice + 1}`;
  return (
    // El li recibe lo que se suelta al arrastrar; con el teclado se reordena con
    // los botones ↑ y ↓ de dentro, así que no le hace falta otro manejo.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`aa-ficha${pieza.activa ? '' : ' aa-apagada'}`}
      onDragOver={arrastre.encima}
      onDrop={(evento) => arrastre.soltar(evento, indice)}
    >
      <div className="aa-orden">
        <span className="aa-asa" draggable="true" onDragStart={(evento) => arrastre.empezar(evento, indice)} onDragEnd={arrastre.terminar} title="Arrastra para cambiar el orden" aria-hidden="true">⋮⋮</span>
        <button type="button" className="button button-small" disabled={indice === 0} onClick={() => mover(indice, indice - 1)} aria-label={`Subir ${posicion}`}>↑</button>
        <button type="button" className="button button-small" disabled={indice === total - 1} onClick={() => mover(indice, indice + 1)} aria-label={`Bajar ${posicion}`}>↓</button>
      </div>
      <div className="aa-foto">
        <Miniatura pieza={pieza} />
        <small>{medida ? `${medida.ancho}×${medida.alto}` : youtube ? 'Vídeo de YouTube' : ''}</small>
      </div>
      <div className="aa-campos">
        <label>
          <span>Empresa</span>
          <input type="text" value={pieza.empresa} onChange={(e) => cambiar('empresa', e.target.value)} />
        </label>
        {!youtube && (
          <label>
            <span>Enlace</span>
            <input type="text" inputMode="url" value={pieza.destino} disabled={pieza.sinEnlace} placeholder="https://… o /pagina-del-periodico" onChange={(e) => cambiar('destino', e.target.value)} />
          </label>
        )}
        <div className="aa-linea">
          {!youtube && (
            <label className="aa-casilla">
              <input type="checkbox" checked={pieza.sinEnlace} onChange={(e) => cambiar('sinEnlace', e.target.checked)} /> Sin enlace
            </label>
          )}
          {!youtube && (
            <label>
              <span>Abrir en</span>
              <select value={pieza.apertura} onChange={(e) => cambiar('apertura', e.target.value)}>
                {APERTURAS.map(([valor, texto]) => (
                  <option key={valor} value={valor}>{texto}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>Desde</span>
            <input type="date" value={pieza.inicio} onChange={(e) => cambiar('inicio', e.target.value)} />
          </label>
          <label>
            <span>Hasta</span>
            <input type="date" value={pieza.fin} onChange={(e) => cambiar('fin', e.target.value)} />
          </label>
          <label className="aa-casilla">
            <input type="checkbox" checked={pieza.activa} onChange={(e) => cambiar('activa', e.target.checked)} /> Activa
          </label>
          <button type="button" className="button-link aa-quitar" onClick={quitar}>Quitar</button>
        </div>
        {formato === 'ancho' && pieza.tipo === 'image' && <ImagenMovil pieza={pieza} cambiar={cambiar} />}
        <p className="aa-cifras">
          {`Este mes: ${cifra(cifras?.mes)}`} · {`Desde que se puso: ${cifra(cifras?.total)}`}
        </p>
        {bloquean.map((aviso) => (
          <p key={aviso.campo} className="aa-aviso aa-mal">{aviso.mensaje}</p>
        ))}
        {avisan.map((texto) => (
          <p key={texto} className="aa-aviso aa-ojo">{texto}</p>
        ))}
      </div>
    </li>
  );
}
