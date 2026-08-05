import React, { useState } from 'react';
import { X, Volume2, VolumeX, MessageSquare, Share2, Clock, Calendar, User, Tag, ThumbsUp, Send, Check } from 'lucide-react';
import type { Article } from '../data/newsData';

interface ArticleModalProps {
  article: Article | null;
  onClose: () => void;
  onSelectCategory: (cat: string) => void;
}

export const ArticleModal: React.FC<ArticleModalProps> = ({ article, onClose, onSelectCategory }) => {
  if (!article) return null;

  const [textSize, setTextSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [likesCount, setLikesCount] = useState(article.viewsCount ? Math.floor(article.viewsCount / 12) : 48);
  const [hasLiked, setHasLiked] = useState(false);
  const [comments, setComments] = useState<Array<{ id: number; author: string; text: string; date: string }>>([
    { id: 1, author: "José Antonio (Almería Capital)", text: "Excelente cobertura periodística. El proyecto del AVE y el mar de plástico son vitales para nuestro futuro.", date: "Hace 20 min" },
    { id: 2, author: "María del Mar (El Ejido)", text: "Escuchando siempre la noticia en Radio Almería 24h mientras leo el periódico. ¡Enhorabuena!", date: "Hace 5 min" }
  ]);
  const [newCommentText, setNewCommentText] = useState("");
  const [newCommentName, setNewCommentName] = useState("");

  const textClasses = {
    sm: 'text-sm leading-relaxed',
    base: 'text-base md:text-lg leading-relaxed',
    lg: 'text-lg md:text-xl leading-relaxed'
  };

  const handleToggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      alert("Tu navegador no soporta la función de voz en texto.");
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      window.speechSynthesis.cancel();
      const textToRead = `${article.title}. ${article.subtitle}. ${article.content.join(' ')}`;
      const utterance = new SpeechSynthesisUtterance(textToRead);
      utterance.lang = 'es-ES';
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
      setIsSpeaking(true);
    }
  };

  const handleLike = () => {
    if (!hasLiked) {
      setLikesCount(prev => prev + 1);
      setHasLiked(true);
    }
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    const authorName = newCommentName.trim() || "Lector de Almería";
    setComments(prev => [
      { id: Date.now(), author: authorName, text: newCommentText.trim(), date: "Ahora mismo" },
      ...prev
    ]);
    setNewCommentText("");
    setNewCommentName("");
  };

  const handleCloseModal = () => {
    if (isSpeaking && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onClose();
  };

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div class="bg-[#FAF8F5] dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl relative border border-zinc-300 dark:border-zinc-800">
        
        {/* Sticky Header Bar */}
        <div class="bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between sticky top-0 z-20">
          <div class="flex items-center gap-3">
            <span 
              onClick={() => { handleCloseModal(); onSelectCategory(article.category); }}
              class="cursor-pointer font-bold text-xs uppercase px-2.5 py-1 bg-red-700 text-white rounded-xs hover:bg-red-800 transition-colors"
            >
              {article.categoryLabel}
            </span>
            <span class="text-xs text-zinc-500 hidden sm:inline font-mono">
              {article.readTime}
            </span>
          </div>

          <div class="flex items-center gap-3">
            {/* Font Size Selector */}
            <div class="hidden sm:flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg text-xs font-bold">
              <button
                onClick={() => setTextSize('sm')}
                class={`px-2 py-0.5 rounded ${textSize === 'sm' ? 'bg-red-600 text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
              >
                A-
              </button>
              <button
                onClick={() => setTextSize('base')}
                class={`px-2 py-0.5 rounded ${textSize === 'base' ? 'bg-red-600 text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
              >
                A
              </button>
              <button
                onClick={() => setTextSize('lg')}
                class={`px-2 py-0.5 rounded ${textSize === 'lg' ? 'bg-red-600 text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
              >
                A+
              </button>
            </div>

            {/* Read Aloud Button */}
            <button
              onClick={handleToggleSpeech}
              class={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                isSpeaking
                  ? 'bg-amber-500 text-zinc-950 animate-pulse'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-red-600 hover:text-white'
              }`}
              title="Escuchar locución del artículo"
            >
              {isSpeaking ? <VolumeX class="w-4 h-4" /> : <Volume2 class="w-4 h-4 text-red-600" />}
              <span class="hidden sm:inline">{isSpeaking ? 'Detener Voz' : 'Escuchar Noticia'}</span>
            </button>

            {/* Close Modal */}
            <button
              onClick={handleCloseModal}
              class="p-1.5 text-zinc-500 hover:text-zinc-950 dark:hover:text-white bg-zinc-100 dark:bg-zinc-800 rounded-full transition-colors"
            >
              <X class="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Article Body */}
        <article class="p-6 md:p-10 max-w-3xl mx-auto space-y-6 font-news-body">
          
          {/* Article Header */}
          <div class="space-y-3">
            <h1 class="font-serif-title text-3xl sm:text-4xl md:text-5xl font-black text-zinc-950 dark:text-white leading-tight">
              {article.title}
            </h1>
            <p class="text-lg md:text-xl font-sans text-zinc-700 dark:text-zinc-300 font-medium leading-normal border-l-4 border-red-700 pl-4">
              {article.subtitle}
            </p>
          </div>

          {/* Author Metadata */}
          <div class="flex flex-wrap items-center justify-between border-y border-zinc-200 dark:border-zinc-800 py-3 text-xs md:text-sm text-zinc-600 dark:text-zinc-400 gap-3 font-sans">
            <div class="flex items-center gap-3">
              {article.authorAvatar ? (
                <img src={article.authorAvatar} alt={article.author} class="w-10 h-10 rounded-full object-cover border border-red-700" />
              ) : (
                <div class="w-10 h-10 rounded-full bg-red-700 text-white flex items-center justify-center font-bold">
                  {article.author.charAt(0)}
                </div>
              )}
              <div>
                <p class="font-extrabold text-zinc-900 dark:text-zinc-100">{article.author}</p>
                <p class="text-xs text-zinc-500">{article.authorRole}</p>
              </div>
            </div>

            <div class="flex items-center gap-4 text-xs font-mono">
              <span class="flex items-center gap-1">
                <Calendar class="w-3.5 h-3.5 text-red-600" /> {article.date}
              </span>
              <span class="flex items-center gap-1">
                <Clock class="w-3.5 h-3.5 text-amber-500" /> {article.timeAgo}
              </span>
            </div>
          </div>

          {/* Main Article Image */}
          <figure class="space-y-2">
            <img
              src={article.imageUrl}
              alt={article.title}
              class="w-full h-auto max-h-[460px] object-cover rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800"
            />
            <figcaption class="text-xs font-sans text-zinc-500 dark:text-zinc-400 italic text-center">
              Photo: {article.imageCaption}
            </figcaption>
          </figure>

          {/* Article Text Paragraphs */}
          <div class={`space-y-4 text-zinc-800 dark:text-zinc-200 ${textClasses[textSize]}`}>
            {article.content.map((paragraph, idx) => (
              <p key={idx} class={idx === 0 ? "first-letter:text-5xl first-letter:font-serif-title first-letter:font-black first-letter:mr-2 first-letter:float-left first-letter:text-red-700" : ""}>
                {paragraph}
              </p>
            ))}
          </div>

          {/* Article Tags */}
          <div class="flex flex-wrap items-center gap-2 pt-4 border-t border-zinc-200 dark:border-zinc-800 font-sans text-xs">
            <span class="font-bold text-zinc-500 flex items-center gap-1">
              <Tag class="w-3.5 h-3.5 text-red-600" /> ETIQUETAS:
            </span>
            {article.tags.map((tag, i) => (
              <span key={i} class="bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 px-2.5 py-1 rounded-full font-medium">
                #{tag}
              </span>
            ))}
          </div>

          {/* Interactive Engagement Bar */}
          <div class="flex items-center justify-between bg-zinc-100 dark:bg-zinc-800/60 p-4 rounded-xl font-sans">
            <button
              onClick={handleLike}
              class={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                hasLiked
                  ? 'bg-red-700 text-white'
                  : 'bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-red-50 dark:hover:bg-zinc-800 border border-zinc-300 dark:border-zinc-700'
              }`}
            >
              <ThumbsUp class="w-4 h-4" />
              <span>{hasLiked ? '¡Te gusta!' : 'Recomendar noticia'} ({likesCount})</span>
            </button>

            <span class="text-xs text-zinc-500 font-mono">
              💬 {comments.length} comentarios
            </span>
          </div>

          {/* Comments Section */}
          <div class="space-y-6 pt-6 border-t border-zinc-300 dark:border-zinc-800 font-sans">
            <h3 class="text-xl font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <MessageSquare class="w-5 h-5 text-red-700" />
              Opinión de los lectores ({comments.length})
            </h3>

            {/* Comment Form */}
            <form onSubmit={handleAddComment} class="bg-white dark:bg-zinc-950 p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Tu nombre (ej: Manuel de Roquetas)"
                  value={newCommentName}
                  onChange={(e) => setNewCommentName(e.target.value)}
                  class="bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-red-600"
                />
              </div>
              <textarea
                placeholder="Escribe tu opinión sobre esta noticia de Almería..."
                rows={3}
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                class="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-red-600"
                required
              />
              <button
                type="submit"
                class="bg-red-700 hover:bg-red-800 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-2 transition-colors ml-auto"
              >
                <Send class="w-3.5 h-3.5" />
                Publicar Comentario
              </button>
            </form>

            {/* Comments List */}
            <div class="space-y-3">
              {comments.map((c) => (
                <div key={c.id} class="bg-white dark:bg-zinc-950/70 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-red-700 dark:text-red-400">{c.author}</span>
                    <span class="text-zinc-400 font-mono text-[10px]">{c.date}</span>
                  </div>
                  <p class="text-xs text-zinc-700 dark:text-zinc-300">{c.text}</p>
                </div>
              ))}
            </div>

          </div>

        </article>
      </div>
    </div>
  );
};
