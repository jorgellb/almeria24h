/**
 * El trabajador de PDF.js, empaquetado con la web y no copiado tal cual: así Vite lo pasa por los
 * mismos navegadores que el resto (astro.config.mjs) y lleva delante lo que les falta.
 */
import './rellenos';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
