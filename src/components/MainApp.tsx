import React, { useMemo, useState } from 'react';
import { Header } from './Header';
import { BreakingNewsTicker } from './BreakingNewsTicker';
import { NewsPortal } from './NewsPortal';
import { ArticleModal } from './ArticleModal';
import { AdRail } from './AdRail';
// `openStudio` salía del lateral que se ha retirado; la ficha de la emisora
// se abre ahora desde la barra fija de abajo, que es una isla aparte.
import { toggleRadio, useRadio } from '../lib/radioStore';
import type { Article } from '../data/newsData';
import type { SeccionPortada } from '../lib/cms/types';
import { SLUGS_DESTACADOS, type ContenidoDestacados } from '../lib/destacados';

interface MainAppProps {
  /** Ingestadas en el build desde Actualidad Almanzora y Almería Hoy. */
  articles: Article[];
  /** Secciones configuradas en el panel: orden y visibilidad salen de ahí. */
  secciones: SeccionPortada[];
  /** Entradas propias de las secciones destacadas, por slug de categoría. */
  destacados: ContenidoDestacados;
  /** Apertura fijada desde el panel. Vacío = la más reciente. */
  portadaSlug?: string;
}

export const MainApp: React.FC<MainAppProps> = ({
  articles,
  secciones,
  destacados,
  portadaSlug,
}) => {
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // El reproductor ya no vive aquí: es una isla aparte que el Layout mantiene
  // viva entre páginas. Esta isla sólo lee el estado para reflejarlo.
  const { isPlaying } = useRadio();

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
        onSearchChange={(q) => setSearchQuery(q)}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
        isRadioPlaying={isPlaying}
        onToggleRadio={toggleRadio}
      />

      <BreakingNewsTicker
        articles={tickerArticles}
        onSelectBreaking={(article) => setSelectedArticle(article)}
      />

      {/*
        Los raíles envuelven sólo el cuerpo, no la cabecera: así la barra de
        secciones sigue ocupando todo el ancho. La columna central encoge
        cuando aparecen, porque con el contenido centrado no cabe de otra.
      */}
      <div className="flex-1 flex justify-center gap-6 px-0 min-[1400px]:px-6">
        <AdRail side="left" />

        <div className="min-w-0 flex-1 max-w-7xl">
          <NewsPortal
            articles={articles}
            secciones={secciones}
            destacados={destacados}
            portadaSlug={portadaSlug}
            onOpenArticle={(art) => setSelectedArticle(art)}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
          />
        </div>

        <AdRail side="right" />
      </div>

      <ArticleModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
      />
    </div>
  );
};
