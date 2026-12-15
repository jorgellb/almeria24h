import { Campanas, ConQueLeen, DondeEstan, Procedencia, Publicidad, Secciones } from './Bloques.jsx';
import { Cabecera } from './Cabecera.jsx';
import { Cifras } from './Cifras.jsx';
import { GraficoDias } from './GraficoDias.jsx';
import { Horas } from './Horas.jsx';
import { MasLeido } from './MasLeido.jsx';

/**
 * La pantalla entera. Mientras llega un periodo nuevo se sigue viendo el
 * anterior, atenuado, para que no salte todo.
 */
export function Pantalla({ estado, informe, dias, alCambiarDias, alReintentar, csv }) {
  return (
    <div className={estado === 'cargando' && informe ? 'aa-est aa-est-atenuada' : 'aa-est'} aria-busy={estado === 'cargando' ? 'true' : 'false'}>
      <Cabecera dias={dias} informe={informe} alCambiarDias={alCambiarDias} />
      {estado === 'cargando' && <p className="aa-est-aviso">Cargando las estadísticas…</p>}
      {estado === 'error' && (
        <div className="aa-est-aviso" role="alert">
          <p>No se pudieron cargar las estadísticas. Puede que la sesión haya caducado o que el gestor tarde en responder.</p>
          <button type="button" className="aa-est-boton" onClick={alReintentar}>Volver a intentarlo</button>
        </div>
      )}
      {informe && estado !== 'error' && (
        <>
          <Cifras informe={informe} />
          <div className="aa-est-rejilla">
            <GraficoDias key={informe.dias} informe={informe} />
            <MasLeido paginas={informe.paginas} />
            <Secciones secciones={informe.secciones} />
            <Procedencia procedencias={informe.procedencias} referentes={informe.referentes} />
            <Campanas campanas={informe.campanas} />
            <Horas horas={informe.horas} />
            <DondeEstan paises={informe.paises} regiones={informe.regiones} ciudades={informe.ciudades} />
            <ConQueLeen dispositivos={informe.dispositivos} navegadores={informe.navegadores} sistemas={informe.sistemas} idiomas={informe.idiomas} />
            <Publicidad anunciantes={informe.anunciantes} huecos={informe.huecos} desde={informe.desde} csv={csv} />
          </div>
        </>
      )}
    </div>
  );
}
