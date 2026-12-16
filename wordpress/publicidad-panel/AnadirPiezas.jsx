import { piezaNueva, subirFicheros, tipoDeMedio } from './logica.js';
import { useState } from '../comun/react-de-wordpress.js';

const esHttp = (valor) => /^https?:\/\/[^/\s]+/i.test(valor);

/**
 * Añadir imágenes: arrastrando ficheros (se suben a la biblioteca por la API de
 * medios), eligiendo varias en la biblioteca o pegando un
 * enlace de YouTube o de vídeo. Si el gestor rechaza un fichero, se enseña
 * su motivo y no se añade. `alAnadir(piezas, medidas)`.
 */
export function AnadirPiezas({ alAnadir, alAviso }) {
  const [enlace, setEnlace] = useState('');
  const [subiendo, setSubiendo] = useState('');
  const [encima, setEncima] = useState(false);

  async function subir(ficheros) {
    const subirUno = (fichero) => {
      const formulario = new FormData();
      formulario.append('file', fichero, fichero.name);
      return wp.apiFetch({ path: '/wp/v2/media', method: 'POST', body: formulario });
    };
    const { piezas, avisos } = await subirFicheros(ficheros, subirUno, (i, total) => setSubiendo(`Subiendo ${i} de ${total}…`));
    setSubiendo('');
    if (avisos.length) alAviso(avisos.join(' '));
    if (piezas.length) alAnadir(piezas, {});
  }

  function biblioteca() {
    const marco = wp.media({
      title: 'Añadir imágenes o vídeos al hueco',
      button: { text: 'Añadir estos archivos' },
      library: { type: ['image', 'video'] },
      multiple: 'add',
    });
    marco.on('select', () => {
      const medidas = {};
      const piezas = marco.state().get('selection').toJSON().map((medio) => {
        const pieza = piezaNueva({ tipo: medio.type === 'video' ? 'video' : 'image', url: medio.url });
        if (medio.width && medio.height) medidas[pieza.id] = { ancho: medio.width, alto: medio.height };
        return pieza;
      });
      alAnadir(piezas, medidas);
    });
    marco.open();
  }

  function pegar() {
    const url = enlace.trim();
    if (!esHttp(url)) {
      alAviso('Pega una dirección que empiece por https://.');
      return;
    }
    alAnadir([piezaNueva({ tipo: tipoDeMedio(url), url })], {});
    setEnlace('');
  }

  const conFicheros = (evento) => [...(evento.dataTransfer?.types ?? [])].includes('Files');
  return (
    <div
      className={`aa-soltar${encima ? ' aa-encima' : ''}`}
      onDragOver={(e) => {
        if (!conFicheros(e)) return;
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        if (!conFicheros(e)) return;
        e.preventDefault();
        setEncima(false);
        subir(e.dataTransfer.files);
      }}
    >
      <p><strong>Añadir imágenes</strong>: arrastra aquí ficheros de tu ordenador o</p>
      <p className="aa-botones">
        <button type="button" className="button" onClick={biblioteca}>Elegir de la biblioteca</button>
        <label className="button">
          Subir desde el ordenador
          <input type="file" multiple accept="image/*,video/*" className="screen-reader-text" onChange={(e) => {
            subir([...e.target.files]);
            e.target.value = '';
          }} />
        </label>
      </p>
      <p className="aa-pegar">
        <label>
          <span>Pegar enlace de YouTube o vídeo</span>
          <input type="url" value={enlace} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setEnlace(e.target.value)} />
        </label>
        <button type="button" className="button" onClick={pegar}>Añadir</button>
      </p>
      {subiendo && <p role="status">{subiendo}</p>}
    </div>
  );
}
