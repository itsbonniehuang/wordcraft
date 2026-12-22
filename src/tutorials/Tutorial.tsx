// Interactive tutorial: real board, real letters, real word checks.
import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { Board } from '../components/Board';
import { Rack, DragGhost } from '../components/Rack';
import { Button, Modal } from '../components/ui';
import { TileView } from '../components/Tile';
import { analyzePlacement, scoreMove } from '../game/rules/validate';
import { presetConfig } from '../game/config';
import { makeChecker } from '../dictionary/dictionary';
import { getDictionary } from '../dictionary/service';
import type { BoardTile, Placement, SquareType, Tile } from '../game/types';
import { LETTERS } from '../game/types';
import { play } from '../audio/audio';

const N = 9;
const P: Record<string, number> = presetConfig('classic').letterPoints;
const at = (r: number, c: number) => r * N + c;

function layout(): SquareType[] {
  const l: SquareType[] = new Array(N * N).fill('N');
  l[at(4, 4)] = 'DW';
  l[at(5, 6)] = 'DL';
  l[at(6, 6)] = 'DW';
  for (const [r, c] of [[0, 0], [0, 8], [8, 0], [8, 8]]) l[at(r, c)] = 'TW';
  for (const [r, c] of [[2, 2], [2, 6], [6, 2]]) l[at(r, c)] = 'TL';
  return l;
}

let tid = 1;
const mkTile = (l: string): Tile => ({ id: tid++, letter: l, points: l === '?' ? 0 : P[l], blank: l === '?' });

function boardWith(words: [string, number, number, 'H' | 'V'][]): (BoardTile | null)[] {
  const b: (BoardTile | null)[] = new Array(N * N).fill(null);
  for (const [w, r, c, d] of words)
    for (let i = 0; i < w.length; i++) {
      const idx = d === 'H' ? at(r, c + i) : at(r + i, c);
      if (!b[idx]) b[idx] = { tile: mkTile(w[i]), letter: w[i], player: 0, seq: 0 };
    }
  return b;
}

interface Step {
  title: string;
  text: string[];
  board: [string, number, number, 'H' | 'V'][];
  rack: string;
  target?: string; // word the player must make
  cells?: number[]; // highlight
  exchange?: boolean;
}

const STEPS: Step[] = [
  {
    title: 'Step 1 — Your Letters',
    text: ['These are your letters.', 'Each letter has points. Look at the small number in the corner.', 'Easy letters like A and E have 1 point. Hard letters like Q and Z have 10 points.'],
    board: [],
    rack: 'CATSMPE',
  },
  {
    title: 'Step 2 — Make a Word',
    text: ['Make the word CAT on the star.', 'Drag C, A and T to the light squares. Or click a letter, then click a square.', 'Then press Play Word.'],
    board: [],
    rack: 'CATSMPE',
    target: 'CAT',
    cells: [at(4, 3), at(4, 4), at(4, 5)],
  },
  {
    title: 'Step 3 — Get Points',
    text: ['Great word! Here are your points:', 'C = 3, A = 1, T = 1. That is 5 points.', 'The star is a Double Word square, so 5 × 2 = 10 points.'],
    board: [['CAT', 4, 3, 'H']],
    rack: 'SMPEUNO',
  },
  {
    title: 'Step 4 — Add More Letters',
    text: ['You can make a word longer.', 'Put S at the end of CAT to make CATS.', 'You get points for the whole word CATS.'],
    board: [['CAT', 4, 3, 'H']],
    rack: 'SMPEUNO',
    target: 'CATS',
    cells: [at(4, 6)],
  },
  {
    title: 'Step 5 — Cross Words',
    text: ['Use a letter on the board to make a new word.', 'Put M above the A and P below the A. Now you have MAP, going down.'],
    board: [['CATS', 4, 3, 'H']],
    rack: 'MPEUNOR',
    target: 'MAP',
    cells: [at(3, 4), at(5, 4)],
  },
  {
    title: 'Step 6 — Special Squares',
    text: ['Blue DL = Double Letter: the letter gets two times its points.', 'Red DW = Double Word: the whole word gets two times the points.', 'Make SUN going down from the S. U goes on DL and N goes on DW.'],
    board: [['CATS', 4, 3, 'H'], ['MAP', 3, 4, 'V']],
    rack: 'UNEORDI',
    target: 'SUN',
    cells: [at(5, 6), at(6, 6)],
  },
  {
    title: 'Step 7 — Change Letters',
    text: ['Bad letters? You can change them.', 'Click the letters you want to change. Then press Change Letters.', 'Changing letters ends your turn and gives no points.'],
    board: [['CATS', 4, 3, 'H'], ['MAP', 3, 4, 'V'], ['SUN', 4, 6, 'V']],
    rack: 'QVVXKJZ',
    exchange: true,
  },
  {
    title: 'Step 8 — Blank Letters',
    text: ['The blank tile can be any letter. It is always 0 points.', 'Put the blank under MAP. Choose the letter S to make MAPS.'],
    board: [['CATS', 4, 3, 'H'], ['MAP', 3, 4, 'V'], ['SUN', 4, 6, 'V']],
    rack: '?EAROIT',
    target: 'MAPS',
    cells: [at(6, 4)],
  },
  {
    title: "Step 9 — You're ready!",
    text: ["You're ready!", "Let's make some words."],
    board: [['CATS', 4, 3, 'H'], ['MAP', 3, 4, 'V'], ['SUN', 4, 6, 'V']],
    rack: '',
  },
];

export function Tutorial() {
  const go = useGame((s) => s.go);
  const setSetupMode = useGame((s) => s.setSetupMode);
  const [step, setStep] = useState(0);
  const [nonce, setNonce] = useState(0);
  const s = STEPS[step];
  const layoutArr = useMemo(() => layout(), []);
  const initial = useMemo(() => ({ board: boardWith(s.board), rack: s.rack.split('').filter(Boolean).map(mkTile) }), [step, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rack, setRack] = useState<Tile[]>(initial.rack);
  const [board, setBoard] = useState(initial.board);
  const [pending, setPending] = useState<Placement[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [done, setDone] = useState(!s.target && !s.exchange);
  const [msg, setMsg] = useState('');
  const [blankAsk, setBlankAsk] = useState<{ tileId: number; index: number } | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [lastScore, setLastScore] = useState<string>('');
  const [key, setKey] = useState(`${step}:${nonce}`);
  if (key !== `${step}:${nonce}`) {
    setKey(`${step}:${nonce}`);
    setRack(initial.rack);
    setBoard(initial.board);
    setPending([]);
    setSelected(null);
    setDone(!s.target && !s.exchange);
    setMsg('');
    setChosen(new Set());
    setLastScore('');
  }
  const tilesById = new Map(rack.map((t) => [t.id, t]));
  const pendingIds = new Set(pending.map((p) => p.tileId));
  const cfg = presetConfig('classic');

  const place = (tileId: number, index: number, letter?: string) => {
    if (done || board[index]) return;
    const t = tilesById.get(tileId);
    if (!t) return;
    if (t.blank && !letter) {
      setBlankAsk({ tileId, index });
      return;
    }
    setPending([...pending.filter((p) => p.tileId !== tileId && p.index !== index), { tileId, index, letter: t.blank ? letter! : t.letter }]);
    setSelected(null);
    setMsg('');
    play('place');
  };

  const submit = () => {
    const a = analyzePlacement({ size: N, board, layout: layoutArr }, pending, tilesById);
    if (!a.ok) {
      setMsg(a.error === 'empty' ? 'Put some letters on the board first.' : a.error === 'star' ? 'Your first word must touch the star.' : a.error === 'line' ? 'Put your letters in one line.' : a.error === 'gap' ? "Don't leave spaces in your word." : 'Connect your word to another word.');
      play('error');
      return;
    }
    const dict = getDictionary();
    const checker = dict ? makeChecker(dict, cfg, null) : null;
    const bad = a.words.filter((w) => checker && !checker.check(w.word).ok);
    if (bad.length) {
      setMsg(`${bad[0].word} is not in our word list.`);
      play('error');
      return;
    }
    if (s.target && !a.words.some((w) => w.word === s.target)) {
      setMsg(`Good try! For this step, please make ${s.target}.`);
      play('error');
      return;
    }
    const d = scoreMove(a.words, pending.length, cfg);
    const b = [...board];
    for (const p of pending) b[p.index] = { tile: tilesById.get(p.tileId)!, letter: p.letter, player: 0, seq: 1 };
    setBoard(b);
    setRack(rack.filter((t) => !pendingIds.has(t.id)));
    setPending([]);
    setDone(true);
    setLastScore(d.words.map((w) => `${w.word} — ${w.score} points`).join(' · '));
    play('success');
  };

  return (
    <div className="page tutorial">
      <header className="screen-head">
        <Button kind="ghost" icon="back" onClick={() => go('menu')}>
          Skip
        </Button>
        <h1>Tutorial</h1>
        <div className="steps-dots" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((_, i) => (
            <button key={i} className={i === step ? 'on' : i < step ? 'done' : ''} aria-label={`Go to step ${i + 1}`} onClick={() => { setStep(i); setNonce(nonce + 1); }} />
          ))}
        </div>
      </header>
      <div className="tutorial-layout">
        <section className="tutorial-text card-section" aria-live="polite">
          <h2>{s.title}</h2>
          {s.text.map((t) => (
            <p key={t}>{t}</p>
          ))}
          {step === 2 && (
            <div className="demo-row">
              <TileView letter="C" points={3} />
              <span className="demo-eq">+</span>
              <TileView letter="A" points={1} />
              <span className="demo-eq">+</span>
              <TileView letter="T" points={1} />
              <span className="demo-eq">= 5 × 2 = 10</span>
            </div>
          )}
          {msg && <p className="msg msg-error">{msg}</p>}
          {done && (s.target || s.exchange) && <p className="msg msg-good">{s.exchange ? 'Nice! You have new letters.' : `Great word! ${lastScore}`}</p>}
          <div className="row-actions wrap">
            <Button kind="ghost" icon="back" disabled={step === 0} onClick={() => setStep(step - 1)}>
              Back
            </Button>
            <Button icon="undo" onClick={() => setNonce(nonce + 1)}>
              Replay Step
            </Button>
            {step < STEPS.length - 1 ? (
              <Button kind="primary" disabled={!done} onClick={() => setStep(step + 1)}>
                Next
              </Button>
            ) : (
              <>
                <Button
                  kind="primary"
                  icon="play"
                  onClick={() => {
                    setSetupMode('computer');
                    go('setup');
                  }}
                >
                  Play Now
                </Button>
                <Button onClick={() => go('menu')}>Main Menu</Button>
              </>
            )}
          </div>
        </section>
        <section className="tutorial-board">
          <Board
            size={N}
            layout={layoutArr}
            board={board}
            multipliers={cfg.multipliers}
            pending={pending}
            tilesById={tilesById}
            hintCells={done ? [] : s.cells}
            showNames
            canDrop={!done && !!s.target}
            selected={selected}
            onCellClick={(i) => selected != null && place(selected, i)}
            onPendingClick={(id) => setPending(pending.filter((p) => p.tileId !== id))}
            onPendingDrop={(id, t) => {
              if (t.cell != null) place(id, t.cell, pending.find((p) => p.tileId === id)?.letter);
              else setPending(pending.filter((p) => p.tileId !== id));
            }}
          />
          {rack.length > 0 && (
            <div className="rack-row">
              <Rack
                tiles={rack.filter((t) => !pendingIds.has(t.id))}
                selected={selected}
                chosen={chosen}
                disabled={done && !!s.target}
                slots={rack.length - pending.length}
                onTileClick={(id) => {
                  if (s.exchange && !done) {
                    const n = new Set(chosen);
                    if (n.has(id)) n.delete(id);
                    else n.add(id);
                    setChosen(n);
                    play('click');
                  } else if (s.target) setSelected(selected === id ? null : id);
                }}
                onDrop={(id, t) => t.cell != null && s.target && place(id, t.cell)}
              />
            </div>
          )}
          <div className="actions">
            {s.target && (
              <>
                <Button kind="primary" icon="check" disabled={done || !pending.length} onClick={submit}>
                  Play Word
                </Button>
                <Button icon="recall" disabled={done || !pending.length} onClick={() => setPending([])}>
                  Recall
                </Button>
              </>
            )}
            {s.exchange && (
              <Button
                kind="primary"
                icon="swap"
                disabled={done || !chosen.size}
                onClick={() => {
                  const fresh = 'EARIONT'.split('');
                  setRack(rack.map((t) => (chosen.has(t.id) ? mkTile(fresh.shift() ?? 'E') : t)));
                  setChosen(new Set());
                  setDone(true);
                  play('shuffle');
                }}
              >
                Change Letters {chosen.size ? `(${chosen.size})` : ''}
              </Button>
            )}
          </div>
        </section>
      </div>
      <DragGhost />
      {blankAsk && (
        <Modal title="Choose a letter" onClose={() => setBlankAsk(null)}>
          <div className="letter-grid">
            {LETTERS.map((l) => (
              <button
                key={l}
                className="letter-btn"
                onClick={() => {
                  const b = blankAsk;
                  setBlankAsk(null);
                  place(b.tileId, b.index, l);
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
