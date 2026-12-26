// La versión para navegadores antiguos de pdfjs-dist trae lo mismo que la normal, pero sin tipos.
declare module 'pdfjs-dist/legacy/build/pdf.min.mjs' {
  export * from 'pdfjs-dist';
}
