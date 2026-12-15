import { Mapa } from './Mapa.jsx';
import './estilos.css';

/**
 * La pantalla: el mapa arriba y el editor del hueco elegido debajo.
 * Con `datosIniciales` no pide nada (así se pinta en las pruebas).
 */
export function App({ datosIniciales }) {
  const { useEffect, useState } = wp.element;
  const [datos, setDatos] = useState(datosIniciales ?? null);
  const [error, setError] = useState('');
  const [elegido, setElegido] = useState(null);

  useEffect(() => {
    if (datosIniciales) return;
    wp.apiFetch({ path: '/almanzora/v1/publicidad' }).then(setDatos, (fallo) =>
      setError(fallo?.message || 'No se pudo cargar la publicidad. Recarga la página.'),
    );
  }, []);

  if (error) {
    return (
      <div className="notice notice-error">
        <p>{error}</p>
      </div>
    );
  }
  if (!datos) return <p>Cargando la publicidad…</p>;
  const hueco = datos.huecos.find((h) => h.id === elegido);
  return (
    <div className="aa-publicidad">
      <Mapa huecos={datos.huecos} elegido={elegido} alElegir={setElegido} />
      {hueco && (
        <section className="aa-editor" aria-label={`Editor del hueco ${hueco.nombre}`}>
          <h2>Editor del hueco · {hueco.nombre}</h2>
        </section>
      )}
    </div>
  );
}
