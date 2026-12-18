import { SLUGS_MUNICIPIO } from '../../data/categorias';

/**
 * Las once «noticias» con el nombre de un pueblo (/mojacar/, /garrucha/…) no
 * son noticias: son fichas sin texto, de marzo de 2025, cuya foto usa la
 * sección Actividades para cada destino. No se borran, pero tampoco van al mapa
 * del sitio, donde competían con la sección de su pueblo (plan SEO, 18-dic).
 */
export function esFichaDeMunicipio(slug: string): boolean {
  return SLUGS_MUNICIPIO.has(slug);
}
