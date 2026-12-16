import { PERIODOS } from './Cabecera.jsx';
import { Pantalla } from './Pantalla.jsx';
import { useEffect, useState } from '../comun/react-de-wordpress.js';

function diasDeLaDireccion() {
  const dias = Number(new URLSearchParams(window.location.search).get('dias'));
  return PERIODOS.includes(dias) ? dias : 30;
}

/**
 * Pide el informe a la API del plugin (almanzora/v1/estadisticas/informe) y lo
 * pasa a la pantalla. El periodo se guarda en la dirección (?dias=) para que
 * al recargar o compartir el enlace se vea el mismo.
 */
export function App({ raiz }) {
  const csv = { url: raiz.dataset.csvUrl, nonce: raiz.dataset.csvNonce, hoy: raiz.dataset.hoy };
  const [dias, setDias] = useState(diasDeLaDireccion);
  const [estado, setEstado] = useState('cargando');
  const [informe, setInforme] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    setEstado('cargando');
    wp.apiFetch({ path: `/almanzora/v1/estadisticas/informe?dias=${dias}` }).then(
      (datos) => {
        if (!vigente) return;
        setInforme(datos);
        setEstado('listo');
      },
      () => vigente && setEstado('error'),
    );
    return () => {
      vigente = false;
    };
  }, [dias, intento]);

  const cambiarDias = (n) => {
    const url = new URL(window.location.href);
    url.searchParams.set('dias', String(n));
    window.history.replaceState(null, '', url);
    setDias(n);
  };

  return (
    <Pantalla estado={estado} informe={informe} dias={dias} csv={csv} alCambiarDias={cambiarDias}
      alReintentar={() => setIntento(intento + 1)} />
  );
}
