import { Delta } from './Comunes.jsx';
import { duracion, numero, porcentaje, variacion } from './logica.js';

function Cifra({ nombre, valor, cambio, nota, menor = false }) {
  return (
    <div className={menor ? 'aa-est-cifra aa-est-menor' : 'aa-est-cifra'}>
      <p className="aa-est-cifra-nombre">{nombre}</p>
      <p className="aa-est-cifra-valor">{valor}</p>
      <Delta variacion={cambio} />
      {nota && <p className="aa-est-nota">{nota}</p>}
    </div>
  );
}

/** Las cuatro cifras grandes y, debajo, las de las sesiones; todas frente al periodo anterior. */
export function Cifras({ informe }) {
  const r = informe.resumen;
  const a = informe.resumenAnterior;
  return (
    <div className="aa-est-cifras">
      <div className="aa-est-cifras-mayores">
        <Cifra nombre="Páginas vistas" valor={numero(r.visitas)} cambio={variacion(r.visitas, a?.visitas)} />
        <Cifra nombre="Visitantes" valor={numero(r.visitantes)} cambio={variacion(r.visitantes, a?.visitantes)}
          nota="Se cuentan por día, sin cookies." />
        <Cifra nombre="Tiempo de lectura" valor={duracion(r.segundosLectura)}
          cambio={variacion(r.segundosLectura, a?.segundosLectura)} />
        <Cifra nombre="Leído hasta" valor={r.profundidad === null ? '—' : porcentaje(r.profundidad / 100)}
          cambio={variacion(r.profundidad, a?.profundidad, { puntos: true })} />
      </div>
      <div className="aa-est-cifras-menores">
        <Cifra menor nombre="Sesiones" valor={numero(r.sesiones)} cambio={variacion(r.sesiones, a?.sesiones)} />
        <Cifra menor nombre="Duración de la visita" valor={duracion(r.segundosSesion)}
          cambio={variacion(r.segundosSesion, a?.segundosSesion)} />
        <Cifra menor nombre="Páginas por sesión" valor={numero(r.paginasPorSesion, 2)}
          cambio={variacion(r.paginasPorSesion, a?.paginasPorSesion)} />
        <Cifra menor nombre="Sesiones de una sola página" valor={porcentaje(r.rebote)}
          cambio={variacion(r.rebote, a?.rebote, { puntos: true, escala: 100, bajarEsBueno: true })} />
      </div>
    </div>
  );
}
