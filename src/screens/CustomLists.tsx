import { useMemo, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { Button, Modal, ScreenHeader, Segmented } from '../components/ui';
import {
  checkPlayability,
  cleanWord,
  listCustomLists,
  listToCSV,
  newListId,
  parseWordList,
  saveCustomLists,
  SAMPLE_LISTS,
  type CustomList,
  type CustomWord,
  type ImportResult,
} from '../learning/customLists';
import { downloadFile, readFileText } from '../storage/storage';
import { Icon } from '../components/Icon';
import { getDictionary } from '../dictionary/service';
import { presetConfig } from '../game/config';

export function CustomLists() {
  const go = useGame((s) => s.go);
  const setSetupMode = useGame((s) => s.setSetupMode);
  const [lists, setLists] = useState<CustomList[]>(() => listCustomLists());
  const [editing, setEditing] = useState<CustomList | null>(null);
  const [del, setDel] = useState<CustomList | null>(null);
  const save = (all: CustomList[]) => {
    saveCustomLists(all);
    setLists(all);
  };
  const startWith = (l: CustomList, mode: 'only' | 'plusEasy' | 'plusAll' | 'bonus') => {
    const cfg = { ...presetConfig('learning'), wordLevel: mode === 'bonus' ? ('A1-A2' as const) : ('custom' as const), customListId: l.id, customListMode: mode };
    useGame.setState({ lastSetup: { config: cfg, players: [{ name: 'You', color: '#b8432f', icon: 'star', kind: 'human' }, { name: 'Sunny', color: '#2f6db5', icon: 'sun', kind: 'computer', difficulty: 'normal', personality: 'cheerful' }], mode: 'computer', first: 'random' } });
    setSetupMode('computer');
    go('setup');
  };

  if (editing)
    return (
      <ListEditor
        list={editing}
        onCancel={() => setEditing(null)}
        onSave={(l) => {
          const rest = lists.filter((x) => x.id !== l.id);
          save([{ ...l, updatedAt: Date.now() }, ...rest]);
          setEditing(null);
        }}
      />
    );

  return (
    <div className="page">
      <ScreenHeader title="Custom Word List" onBack={() => go('menu')}>
        <Button kind="primary" small icon="edit" onClick={() => setEditing({ id: newListId(), name: '', description: '', words: [], updatedAt: Date.now() })}>
          Create a Word List
        </Button>
      </ScreenHeader>
      <p className="lead">Make word lists for your lessons. Students can play with only your words, or get extra points for them.</p>
      {lists.length === 0 && (
        <div className="card-section">
          <h3>Start with an example</h3>
          <div className="sample-grid">
            {SAMPLE_LISTS.map((s) => (
              <button
                key={s.name}
                className="sample-card"
                onClick={() => {
                  const words = parseWordList(s.words.split(' ').join('\n'), 'txt').words;
                  setEditing({ id: newListId(), name: s.name, description: s.description, words, updatedAt: Date.now() });
                }}
              >
                <b>{s.name}</b>
                <small>{s.description}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      <ul className="lists">
        {lists.map((l) => {
          const p = checkPlayability(l.words.map((w) => w.word));
          return (
            <li key={l.id} className="list-card">
              <div>
                <h3>{l.name}</h3>
                <p className="muted">{l.description || 'No description.'}</p>
                <p className="small">
                  {l.words.length} words · {p.ok ? <span className="ok-text">Good for playing</span> : <span className="warn-text">Small list</span>}
                </p>
              </div>
              <div className="list-actions">
                <Button small icon="play" kind="primary" onClick={() => startWith(l, 'plusEasy')}>
                  Play
                </Button>
                <Button small icon="star" onClick={() => startWith(l, 'bonus')}>
                  Bonus Words
                </Button>
                <Button small icon="edit" onClick={() => setEditing(structuredClone(l))}>
                  Edit
                </Button>
                <Button small icon="download" onClick={() => downloadFile(`${l.name || 'word-list'}.csv`, listToCSV(l), 'text/csv')}>
                  CSV
                </Button>
                <Button small icon="download" onClick={() => downloadFile(`${l.name || 'word-list'}.json`, JSON.stringify({ name: l.name, description: l.description, words: l.words }, null, 2))}>
                  JSON
                </Button>
                <Button small kind="danger" icon="trash" onClick={() => setDel(l)}>
                  Delete
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {del && (
        <Modal title="Delete this word list?" onClose={() => setDel(null)}>
          <p>
            "{del.name}" will be deleted. You cannot undo this.
          </p>
          <div className="modal-actions">
            <Button kind="ghost" onClick={() => setDel(null)}>
              Cancel
            </Button>
            <Button
              kind="danger"
              onClick={() => {
                save(lists.filter((x) => x.id !== del.id));
                setDel(null);
              }}
            >
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ListEditor({ list, onSave, onCancel }: { list: CustomList; onSave: (l: CustomList) => void; onCancel: () => void }) {
  const [l, setL] = useState<CustomList>(list);
  const [paste, setPaste] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [entry, setEntry] = useState<CustomWord>({ word: '', type: '', meaning: '', example: '', level: '' });
  const [entryErr, setEntryErr] = useState('');
  const [fmt, setFmt] = useState<'auto' | 'txt' | 'csv' | 'json'>('auto');
  const fileRef = useRef<HTMLInputElement>(null);
  const play = useMemo(() => checkPlayability(l.words.map((w) => w.word)), [l.words]);
  const dict = getDictionary();
  const notInDict = l.words.filter((w) => !dict?.get(w.word)).length;

  const addParsed = (text: string, format: typeof fmt) => {
    try {
      const r = parseWordList(text, format, l.words);
      setResult(r);
      setError('');
      setL({ ...l, words: [...l.words, ...r.words] });
    } catch {
      setError("We couldn't open this word list.");
    }
  };

  return (
    <div className="page">
      <ScreenHeader title={list.name ? `Edit: ${list.name}` : 'Create a Word List'} onBack={onCancel}>
        <Button kind="primary" icon="save" disabled={!l.name.trim() || !l.words.length} onClick={() => onSave({ ...l, name: l.name.trim() })}>
          Save List
        </Button>
      </ScreenHeader>
      <div className="setup-grid">
        <section className="card-section">
          <label className="field">
            <span className="field-label">List Name</span>
            <input value={l.name} maxLength={40} placeholder="Unit 1 Vocabulary" onChange={(e) => setL({ ...l, name: e.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">Description</span>
            <input value={l.description} maxLength={120} placeholder="Words for our lesson" onChange={(e) => setL({ ...l, description: e.target.value })} />
          </label>
          <h3 className="sub">Add many words</h3>
          <textarea className="paste" rows={6} placeholder={'APPLE\nBANANA\nORANGE\nGRAPE\nMANGO'} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Paste words" />
          <Segmented label="Format" value={fmt} options={[{ value: 'auto', label: 'Auto' }, { value: 'txt', label: 'One per line' }, { value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }]} onChange={setFmt} />
          <div className="row-actions">
            <Button
              icon="check"
              disabled={!paste.trim()}
              onClick={() => {
                addParsed(paste, fmt);
                setPaste('');
              }}
            >
              Add Words
            </Button>
            <Button icon="upload" onClick={() => fileRef.current?.click()}>
              Import File
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.csv,.json,text/plain,text/csv,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const text = await readFileText(f);
                  const ext = f.name.split('.').pop()?.toLowerCase();
                  addParsed(text, ext === 'json' ? 'json' : ext === 'csv' ? 'csv' : ext === 'txt' ? 'txt' : 'auto');
                } catch {
                  setError("We couldn't open this word list.");
                }
              }}
            />
          </div>
          {error && <p className="msg msg-error">{error}</p>}
          {result && (
            <div className="msg msg-info">
              Added {result.words.length} words.
              {result.duplicates > 0 && ` Removed ${result.duplicates} repeated word${result.duplicates === 1 ? '' : 's'}.`}
              {result.skipped.length > 0 && (
                <ul className="skipped">
                  {result.skipped.slice(0, 8).map((s, i) => (
                    <li key={i}>
                      <b>{s.text}</b>: {s.reason}
                    </li>
                  ))}
                  {result.skipped.length > 8 && <li>…and {result.skipped.length - 8} more</li>}
                </ul>
              )}
            </div>
          )}
          <h3 className="sub">Add one word</h3>
          <div className="entry-grid">
            <input placeholder="Word" value={entry.word} onChange={(e) => setEntry({ ...entry, word: e.target.value })} aria-label="Word" />
            <input placeholder="Word Type (noun, verb...)" value={entry.type} onChange={(e) => setEntry({ ...entry, type: e.target.value })} aria-label="Word Type" />
            <input placeholder="Meaning" value={entry.meaning} onChange={(e) => setEntry({ ...entry, meaning: e.target.value })} aria-label="Meaning" />
            <input placeholder="Example" value={entry.example} onChange={(e) => setEntry({ ...entry, example: e.target.value })} aria-label="Example" />
            <input placeholder="Level (A1, A2...)" value={entry.level} onChange={(e) => setEntry({ ...entry, level: e.target.value })} aria-label="Level" />
            <Button
              icon="check"
              onClick={() => {
                const c = cleanWord(entry.word);
                if (!c.word) return setEntryErr(c.reason === 'empty' ? 'Write a word first.' : c.reason!);
                if (l.words.some((w) => w.word === c.word)) return setEntryErr('This word is already in the list.');
                setL({ ...l, words: [...l.words, { ...entry, word: c.word }] });
                setEntry({ word: '', type: '', meaning: '', example: '', level: '' });
                setEntryErr('');
              }}
            >
              Add
            </Button>
          </div>
          {entryErr && <p className="msg msg-error">{entryErr}</p>}
        </section>
        <section className="card-section">
          <h3>
            Words <span className="muted">({l.words.length})</span>
          </h3>
          <div className={`playability ${play.ok ? 'ok' : 'warn'}`}>
            <b>{play.ok ? 'This list is good for playing.' : 'Check your list'}</b>
            <ul>
              <li>{play.count} words, {play.short} short words (2–3 letters)</li>
              <li>Average length: {play.avgLength.toFixed(1)} letters · {play.letters} different letters</li>
              <li>Crossing words: {Math.round(play.crossScore * 100)}%</li>
              {notInDict > 0 && <li>{notInDict} word{notInDict === 1 ? ' is' : 's are'} not in our main word list (that's OK in your list).</li>}
            </ul>
            {play.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
          <ul className="word-chips">
            {l.words.map((w) => (
              <li key={w.word} title={w.meaning || undefined}>
                {w.word}
                <button aria-label={`Remove ${w.word}`} onClick={() => setL({ ...l, words: l.words.filter((x) => x.word !== w.word) })}>
                  <Icon name="close" size={12} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
