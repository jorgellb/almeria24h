import React, { useState, useMemo } from 'react';
import { ARTICLES, RADIO_STATION_INFO } from '../data/newsData';
import type { Article } from '../data/newsData';
import { MessageSquare, Clock, Eye, Radio, Sparkles, ChevronRight, TrendingUp, Sun, Flame, Award, MapPin } from 'lucide-react';

interface NewsPortalProps {
  onOpenArticle: (article: Article) => void;
  onOpenRadioStudio: () => void;
  onToggleRadio: () => void;
  isRadioPlaying: boolean;
  selectedCategory: string;
  searchQuery: string;
}

export const NewsPortal: React.FC<NewsPortalProps> = ({
  onOpenArticle,
  onOpenRadioStudio,
  onToggleRadio,
  isRadioPlaying,
  selectedCategory,
  searchQuery
}) => {
  // Filter articles based on selected category and search query
  const filteredArticles = useMemo(() => {
    return ARTICLES.filter((art) => {
      const matchesCategory = selectedCategory === 'todas' || art.category === selectedCategory;
      const matchesSearch = !searchQuery.trim() || 
        art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        art.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        art.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  const leadArticle = useMemo(() => {
    return filteredArticles.find((a) => a.isLead) || filteredArticles[0];
  }, [filteredArticles]);

  const secondaryArticles = useMemo(() => {
    if (!leadArticle) return filteredArticles;
    return filteredArticles.filter((a) => a.id !== leadArticle.id && !a.isOpinion);
  }, [filteredArticles, leadArticle]);

  const opinionArticles = useMemo(() => {
    return ARTICLES.filter((a) => a.isOpinion);
  }, []);

  const mostReadArticles = useMemo(() => {
    return [...ARTICLES].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 4);
  }, []);

  return (
    <main class="max-w-7xl mx-auto px-4 py-8 space-y-10">
      
      {/* Search Header Notification if active */}
      {searchQuery && (
        <div class="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>Resultados para la búsqueda: <strong>"{searchQuery}"</strong> ({filteredArticles.length} noticias encontradas)</span>
        </div>
      )}

      {/* Primary Newspaper Grid (El Mundo Layout: Lead 8 cols / Sidebar 4 cols) */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Main Content Area (8 Cols) */}
        <div class="lg:col-span-8 space-y-10">
          
          {/* Lead Headline Story (Noticia Portada) */}
          {leadArticle && (
            <article className="group cursor-pointer border-b-2 border-zinc-950 dark:border-zinc-100 pb-8" onClick={() => onOpenArticle(leadArticle)}>
              <div class="space-y-4">
                
                {/* Category Badge & Live Tag */}
                <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-500">
                  <span class="px-2 py-0.5 bg-red-700 text-white rounded-xs">{leadArticle.categoryLabel}</span>
                  <span>•</span>
                  <span class="flex items-center gap-1 font-mono text-zinc-500">
                    <Clock class="w-3.5 h-3.5 text-amber-500" /> {leadArticle.timeAgo}
                  </span>
                </div>

                {/* Big Lead Title */}
                <h2 class="font-serif-title text-3xl sm:text-4xl md:text-5xl font-black text-zinc-950 dark:text-white leading-[1.1] group-hover:text-red-700 dark:group-hover:text-red-500 transition-colors">
                  {leadArticle.title}
                </h2>

                {/* Subtitle */}
                <p class="font-news-body text-base md:text-lg text-zinc-700 dark:text-zinc-300 leading-relaxed font-medium">
                  {leadArticle.subtitle}
                </p>

                {/* Main Hero Photo */}
                <div class="relative overflow-hidden rounded-xl shadow-md aspect-16/9 bg-zinc-900">
                  <img
                    src={leadArticle.imageUrl}
                    alt={leadArticle.title}
                    class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div class="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 text-white">
                    <p class="text-xs font-sans italic opacity-90">{leadArticle.imageCaption}</p>
                  </div>
                </div>

                {/* Lead Footer */}
                <div class="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 font-sans pt-2">
                  <span class="font-bold text-zinc-900 dark:text-zinc-100">
                    Por {leadArticle.author} ({leadArticle.authorRole})
                  </span>
                  <div class="flex items-center gap-4 font-mono">
                    <span class="flex items-center gap-1">
                      <MessageSquare class="w-3.5 h-3.5 text-red-600" /> {leadArticle.commentsCount} comentarios
                    </span>
                    <span class="flex items-center gap-1">
                      <Eye class="w-3.5 h-3.5 text-zinc-400" /> {leadArticle.viewsCount.toLocaleString()} lecturas
                    </span>
                  </div>
                </div>

              </div>
            </article>
          )}

          {/* Secondary News Grid (2 Columns of Articles) */}
          <div class="space-y-6">
            <div class="flex items-center justify-between border-b-2 border-red-700 pb-2">
              <h3 class="font-serif-title text-2xl font-black text-zinc-950 dark:text-white uppercase tracking-tight flex items-center gap-2">
                <span class="w-3 h-3 bg-red-700 inline-block"></span>
                ALMERÍA Y PROVINCIA AL DÍA
              </h3>
              <span class="text-xs font-mono text-zinc-500 uppercase">EDICIÓN DIGITAL 24H</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              {secondaryArticles.map((article) => (
                <article
                  key={article.id}
                  onClick={() => onOpenArticle(article)}
                  class="group cursor-pointer bg-white dark:bg-zinc-900/60 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-red-600 transition-all shadow-xs flex flex-col justify-between"
                >
                  <div class="space-y-3">
                    {/* Card Category */}
                    <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                      <span>{article.categoryLabel}</span>
                      <span class="font-mono text-zinc-400 font-normal">{article.timeAgo}</span>
                    </div>

                    {/* Image */}
                    <div class="overflow-hidden rounded-lg aspect-16/10 bg-zinc-800">
                      <img
                        src={article.imageUrl}
                        alt={article.title}
                        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>

                    {/* Headline */}
                    <h4 class="font-serif-title text-lg font-bold text-zinc-950 dark:text-white leading-snug group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors">
                      {article.title}
                    </h4>

                    {/* Excerpt */}
                    <p class="font-news-body text-xs text-zinc-600 dark:text-zinc-400 line-clamp-3">
                      {article.subtitle}
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div class="pt-4 mt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 font-sans">
                    <span class="font-bold text-zinc-700 dark:text-zinc-300">{article.author}</span>
                    <span class="text-red-700 dark:text-red-400 font-semibold group-hover:underline flex items-center gap-0.5">
                      Leer Noticia <ChevronRight class="w-3.5 h-3.5" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>

        </div>

        {/* Right Newspaper Sidebar (4 Cols: Opinión, Radio Card, Weather & Popular) */}
        <aside class="lg:col-span-4 space-y-8">
          
          {/* Radio Almería 24h Special Feature Box */}
          <div class="bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950 text-white rounded-2xl p-6 border-2 border-red-700 shadow-xl space-y-4">
            <div class="flex items-center justify-between">
              <span class="inline-flex items-center gap-1 bg-red-600 text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full tracking-wider">
                <Radio class="w-3 h-3 animate-pulse" /> LA RADIO MÁS IMPORTANTE
              </span>
              <span class="text-xs font-mono text-yellow-400">94.177 FM</span>
            </div>

            <div>
              <h3 class="font-serif-title text-2xl font-black tracking-wide text-white">
                Radio Almería 24h
              </h3>
              <p class="text-xs text-zinc-300 mt-1">
                La voz en directo de Almería, el Almanzora y la costa. Escucha nuestras tertulias, deportes y la última hora.
              </p>
            </div>

            {/* Radio Station Player Control inside Box */}
            <div class="bg-zinc-900/90 border border-zinc-800 p-4 rounded-xl flex items-center justify-between gap-3">
              <div>
                <span class="text-[10px] text-red-400 font-mono font-bold uppercase">AHORA EN EMISIÓN</span>
                <p class="text-xs font-bold text-white truncate max-w-[160px]">{RADIO_STATION_INFO.currentShow}</p>
                <p class="text-[11px] text-zinc-400 truncate">{RADIO_STATION_INFO.presenter}</p>
              </div>

              <button
                onClick={onToggleRadio}
                class={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all shadow-md ${
                  isRadioPlaying
                    ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                <Radio class="w-4 h-4" />
                <span>{isRadioPlaying ? 'PAUSAR' : 'DIRECTO'}</span>
              </button>
            </div>

            <button
              onClick={onOpenRadioStudio}
              class="w-full text-center text-xs font-bold text-yellow-400 hover:text-white underline underline-offset-2 flex items-center justify-center gap-1"
            >
              <Sparkles class="w-3.5 h-3.5" />
              Ver parrilla completa del estudio
            </button>
          </div>

          {/* Tribuna de Opinión (El Mundo Columnists) */}
          <div class="bg-white dark:bg-zinc-900 p-6 rounded-xl border border-zinc-300 dark:border-zinc-800 shadow-xs space-y-6">
            <div class="border-b-2 border-zinc-900 dark:border-white pb-2 flex items-center justify-between">
              <h3 class="font-serif-title text-xl font-black text-zinc-950 dark:text-white uppercase tracking-tight">
                TRIBUNA DE ALMERÍA
              </h3>
              <span class="text-xs font-mono text-red-700 dark:text-red-400 font-bold">OPINIÓN</span>
            </div>

            <div class="space-y-6">
              {opinionArticles.map((op) => (
                <div
                  key={op.id}
                  onClick={() => onOpenArticle(op)}
                  class="cursor-pointer group space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-4 last:border-0 last:pb-0"
                >
                  <div class="flex items-center gap-3">
                    {op.authorAvatar && (
                      <img
                        src={op.authorAvatar}
                        alt={op.author}
                        class="w-11 h-11 rounded-full object-cover border-2 border-red-700 grayscale group-hover:grayscale-0 transition-all"
                      />
                    )}
                    <div>
                      <h5 class="font-bold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-red-700 dark:group-hover:text-red-400">
                        {op.author}
                      </h5>
                      <span class="text-[11px] text-zinc-500">{op.authorRole}</span>
                    </div>
                  </div>

                  <h4 class="font-serif-title text-base font-bold text-zinc-900 dark:text-white leading-snug group-hover:underline">
                    {op.title}
                  </h4>
                  <p class="font-news-body text-xs text-zinc-600 dark:text-zinc-400 italic line-clamp-2">
                    "{op.subtitle}"
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Lo Más Leído en Almería (Ranking) */}
          <div class="bg-zinc-100 dark:bg-zinc-900/40 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div class="flex items-center gap-2 text-red-700 dark:text-red-500 font-bold text-sm uppercase tracking-wider border-b border-zinc-300 dark:border-zinc-800 pb-2">
              <TrendingUp class="w-4 h-4" />
              <span>LO MÁS LEÍDO HOY</span>
            </div>

            <div class="space-y-4">
              {mostReadArticles.map((art, idx) => (
                <div
                  key={art.id}
                  onClick={() => onOpenArticle(art)}
                  class="cursor-pointer group flex items-start gap-3 border-b border-zinc-200 dark:border-zinc-800/60 pb-3 last:border-0"
                >
                  <span class="font-serif-title text-3xl font-black text-red-700 dark:text-red-600 shrink-0 leading-none">
                    0{idx + 1}
                  </span>
                  <div class="space-y-1">
                    <h5 class="font-serif-title text-xs md:text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors">
                      {art.title}
                    </h5>
                    <span class="text-[10px] text-zinc-500 font-mono">{art.viewsCount.toLocaleString()} visitas</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Weather & Coastal Info Widget */}
          <div class="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-zinc-300 dark:border-zinc-800 space-y-3">
            <h4 class="font-bold text-xs uppercase tracking-wider text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <Sun class="w-4 h-4 text-amber-500" />
              EL TIEMPO EN LA PROVINCIA DE ALMERÍA
            </h4>
            <div class="grid grid-cols-2 gap-2 text-xs font-mono">
              <div class="p-2 bg-zinc-50 dark:bg-zinc-800/60 rounded border border-zinc-200 dark:border-zinc-800">
                <span class="text-zinc-500 text-[10px] block">ALMERÍA CAPITAL</span>
                <strong class="text-amber-600 dark:text-amber-400">31°C Sol</strong>
              </div>
              <div class="p-2 bg-zinc-50 dark:bg-zinc-800/60 rounded border border-zinc-200 dark:border-zinc-800">
                <span class="text-zinc-500 text-[10px] block">EL ALMANZORA</span>
                <strong class="text-amber-600 dark:text-amber-400">33°C Despejado</strong>
              </div>
              <div class="p-2 bg-zinc-50 dark:bg-zinc-800/60 rounded border border-zinc-200 dark:border-zinc-800">
                <span class="text-zinc-500 text-[10px] block">EL EJIDO / PONIENTE</span>
                <strong class="text-amber-600 dark:text-amber-400">29°C Brisa Mar</strong>
              </div>
              <div class="p-2 bg-zinc-50 dark:bg-zinc-800/60 rounded border border-zinc-200 dark:border-zinc-800">
                <span class="text-zinc-500 text-[10px] block">CABO DE GATA</span>
                <strong class="text-emerald-600 dark:text-emerald-400">Bandera Verde</strong>
              </div>
            </div>
          </div>

        </aside>

      </div>
    </main>
  );
};
