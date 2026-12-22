import { useState } from 'react';
import { wordInfo } from '../learning/wordInfo';
import { useGame } from '../state/store';
import { speak, canSpeak } from '../audio/audio';
import { Icon } from './Icon';
import { getBook, toggleFavorite } from '../learning/wordbook';

/** Shows a word with its meaning, example, level and a speaker button. */
export function WordCard({ word, points, compact, onSave }: { word: string; points?: number; compact?: boolean; onSave?: boolean }) {
  const settings = useGame((s) => s.settings);
  const saveWords = useGame((s) => s.saveWordsToBook);
  const info = wordInfo(word);
  const [saved, setSaved] = useState(() => !!getBook()[word]?.saved);
  const [fav, setFav] = useState(() => !!getBook()[word]?.favorite);
  const l = settings.learning;
  return (
    <div className={`word-card ${compact ? 'compact' : ''}`}>
      <div className="word-card-head">
        <h3>{word}</h3>
        {canSpeak() && (
          <button className="icon-btn" aria-label={`Say ${word}`} title="Listen" onClick={() => speak(word, settings.accent)}>
            <Icon name="speaker" />
          </button>
        )}
        {l.showLevel && info.level && <span className="level-chip" title="Estimated level">{info.level}</span>}
        {points != null && <span className="points-chip">{points} pts</span>}
      </div>
      {info.partOfSpeech && <p className="pos">{info.partOfSpeech}</p>}
      {l.showMeanings && <p className="meaning">{info.meaning || 'No meaning available yet.'}</p>}
      {l.showMeanings && l.showExamples && info.example && (
        <p className="example">
          <span>Example:</span> {info.example}
        </p>
      )}
      {info.source === 'wordnet' && l.showMeanings && <p className="source">Meaning from WordNet.</p>}
      {onSave && (
        <div className="word-card-actions">
          <button
            className={`chip-btn ${saved ? 'on' : ''}`}
            onClick={() => {
              saveWords([word]);
              setSaved(true);
            }}
          >
            <Icon name={saved ? 'check' : 'book'} size={14} /> {saved ? 'Saved' : 'Save to Word Book'}
          </button>
          <button
            className={`chip-btn ${fav ? 'on' : ''}`}
            aria-label="Favorite"
            onClick={() => {
              toggleFavorite(word);
              setFav(!fav);
              setSaved(true);
            }}
          >
            <Icon name={fav ? 'heart' : 'heartOutline'} size={14} /> Favorite
          </button>
        </div>
      )}
    </div>
  );
}
