import { EditorHueco } from './EditorHueco.jsx';
import { Mapa } from './Mapa.jsx';
import './estilos.css';

/**
 * La pantalla: el mapa arriba y el editor del hueco elegido debajo.
 * Con `datosIniciales` no pide nada; `elegidoInicial` y `medidasIniciales`
 * sirven para pintarla en las pruebas.
 */
export function App({ datosIniciales, elegidoInicial, medidasIniciales }) {
  const { useEffect, useState } = wp.element;
  const [datos, setDatos] = useState(datosIniciales ?? null);
  const [error, setError] = useState('');
  const [elegido, setElegido] = useState(elegidoInicial ?? null);
  const [sucio, setSucio] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    if (datosIniciales) return;
    wp.apiFetch({ path: '/almanzora/v1/publicidad' }).then(setDatos, (fallo) =>
      setError(fallo?.message || 'No se pudo cargar la publicidad. Recarga la página.'),
    );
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
    setMensaje('');
    setElegido(id);
  }

  function sustituir(nuevo) {
    setDatos((d) => ({ ...d, huecos: d.huecos.map((h) => (h.id === nuevo.id ? nuevo : h)) }));
  }

  async function recargar() {
    try {
      setDatos(await wp.apiFetch({ path: '/almanzora/v1/publicidad' }));
      setSucio(false);
      setMensaje('');
    } catch (fallo) {
      setMensaje(fallo?.message || 'No se pudo recargar. Recarga la página.');
    }
  }

  return (
    <div className="aa-publicidad">
      <Mapa huecos={datos.huecos} elegido={elegido} alElegir={elegir} />
      {mensaje && (
        <div className="notice notice-success inline">
          <p>{mensaje}</p>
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
            setMensaje(texto);
          }}
          alRecargar={recargar}
        />
      )}
    </div>
  );
}
