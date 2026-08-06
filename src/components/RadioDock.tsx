import React from 'react';
import { RadioPlayer } from './RadioPlayer';
import { RadioStudioModal } from './RadioStudioModal';
import { closeStudio, openStudio, toggleRadio, useRadio } from '../lib/radioStore';

/**
 * Isla que agrupa el reproductor y la ficha de la emisora, y que el Layout monta en TODAS
 * las páginas con transition:persist. Al no destruirse en cada navegación, el
 * <audio> no se reinicia: la emisión sigue sonando mientras se lee una noticia.
 */
export const RadioDock: React.FC = () => {
  const { isPlaying, isStudioOpen } = useRadio();

  return (
    <>
      <RadioPlayer
        isPlaying={isPlaying}
        onTogglePlay={toggleRadio}
        onOpenStudio={openStudio}
      />
      <RadioStudioModal
        isOpen={isStudioOpen}
        onClose={closeStudio}
        isPlaying={isPlaying}
        onTogglePlay={toggleRadio}
      />
    </>
  );
};
