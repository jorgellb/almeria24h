import React, { useMemo, useState } from 'react';
import { Header } from './Header';
import { BreakingNewsTicker } from './BreakingNewsTicker';
import { NewsPortal } from './NewsPortal';
import { ArticleModal } from './ArticleModal';
import { openStudio, toggleRadio, useRadio } from '../lib/radioStore';
import type { Article } from '../data/newsData';

interface MainAppProps {
  /** Ingestadas en el build desde Actualidad Almanzora y Almería Hoy. */
  articles: Article[];
}

export const MainApp: React.FC<MainAppProps> = ({ articles }) => {
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // El reproductor ya no vive aquí: es una isla aparte que el Layout mantiene
  // viva entre páginas. Esta isla sólo lee el estado para reflejarlo.
  const { isPlaying } = useRadio();

  const tickerArticles = useMemo(
    () => articles.filter((article) => !article.isOpinion).slice(0, 6),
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

      <div className="flex-1">
        <NewsPortal
          articles={articles}
          onOpenArticle={(art) => setSelectedArticle(art)}
          onOpenRadioStudio={openStudio}
          onToggleRadio={toggleRadio}
          isRadioPlaying={isPlaying}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
        />
      </div>

      <ArticleModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
      />
    </div>
  );
};
