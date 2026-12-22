import React, { useMemo } from 'react';
import { Header } from './Header';
import { BreakingNewsTicker } from './BreakingNewsTicker';
import type { LibroDePortada } from './CuadernilloPortada';
import { NewsPortal } from './NewsPortal';
import { AdRail } from './AdRail';
import type { ArticuloEnPortada } from '../data/newsData';
import type { SeccionPortada } from '../lib/cms/types';
import { SLUGS_DESTACADOS, type ContenidoDestacados } from '../lib/destacados';
import type { EntradaDeMenu } from '../data/newsData';
import type { Video } from '../lib/video/youtube';

interface MainAppProps {
  /** Ingestadas en el build desde Actualidad Almanzora y Almería Hoy. */
  articles: ArticuloEnPortada[];
  /** Secciones configuradas en el panel: orden y visibilidad salen de ahí. */
  secciones: SeccionPortada[];
  /** Las últimas piezas de cada bloque de sección, con todas sus categorías. */
  porSeccion?: Record<string, ArticuloEnPortada[]>;
  /** Entradas propias de las secciones destacadas, por slug de categoría. */
  destacados: ContenidoDestacados;
  /** Apertura fijada desde el panel. Vacío = la más reciente. */
  portadaSlug?: string;
  /** Maqueta de la apertura, elegida en el panel. Vacío = el estilo clásico. */
  portadaEstilo?: string;
  /** Color del panel del estilo «Contraste». */
  portadaContrasteColor?: string;
  /** Vídeos del bloque «En vídeo». */
  videos?: Video[];
  /** El cuadernillo que se hojea en la portada. */
  cuadernillo?: LibroDePortada | null;
  /** El menú principal, leído de la base. Sin él, la cabecera usa su respaldo. */
  menu?: EntradaDeMenu[];
}

export const MainApp: React.FC<MainAppProps> = ({
  articles,
  secciones,
  porSeccion,
  destacados,
  portadaSlug,
  portadaEstilo,
  portadaContrasteColor,
  videos,
  cuadernillo,
  menu,
}) => {
  // El teletipo es para la actualidad del día: lo que pertenece a una sección
  // destacada vive sólo en su banda y tampoco pasa por aquí.
  const tickerArticles = useMemo(
    () =>
      articles
        .filter((article) => !article.isOpinion && !SLUGS_DESTACADOS.has(article.category))
        .slice(0, 6),
    [articles]
  );

  return (
    <div className="flex-1 flex flex-col">
      <Header
        secciones={menu}
        /* La portada es estática: lleva el menú del despliegue y lo comprueba. */
        revisarMenu
      />

      <BreakingNewsTicker articles={tickerArticles} />

      {/*
        Los raíles envuelven sólo el cuerpo, no la cabecera: así la barra de
        secciones sigue ocupando todo el ancho. La columna central encoge
        cuando aparecen, porque con el contenido centrado no cabe de otra.
        Los dos van antes de la columna en el HTML; el derecho se coloca a la
        derecha con CSS (ver AdRail), para que la columna no salte al llegar.
      */}
      {/* La región principal va aquí y no dentro de NewsPortal: la página de sección monta NewsPortal dentro de la suya. */}
      <main id="contenido" className="flex-1 con-bandas">
        <AdRail side="left" />
        <AdRail side="right" />

        <div className="min-w-0 flex-1 max-w-7xl">
          {/*
            El título principal de la portada. Las demás páginas lo tienen (el
            nombre de la sección, el titular de la noticia), y la portada
            empezaba directamente por los titulares (h2): quien navega con
            lector de pantalla salta de título en título y no encontraba el
            primero. Oculto a la vista porque el nombre ya está en la cabecera,
            como imagen.
          */}
          <h1 className="sr-only">Actualidad Almanzora, el periódico digital y radio online de Almería</h1>
          <NewsPortal
            articles={articles}
            secciones={secciones}
            porSeccion={porSeccion}
            destacados={destacados}
            portadaSlug={portadaSlug}
            portadaEstilo={portadaEstilo}
            portadaContrasteColor={portadaContrasteColor}
            videos={videos}
            cuadernillo={cuadernillo}
            /* Siempre 'todas': el menú de secciones navega a /seccion/<slug>
               en vez de filtrar aquí dentro. */
            selectedCategory="todas"
          />
        </div>
      </main>
    </div>
  );
};
