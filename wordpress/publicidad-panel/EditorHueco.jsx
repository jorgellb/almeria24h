import { AnadirPiezas } from './AnadirPiezas.jsx';
import { FichaPieza } from './FichaPieza.jsx';
import { TEXTOS_FORMATO, VISIBLES_MAXIMO, hayCambios, moverPieza, piezasSinMovil, puedeGuardar, validarPieza, visiblesDe } from './logica.js';
import { VistaPrevia } from './VistaPrevia.jsx';
import { useEffect, useRef, useState } from '../comun/react-de-wordpress.js';

const MAXIMO = 20;

function campanaInicial(hueco) {
  return (
    hueco.campana ?? {
      anunciante: '', formato: hueco.grupo === 'centro' ? hueco.formato : null, activo: true, html: '', rotacionMs: 6000, vueltaS: 40, piezas: [],
    }
  );
}

/** La clave de las medidas de la imagen de móvil: por dirección, así una nueva se vuelve a medir. */
const claveMovil = (url) => `movil:${url}`;

/** Mide las imágenes y vídeos que aún no tienen medidas, y las imágenes de móvil. */
function medir(piezas, medidas, setMedidas) {
  for (const pieza of piezas) {
    const movil = pieza.tipo === 'image' && pieza.urlMovil ? claveMovil(pieza.urlMovil) : null;
    if (movil && !medidas[movil]) {
      const imagen = new Image();
      imagen.addEventListener('load', () => imagen.naturalWidth && setMedidas((m) => ({ ...m, [movil]: { ancho: imagen.naturalWidth, alto: imagen.naturalHeight } })), { once: true });
      imagen.src = pieza.urlMovil;
    }
    if (medidas[pieza.id] || pieza.tipo === 'youtube') continue;
    const guardar = (ancho, alto) => ancho && alto && setMedidas((m) => ({ ...m, [pieza.id]: { ancho, alto } }));
    if (pieza.tipo === 'video') {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.addEventListener('loadedmetadata', () => guardar(video.videoWidth, video.videoHeight), { once: true });
      video.src = pieza.url;
    } else {
      const imagen = new Image();
      imagen.addEventListener('load', () => guardar(imagen.naturalWidth, imagen.naturalHeight), { once: true });
      imagen.src = pieza.url;
    }
  }
}

/**
 * El editor de un hueco: sus ajustes, una ficha por imagen, añadir imágenes y
 * el código de red. Guarda el hueco entero; si otra persona lo guardó mientras
 * estaba abierto, el gestor lo rechaza y aquí se ofrece recargarlo.
 */
export function EditorHueco({ hueco, hoy, puedeHtml, medidasIniciales, alCambiarSucio, alGuardar, alRecargar }) {
  const original = useRef(campanaInicial(hueco)).current;
  const [borrador, setBorrador] = useState(original);
  const [medidas, setMedidas] = useState(medidasIniciales ?? {});
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const desdeRef = useRef(null);
  const ventana = useRef(null);
  const [previa, setPrevia] = useState(false);
  const sucio = hayCambios(borrador, original);
  const guardable = puedeGuardar(borrador, !hueco.campana);
  const conRed = (borrador.html ?? '').trim() !== '';

  useEffect(() => {
    alCambiarSucio?.(sucio);
  }, [sucio, alCambiarSucio]);
  // `medidas` se lee sin depender de ella a propósito: con ella en la lista, cada
  // medida que llega volvería a pedir las imágenes que aún se están midiendo.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => medir(borrador.piezas, medidas, setMedidas), [borrador.piezas]);
  useEffect(() => {
    if (previa && ventana.current && !ventana.current.open) ventana.current.showModal();
  }, [previa]);

  const formato = hueco.grupo === 'centro' ? (borrador.formato ?? hueco.formato) : null;
  const carrusel = formato === 'pequeno';
  const poner = (cambios) => setBorrador((b) => ({ ...b, ...cambios }));
  const visibles = visiblesDe(borrador.visibles);
  // Con código de red la web enseña el código, no las imágenes: no hay bandas de las que avisar.
  const sinMovil = formato === 'ancho' && !conRed ? piezasSinMovil(borrador, hoy) : null;
  const ponerPiezas = (cambiar) => setBorrador((b) => ({ ...b, piezas: cambiar(b.piezas) }));

  function anadir(nuevas, medidasNuevas) {
    const caben = nuevas.slice(0, MAXIMO - borrador.piezas.length);
    if (caben.length < nuevas.length) setAviso({ tipo: 'error', texto: 'Como mucho 20 imágenes por hueco: no se han añadido todas.' });
    setMedidas((m) => ({ ...m, ...medidasNuevas }));
    ponerPiezas((piezas) => [...piezas, ...caben]);
  }

  const arrastre = {
    empezar(evento, indice) {
      desdeRef.current = indice;
      evento.dataTransfer.effectAllowed = 'move';
      evento.dataTransfer.setData('text/plain', String(indice));
    },
    terminar() {
      desdeRef.current = null;
    },
    encima(evento) {
      if (desdeRef.current !== null) evento.preventDefault();
    },
    soltar(evento, indice) {
      if (desdeRef.current === null) return;
      evento.preventDefault();
      const origen = desdeRef.current;
      desdeRef.current = null;
      if (origen !== indice) ponerPiezas((piezas) => moverPieza(piezas, origen, indice));
    },
  };

  function descartar() {
    setBorrador(original);
    setErrores({});
    setAviso(null);
  }

  async function guardar() {
    if (borrador.piezas.some((pieza) => validarPieza(pieza).length)) {
      setAviso({ tipo: 'error', texto: 'Revisa los avisos de las imágenes antes de guardar.' });
      return;
    }
    setGuardando(true);
    setAviso(null);
    const vacia = !borrador.piezas.length && !(borrador.html ?? '').trim();
    try {
      const nuevo = await wp.apiFetch({
        path: `/almanzora/v1/publicidad/${hueco.id}`,
        method: 'PUT',
        data: { campana: vacia ? null : borrador, modificado: hueco.campana?.modificado ?? 0 },
      });
      alGuardar(nuevo, 'Guardado. La web lo enseñará en un minuto como mucho.');
    } catch (fallo) {
      if (fallo?.code === 'almanzora_publicidad_conflicto') {
        setAviso({ tipo: 'conflicto', texto: fallo.message });
      } else if (fallo?.code === 'almanzora_publicidad_invalida') {
        const porPieza = {};
        for (const error of fallo.data?.errores ?? []) (porPieza[error.pieza ?? ''] ??= []).push(error);
        setErrores(porPieza);
        setAviso({ tipo: 'error', texto: [fallo.message, ...(porPieza[''] ?? []).map((e) => e.mensaje)].join(' ') });
      } else {
        setAviso({ tipo: 'error', texto: fallo?.message || 'No se pudo guardar. Prueba otra vez.' });
      }
    } finally {
      setGuardando(false);
    }
  }

  const clase = { exito: 'notice-success', conflicto: 'notice-warning', error: 'notice-error' };
  return (
    <section className="aa-editor" aria-label={`Editor del hueco ${hueco.nombre}`}>
      <h2>Editor del hueco · {hueco.nombre}</h2>
      {aviso && (
        <div className={`notice inline ${clase[aviso.tipo]}`}>
          <p>{aviso.texto}</p>
          {aviso.tipo === 'conflicto' && (
            <p>
              <button type="button" className="button" onClick={alRecargar}>Recargar este hueco</button>
            </p>
          )}
        </div>
      )}
      <div className="aa-ajustes">
        {hueco.grupo === 'centro' && (
          <label>
            <span>Tamaño de las imágenes</span>
            <select value={formato} onChange={(e) => poner({ formato: e.target.value })}>
              <option value="pequeno">{TEXTOS_FORMATO.pequeno}: varias en fila de 300 × 250 que van pasando</option>
              <option value="ancho">{TEXTOS_FORMATO.ancho}: una o varias de 970 × 330 a todo lo ancho, una tras otra</option>
            </select>
          </label>
        )}
        {carrusel ? (
          <label>
            <span>Segundos por vuelta del carrusel</span>
            <input type="number" min="10" max="120" step="1" value={borrador.vueltaS} onChange={(e) => poner({ vueltaS: Number(e.target.value) })} />
          </label>
        ) : (
          <label>
            <span>Segundos entre imágenes</span>
            <input
              type="number" min="2" max="30" step="1" value={borrador.rotacionMs / 1000}
              onChange={(e) => poner({ rotacionMs: Math.round(Number(e.target.value) * 1000) })}
            />
          </label>
        )}
        <label className="aa-casilla">
          <input type="checkbox" checked={borrador.activo} onChange={(e) => poner({ activo: e.target.checked })} /> Hueco activo
        </label>
      </div>
      {carrusel && (
        <fieldset className="aa-visibles">
          <legend>Imágenes a la vez</legend>
          {[['escritorio', 'Escritorio'], ['tableta', 'Tableta'], ['movil', 'Móvil']].map(([aparato, rotulo]) => (
            <label key={aparato}>
              <span>{rotulo}</span>
              {/* Desplegable y no casilla numérica: la casilla no dejaba borrar y reescribir (un 2 acababa en «12»). */}
              <select
                value={visibles[aparato]} data-aparato={aparato}
                onChange={(e) => poner({ visibles: visiblesDe({ ...visibles, [aparato]: e.target.value }) })}
              >
                {Array.from({ length: VISIBLES_MAXIMO[aparato] }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
          <small>La web hace cada imagen del ancho justo para llenar la columna. Si caben todas, la fila se queda quieta.</small>
        </fieldset>
      )}
      {sinMovil && sinMovil.sin > 0 && (
        <p className="aa-aviso aa-ojo">{`En el móvil, ${sinMovil.sin} de ${sinMovil.total} piezas no tienen imagen de móvil: saldrán con bandas.`}</p>
      )}
      {borrador.piezas.length === 0 && <p>Este hueco no tiene imágenes.</p>}
      {conRed && borrador.piezas.length > 0 && (
        <p className="aa-aviso aa-ojo">Con código de red, la web enseña el código y no las imágenes.</p>
      )}
      <ol className="aa-fichas">
        {borrador.piezas.map((pieza, indice) => (
          <FichaPieza
            key={pieza.id}
            pieza={pieza}
            indice={indice}
            total={borrador.piezas.length}
            hoy={hoy}
            medida={medidas[pieza.id]}
            medidaMovil={pieza.urlMovil ? medidas[claveMovil(pieza.urlMovil)] : undefined}
            cifras={hueco.cifras?.[pieza.id]}
            grupo={hueco.grupo}
            formato={formato}
            erroresServidor={errores[pieza.id] ?? []}
            cambiar={(campo, valor) => ponerPiezas((piezas) => piezas.map((p, i) => (i === indice ? { ...p, [campo]: valor } : p)))}
            mover={(de, a) => ponerPiezas((piezas) => moverPieza(piezas, de, a))}
            quitar={() => ponerPiezas((piezas) => piezas.filter((_, i) => i !== indice))}
            arrastre={arrastre}
          />
        ))}
      </ol>
      {borrador.piezas.length < MAXIMO ? (
        <AnadirPiezas alAnadir={anadir} alAviso={(texto) => setAviso({ tipo: 'error', texto })} />
      ) : (
        <p>Este hueco ya tiene 20 imágenes, el máximo.</p>
      )}
      {(puedeHtml || borrador.html) && (
        <details className="aa-red">
          <summary>Código de red{borrador.html ? ' (hay código puesto)' : ''}</summary>
          {puedeHtml ? (
            <>
              <label>
                <span>Código de la red de anuncios</span>
                <textarea rows="4" className="large-text code" value={borrador.html} onChange={(e) => poner({ html: e.target.value })} />
              </label>
              <label>
                <span>Nombre para las estadísticas</span>
                <input type="text" value={borrador.anunciante} onChange={(e) => poner({ anunciante: e.target.value })} />
              </label>
            </>
          ) : (
            <p>Este hueco tiene código de una red. Solo lo puede cambiar quien tenga permiso para publicar HTML sin filtrar.</p>
          )}
        </details>
      )}
      <div className="aa-barra">
        <span>
          {!sucio ? 'Sin cambios.' : guardable ? 'Hay cambios sin guardar.' : 'Para guardar este hueco, añade al menos una imagen.'}
        </span>
        <span>
          <button type="button" className="button" onClick={() => setPrevia(true)}>Vista previa</button>{' '}
          <button type="button" className="button" disabled={!sucio || guardando} onClick={descartar}>Descartar cambios</button>{' '}
          <button type="button" className="button button-primary" disabled={!sucio || !guardable || guardando} onClick={guardar}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </span>
      </div>
      {previa && (
        <dialog ref={ventana} className="aa-dialogo" onClose={() => setPrevia(false)} aria-label={`Vista previa de ${hueco.nombre}`}>
          <div className="aa-dialogo-cabeza">
            <h2>Vista previa · {hueco.nombre}</h2>
            <button type="button" className="button" onClick={() => ventana.current?.close()}>Cerrar</button>
          </div>
          <VistaPrevia campana={borrador} grupo={hueco.grupo} formato={formato} hoy={hoy} />
        </dialog>
      )}
    </section>
  );
}
