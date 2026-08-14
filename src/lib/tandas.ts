/**
 * Cuántas piezas entran en cada tanda del botón «mostrar más».
 *
 * Vive sola en su fichero y sin importar nada porque la usan los dos lados:
 * el servidor, al armar la primera tanda, y los componentes en el navegador.
 * Si estuviera junto al armado de piezas, importarla desde un componente se
 * llevaría al navegador el módulo entero —consultas a la base incluidas—.
 *
 * Treinta es lo que deja a Entrevistas (28), la Mancomunidad (27) y
 * Actividades (6) en una sola tanda, sin botón que no hace falta.
 */
export const POR_TANDA = 30;
