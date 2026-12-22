import { useRef, useState } from 'react';
import { useGame } from '../state/store';
import { Button, Modal, ScreenHeader } from '../components/ui';
import { deleteGame, downloadFile, isGameState, listSaves, loadGame, readFileText, saveGame } from '../storage/storage';
import { tileCount, newGameId } from '../game/engine/game';
import { rulesName } from '../game/config';

export function SavedGames() {
  const go = useGame((s) => s.go);
  const continueGame = useGame((s) => s.continueGame);
  const loadImported = useGame((s) => s.loadImported);
  const [saves, setSaves] = useState(() => listSaves());
  const [del, setDel] = useState<string | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="page">
      <ScreenHeader title="Saved Games" onBack={() => go('menu')}>
        <Button small icon="upload" onClick={() => fileRef.current?.click()}>
          Import Game
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const g = JSON.parse(await readFileText(f));
              if (!isGameState(g) || tileCount(g) !== g.totalTiles) throw new Error('bad');
              // imported games get a new id so they never replace a game on this device
              g.id = newGameId();
              saveGame(g, rulesName(g.config));
              setSaves(listSaves());
              setError('');
              loadImported(g);
            } catch {
              setError("We couldn't open your saved game.");
            }
          }}
        />
      </ScreenHeader>
      {error && <p className="msg msg-error">{error}</p>}
      {!saves.length && <p className="muted">No saved games yet.</p>}
      <ul className="lists">
        {saves.map((s) => (
          <li key={s.id} className="list-card">
            <div>
              <h3>{s.names.join(' vs ')}</h3>
              <p className="small">
                {s.scores.join(' – ')} · {s.rules} · {s.mode === 'computer' ? 'vs Computer' : 'with a Friend'} · {s.status === 'over' ? 'Finished' : 'Not finished'}
              </p>
              <p className="muted small">Last played {new Date(s.updatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            </div>
            <div className="list-actions">
              {s.status === 'playing' && (
                <Button small kind="primary" icon="play" onClick={() => continueGame(s.id)}>
                  Continue
                </Button>
              )}
              <Button
                small
                icon="download"
                onClick={() => {
                  const g = loadGame(s.id);
                  if (g) downloadFile(`wordcraft-game-${new Date(s.updatedAt).toISOString().slice(0, 10)}.json`, JSON.stringify(g));
                }}
              >
                Export Game
              </Button>
              <Button small kind="danger" icon="trash" onClick={() => setDel(s.id)}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {del && (
        <Modal title="Delete this saved game?" onClose={() => setDel(null)}>
          <p>You cannot undo this.</p>
          <div className="modal-actions">
            <Button kind="ghost" onClick={() => setDel(null)}>
              Cancel
            </Button>
            <Button
              kind="danger"
              onClick={() => {
                deleteGame(del);
                setSaves(listSaves());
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
