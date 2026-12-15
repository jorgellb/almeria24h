import { App } from './App.jsx';
import './estilos.css';

const raiz = document.getElementById('almanzora-estadisticas');
if (raiz) wp.element.createRoot(raiz).render(<App raiz={raiz} />);
