import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { Button, Modal, ScreenHeader, Segmented, Select } from '../components/ui';
import type { SquareType } from '../game/types';
import { centerIndex, standardLayout, SQUARE_INFO } from '../game/board/layouts';
import { downloadFile, listBoards, readFileText, saveBoards, validateBoardJSON, type SavedBoard } from '../storage/storage';
import { Icon } from '../components/Icon';
import { presetConfig } from '../game/config';

type Tool = SquareType | 'erase';
type Sym = 'none' | 'lr' | 'tb' | 'four';

export function BoardEditor() {
  const go = useGame((s) => s.go);
  const setSetupMode = useGame((s) => s.setSetupMode);
  const [size, setSize] = useState(15);
  const [squares, setSquares] = useState<SquareType[]>(() => standardLayout(15));
  const [center, setCenter] = useState<SquareType>('DW');
  const [tool, setTool] = useState<Tool>('DW');
  const [sym, setSym] = useState<Sym>('four');
  const [past, setPast] = useState<SquareType[][]>([]);
  const [future, setFuture] = useState<SquareType[][]>([]);
  const [name, setName] = useState('My First Board');
  const [boards, setBoards] = useState<SavedBoard[]>(() => listBoards());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [del, setDel] = useState<SavedBoard | null>(null);
  const painting = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const c = centerIndex(size);

  useEffect(() => {
    const up = () => (painting.current = false);
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);

  const commit = (next: SquareType[]) => {
    setPast([...past.slice(-60), squares]);
    setFuture([]);
    setSquares(next);
  };

  const mirrors = (i: number): number[] => {
    const r = Math.floor(i / size);
    const col = i % size;
    const m = (rr: number, cc: number) => rr * size + cc;
    const out = new Set([i]);
    if (sym === 'lr' || sym === 'four') out.add(m(r, size - 1 - col));
    if (sym === 'tb' || sym === 'four') out.add(m(size - 1 - r, col));
    if (sym === 'four') {
      out.add(m(size - 1 - r, size - 1 - col));
      out.add(m(col, r));
      out.add(m(size - 1 - col, r));
      out.add(m(col, size - 1 - r));
      out.add(m(size - 1 - col, size - 1 - r));
    }
    return [...out];
  };

  const paint = (i: number, base: SquareType[]) => {
    if (i === c) return base;
    const t: SquareType = tool === 'erase' ? 'N' : tool;
    const next = [...base];
    for (const j of mirrors(i)) if (j !== c) next[j] = t;
    return next;
  };

  const changeSize = (n: number) => {
    setSize(n);
    commitFresh(standardLayout(n));
  };
  const commitFresh = (l: SquareType[]) => {
    setPast([...past.slice(-60), squares]);
    setFuture([]);
    setSquares(l);
  };

  const randomBoard = () => {
    const h = (size - 1) / 2;
    const next: SquareType[] = new Array(size * size).fill('N');
    const weights: [SquareType, number][] = [['TW', 0.03], ['DW', 0.06], ['TL', 0.05], ['DL', 0.1]];
    for (let r = 0; r <= h; r++)
      for (let col = r; col <= h; col++) {
        let t: SquareType = 'N';
        let x = Math.random();
        for (const [k, w] of weights) {
          if (x < w) { t = k; break; }
          x -= w;
        }
        for (const [a, b] of [[r, col], [col, r]])
          for (const [rr, cc] of [[a, b], [size - 1 - a, b], [a, size - 1 - b], [size - 1 - a, size - 1 - b]]) next[rr * size + cc] = t;
      }
    next[0] = next[size - 1] = next[(size - 1) * size] = next[size * size - 1] = 'TW';
    commitFresh(next);
  };

  const save = () => {
    const id = currentId ?? 'b' + Date.now().toString(36);
    const b: SavedBoard = { id, name: name.trim() || 'My Board', size, squares: withCenter(), center, updatedAt: Date.now() };
    const all = [b, ...boards.filter((x) => x.id !== id)];
    saveBoards(all);
    setBoards(all);
    setCurrentId(id);
    setMsg('Board saved.');
    return id;
  };
  const withCenter = () => {
    const s = [...squares];
    s[c] = center;
    return s;
  };
  const load = (b: SavedBoard) => {
    setSize(b.size);
    setSquares(b.squares);
    setCenter(b.center);
    setName(b.name);
    setCurrentId(b.id);
    setPast([]);
    setFuture([]);
    setMsg(`Opened "${b.name}".`);
  };

  const counts = squares.reduce<Record<string, number>>((a, t, i) => (i === c ? a : ((a[t] = (a[t] || 0) + 1), a)), {});

  return (
    <div className="page editor">
      <ScreenHeader title="Board Editor" onBack={() => go('menu')}>
        <Button
          small
          kind="primary"
          icon="play"
          onClick={() => {
            const id = save();
            const cfg = { ...presetConfig('classic'), boardSize: size, maxWordLength: Math.min(size, 15), bonusStyle: 'custom' as const, customLayout: withCenter(), customLayoutName: id, centerBonus: center };
            useGame.setState({ lastSetup: { config: cfg, players: [{ name: 'You', color: '#b8432f', icon: 'star', kind: 'human' }, { name: 'Sunny', color: '#2f6db5', icon: 'sun', kind: 'computer', difficulty: 'normal', personality: 'cheerful' }], mode: 'computer', first: 'random' } });
            setSetupMode('computer');
            go('setup');
          }}
        >
          Play on This Board
        </Button>
      </ScreenHeader>
      <div className="editor-layout">
        <div className="editor-tools card-section">
          <Segmented label="Board Size" value={size} options={[9, 11, 13, 15, 17, 19].map((n) => ({ value: n, label: String(n) }))} onChange={changeSize} />
          <div className="field">
            <span className="field-label">Tool</span>
            <div className="tool-grid" role="radiogroup" aria-label="Tool">
              {(['N', 'DL', 'TL', 'DW', 'TW', 'erase'] as Tool[]).map((t) => (
                <button key={t} role="radio" aria-checked={tool === t} className={`tool ${tool === t ? 'on' : ''}`} onClick={() => setTool(t)}>
                  <span className={`sq sq-${t === 'erase' ? 'N' : t} tool-sq`}>{t === 'erase' ? <Icon name="close" size={14} /> : t === 'N' ? '' : t}</span>
                  <small>{t === 'erase' ? 'Eraser' : t === 'N' ? 'Normal Square' : SQUARE_INFO[t].name}</small>
                </button>
              ))}
            </div>
          </div>
          <Segmented
            label="Symmetry"
            value={sym}
            options={[
              { value: 'none', label: 'No Symmetry' },
              { value: 'lr', label: 'Left and Right' },
              { value: 'tb', label: 'Top and Bottom' },
              { value: 'four', label: 'Four Sides' },
            ]}
            onChange={setSym}
          />
          <Select
            label="Center Star Bonus"
            value={center}
            options={(['DW', 'TW', 'DL', 'TL', 'N'] as SquareType[]).map((t) => ({ value: t, label: t === 'N' ? 'No bonus' : SQUARE_INFO[t].name }))}
            onChange={setCenter}
          />
          <div className="row-actions wrap">
            <Button small icon="undo" disabled={!past.length} onClick={() => { setFuture([squares, ...future]); setSquares(past[past.length - 1]); setPast(past.slice(0, -1)); }}>
              Undo
            </Button>
            <Button small icon="redo" disabled={!future.length} onClick={() => { setPast([...past, squares]); setSquares(future[0]); setFuture(future.slice(1)); }}>
              Redo
            </Button>
            <Button small onClick={() => commitFresh(new Array(size * size).fill('N'))}>Clear Board</Button>
            <Button small onClick={() => commitFresh(standardLayout(size))}>Reset Board</Button>
            <Button small icon="shuffle" onClick={randomBoard}>Random Board</Button>
          </div>
          <p className="small muted">
            TW {counts.TW ?? 0} · DW {counts.DW ?? 0} · TL {counts.TL ?? 0} · DL {counts.DL ?? 0}
          </p>
        </div>
        <div className="editor-board">
          <div className="board-frame" style={{ ['--n' as string]: size }}>
            <div className="board editing" role="grid" aria-label="Board editor">
              {squares.map((t0, i) => {
                const t = i === c ? center : t0;
                return (
                  <div
                    key={i}
                    className={`sq sq-${t} ${i === c ? 'sq-center' : ''}`}
                    role="gridcell"
                    aria-label={`Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}, ${i === c ? 'Star' : SQUARE_INFO[t].name}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      painting.current = true;
                      commit(paint(i, squares));
                    }}
                    onPointerEnter={() => {
                      if (painting.current) setSquares((s) => paint(i, s));
                    }}
                  >
                    {i === c ? <span className="sq-star"><Icon name="star" size={16} /></span> : t !== 'N' && <span className="sq-abbr">{t}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="editor-saves card-section">
          <label className="field">
            <span className="field-label">Board Name</span>
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row-actions wrap">
            <Button small kind="primary" icon="save" onClick={save}>
              Save Board
            </Button>
            <Button small onClick={() => { setCurrentId(null); setName('New Board'); setMsg('Save to make a new board.'); }}>
              Save as New
            </Button>
            <Button small icon="download" onClick={() => downloadFile(`${name || 'board'}.json`, JSON.stringify({ name, size, squares: withCenter(), center }, null, 1))}>
              Export JSON
            </Button>
            <Button small icon="upload" onClick={() => fileRef.current?.click()}>
              Import JSON
            </Button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept=".json,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const r = validateBoardJSON(JSON.parse(await readFileText(f)));
                  if (typeof r === 'string') return setMsg(r);
                  const all = [r, ...boards];
                  saveBoards(all);
                  setBoards(all);
                  load(r);
                } catch {
                  setMsg('We could not open this board file.');
                }
              }}
            />
          </div>
          {msg && <p className="msg msg-info">{msg}</p>}
          <h3 className="sub">My Boards</h3>
          {!boards.length && <p className="muted small">No saved boards yet.</p>}
          <ul className="board-list">
            {boards.map((b) => (
              <li key={b.id} className={b.id === currentId ? 'on' : ''}>
                <button className="link" onClick={() => load(b)}>
                  {b.name} <small>({b.size}×{b.size})</small>
                </button>
                <button className="icon-btn" aria-label={`Delete ${b.name}`} onClick={() => setDel(b)}>
                  <Icon name="trash" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {del && (
        <Modal title="Delete this board?" onClose={() => setDel(null)}>
          <p>"{del.name}" will be deleted. You cannot undo this.</p>
          <div className="modal-actions">
            <Button kind="ghost" onClick={() => setDel(null)}>Cancel</Button>
            <Button
              kind="danger"
              onClick={() => {
                const all = boards.filter((x) => x.id !== del.id);
                saveBoards(all);
                setBoards(all);
                if (currentId === del.id) setCurrentId(null);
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
