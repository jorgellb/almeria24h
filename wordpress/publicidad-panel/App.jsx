import { EditorHueco } from './EditorHueco.jsx';
import { Mapa } from './Mapa.jsx';
import './estilos.css';
import { useEffect, useState } from '../comun/react-de-wordpress.js';

/**
 * La pantalla: el mapa arriba y el editor del hueco elegido debajo.
 * Con `datosIniciales` no pide nada; `elegidoInicial` y `medidasIniciales`
 * sirven para pintarla en las pruebas.
 */
export function App({ datosIniciales, elegidoInicial, medidasIniciales }) {
  const [datos, setDatos] = useState(datosIniciales ?? null);
  const [error, setError] = useState('');
  const [elegido, setElegido] = useState(elegidoInicial ?? null);
  const [sucio, setSucio] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    if (datosIniciales) return;
    wp.apiFetch({ path: '/almanzora/v1/publicidad' }).then(setDatos, (fallo) =>
      setError(fallo?.message || 'No se pudo cargar la publicidad. Recarga la página.'),
    );
  }, [datosIniciales]);

  // Un fichero soltado fuera de «Añadir imágenes» (encima de una ficha, del mapa…) no se
  // abre en el navegador, que se llevaría la pantalla y lo que no esté guardado.
  useEffect(() => {
    const frenar = (evento) => {
      if (![...(evento.dataTransfer?.types ?? [])].includes('Files')) return;
      if (evento.target instanceof Element && evento.target.closest('.aa-soltar')) return;
      evento.preventDefault();
      if (evento.type === 'dragover') evento.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', frenar);
    window.addEventListener('drop', frenar);
    return () => {
      window.removeEventListener('dragover', frenar);
      window.removeEventListener('drop', frenar);
    };
  }, []);

  // Salir de la página con cambios sin guardar: el navegador pregunta antes.
  useEffect(() => {
    if (!sucio) return undefined;
    const avisar = (evento) => {
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sucio]);

  if (error) {
    return (
      <div className="notice notice-error">
        <p>{error}</p>
      </div>
    );
  }
  if (!datos) return <p>Cargando la publicidad…</p>;
  const hueco = datos.huecos.find((h) => h.id === elegido);

  function elegir(id) {
    if (id === elegido) return;
    if (sucio && !window.confirm(`Hay cambios sin guardar en ${hueco.nombre}. ¿Quieres descartarlos?`)) return;
    setSucio(false);
    setMensaje(null);
    setElegido(id);
  }

  function sustituir(nuevo) {
    setDatos((d) => ({ ...d, huecos: d.huecos.map((h) => (h.id === nuevo.id ? nuevo : h)) }));
  }

  async function recargar() {
    try {
      setDatos(await wp.apiFetch({ path: '/almanzora/v1/publicidad' }));
      setSucio(false);
      setMensaje(null);
    } catch (fallo) {
      setMensaje({ texto: fallo?.message || 'No se pudo recargar. Recarga la página.', error: true });
    }
  }

  return (
    <div className="aa-publicidad">
      <Mapa huecos={datos.huecos} elegido={elegido} alElegir={elegir} />
      {mensaje && (
        <div className={`notice inline ${mensaje.error ? 'notice-error' : 'notice-success'}`}>
          <p>{mensaje.texto}</p>
        </div>
      )}
      {hueco && (
        <EditorHueco
          key={`${hueco.id}:${hueco.campana?.modificado ?? 0}`}
          hueco={hueco}
          hoy={datos.hoy}
          puedeHtml={datos.puedeHtml}
          medidasIniciales={medidasIniciales}
          alCambiarSucio={setSucio}
          alGuardar={(nuevo, texto) => {
            sustituir(nuevo);
            setSucio(false);
            setMensaje({ texto });
          }}
          alRecargar={recargar}
        />
      )}
    </div>
  );
}
