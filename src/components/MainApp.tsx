import React, { useState } from 'react';
import { Header } from './Header';
import { BreakingNewsTicker } from './BreakingNewsTicker';
import { NewsPortal } from './NewsPortal';
import { RadioPlayer } from './RadioPlayer';
import { RadioStudioModal } from './RadioStudioModal';
import { ArticleModal } from './ArticleModal';
import { ARTICLES } from '../data/newsData';
import type { Article } from '../data/newsData';

export const MainApp: React.FC = () => {
  const [isRadioPlaying, setIsRadioPlaying] = useState<boolean>(false);
  const [isRadioStudioOpen, setIsRadioStudioOpen] = useState<boolean>(false);
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleToggleRadio = () => {
    setIsRadioPlaying((prev) => !prev);
  };

  const handleSelectBreakingNews = (title: string) => {
    // Find article matching breaking news title or default to lead article
    const matched = ARTICLES.find((a) => a.title.toLowerCase().includes('lidera') || a.isLead);
    if (matched) {
      setSelectedArticle(matched);
    }
  };

  return (
    <div class="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans transition-colors selection:bg-red-700 selection:text-white">
      
      {/* Header Periodístico Masthead */}
      <Header
        onOpenRadioStudio={() => setIsRadioStudioOpen(true)}
        onSearchChange={(q) => setSearchQuery(q)}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
        isRadioPlaying={isRadioPlaying}
        onToggleRadio={handleToggleRadio}
      />

      {/* Ticker de Última Hora */}
      <BreakingNewsTicker
        onSelectBreaking={handleSelectBreakingNews}
      />

      {/* Portal de Noticias */}
      <div class="flex-1">
        <NewsPortal
          onOpenArticle={(art) => setSelectedArticle(art)}
          onOpenRadioStudio={() => setIsRadioStudioOpen(true)}
          onToggleRadio={handleToggleRadio}
          isRadioPlaying={isRadioPlaying}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
        />
      </div>

      {/* Reproductor de Radio Flotante Persistente */}
      <RadioPlayer
        isPlaying={isRadioPlaying}
        onTogglePlay={handleToggleRadio}
        onOpenStudio={() => setIsRadioStudioOpen(true)}
      />

      {/* Modal de Estudio en Directo y Parrilla */}
      <RadioStudioModal
        isOpen={isRadioStudioOpen}
        onClose={() => setIsRadioStudioOpen(false)}
        isPlaying={isRadioPlaying}
        onTogglePlay={handleToggleRadio}
      />

      {/* Modal Lector de Artículos Completo */}
      <ArticleModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
      />

    </div>
  );
};
