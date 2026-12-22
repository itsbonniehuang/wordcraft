import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { ScreenHeader, Segmented, Button, Select } from '../components/ui';
import { getBook, removeEntry, toggleFavorite, type BookEntry } from '../learning/wordbook';
import { wordInfo } from '../learning/wordInfo';
import { speak, canSpeak } from '../audio/audio';
import { Icon } from '../components/Icon';
import { downloadFile } from '../storage/storage';
import { getDictionary } from '../dictionary/service';

type View = 'all' | 'saved' | 'new' | 'fav' | 'recent';
const WEEK = 7 * 24 * 3600 * 1000;

export function WordBook() {
  const go = useGame((s) => s.go);
  const settings = useGame((s) => s.settings);
  const [view, setView] = useState<View>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'az' | 'level' | 'date'>('date');
  const [open, setOpen] = useState<string | null>(null);
  const [ver, setVer] = useState(0);
  const book = useMemo(() => getBook(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const dict = getDictionary();
  const lv = (w: string) => dict?.get(w)?.level ?? 9;

  const entries = Object.values(book)
    .filter((e) => {
      if (view === 'saved') return e.saved;
      if (view === 'fav') return e.favorite;
      if (view === 'new') return e.played && Date.now() - e.firstPlayed < WEEK;
      if (view === 'recent') return e.played;
      return true;
    })
    .filter((e) => !q || e.word.includes(q.toUpperCase()))
    .sort((a, b) => {
      if (view === 'recent') return b.lastPlayed - a.lastPlayed;
      if (sort === 'az') return a.word.localeCompare(b.word);
      if (sort === 'level') return lv(a.word) - lv(b.word) || a.word.localeCompare(b.word);
      return b.lastPlayed - a.lastPlayed;
    });
  const shown = view === 'recent' ? entries.slice(0, 50) : entries;

  const exportCSV = () => {
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const rows = ['word,part of speech,meaning,example,level,saved,favorite,times played,best score,first played'];
    for (const e of entries) {
      const i = wordInfo(e.word);
      rows.push([e.word, i.partOfSpeech, i.meaning, i.example, i.level, e.saved ? 'yes' : 'no', e.favorite ? 'yes' : 'no', String(e.times), String(e.bestScore), new Date(e.firstPlayed).toISOString().slice(0, 10)].map(esc).join(','));
    }
    downloadFile('wordcraft-word-book.csv', rows.join('\n'), 'text/csv');
  };

  return (
    <div className="page">
      <ScreenHeader title="Word Book" onBack={() => go('menu')}>
        <Button small icon="download" onClick={exportCSV} disabled={!entries.length}>
          Export CSV
        </Button>
      </ScreenHeader>
      <div className="toolbar">
        <Segmented
          value={view}
          options={[
            { value: 'all', label: 'All Words' },
            { value: 'saved', label: 'Saved Words' },
            { value: 'new', label: 'New Words' },
            { value: 'fav', label: 'Favorite Words' },
            { value: 'recent', label: 'Recently Played' },
          ]}
          onChange={setView}
        />
        <input className="search" placeholder="Search words" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search words" />
        {view !== 'recent' && (
          <Select
            label="Sort"
            value={sort}
            options={[
              { value: 'date', label: 'Date played' },
              { value: 'az', label: 'A to Z' },
              { value: 'level', label: 'Level' },
            ]}
            onChange={setSort}
          />
        )}
      </div>
      {shown.length === 0 ? (
        <div className="empty-state">
          <Icon name="book" size={48} />
          <p>{Object.keys(book).length ? 'No words here yet.' : 'Play a game to fill your Word Book!'}</p>
        </div>
      ) : (
        <ul className="book-list">
          {shown.map((e) => (
            <BookRow
              key={e.word}
              e={e}
              open={open === e.word}
              onOpen={() => setOpen(open === e.word ? null : e.word)}
              onChange={() => setVer(ver + 1)}
              showLevel={settings.learning.showLevel}
              accent={settings.accent}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function BookRow({ e, open, onOpen, onChange, showLevel, accent }: { e: BookEntry; open: boolean; onOpen: () => void; onChange: () => void; showLevel: boolean; accent: 'en-US' | 'en-GB' }) {
  const i = wordInfo(e.word);
  return (
    <li className={`book-row ${open ? 'open' : ''}`}>
      <div className="book-main">
        <button className="book-word" onClick={onOpen} aria-expanded={open}>
          <b>{e.word}</b>
          {showLevel && i.level && <span className="level-chip">{i.level}</span>}
          <small>{i.meaning ? i.meaning.slice(0, 70) + (i.meaning.length > 70 ? '…' : '') : 'No meaning available yet.'}</small>
        </button>
        {canSpeak() && (
          <button className="icon-btn" aria-label={`Say ${e.word}`} onClick={() => speak(e.word, accent)}>
            <Icon name="speaker" size={18} />
          </button>
        )}
        <button
          className={`icon-btn ${e.favorite ? 'fav' : ''}`}
          aria-label={e.favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => {
            toggleFavorite(e.word);
            onChange();
          }}
        >
          <Icon name={e.favorite ? 'heart' : 'heartOutline'} size={18} />
        </button>
        {e.saved && (
          <button
            className="icon-btn"
            aria-label="Remove from saved words"
            title="Remove from saved words"
            onClick={() => {
              removeEntry(e.word);
              onChange();
            }}
          >
            <Icon name="trash" size={18} />
          </button>
        )}
      </div>
      {open && (
        <div className="book-detail">
          {i.partOfSpeech && <p className="pos">{i.partOfSpeech}</p>}
          <p>{i.meaning || 'No meaning available yet.'}</p>
          {i.example && (
            <p className="example">
              <span>Example:</span> {i.example}
            </p>
          )}
          <p className="muted small">
            Played {e.times} time{e.times === 1 ? '' : 's'}
            {e.bestScore ? ` · best ${e.bestScore} points` : ''} · first on {new Date(e.firstPlayed).toLocaleDateString('en-US', { dateStyle: 'medium' })}
          </p>
        </div>
      )}
    </li>
  );
}
