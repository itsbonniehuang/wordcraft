import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { Board } from '../components/Board';
import { Rack, DragGhost } from '../components/Rack';
import { Avatar, Icon } from '../components/Icon';
import { Button, Modal, formatTime } from '../components/ui';
import { TileView } from '../components/Tile';
import { WordCard } from '../components/WordCard';
import { rackOwner, showAllRacks } from '../state/visibility';
import { canExchange, hintsLeft } from '../game/engine/game';
import { effectiveCounts, rulesName } from '../game/config';
import { centerIndex } from '../game/board/layouts';
import { LETTERS, type Tile } from '../game/types';
import { SettingsPanel } from './SettingsScreen';
import { ACHIEVEMENTS } from '../storage/stats';

export function GameScreen() {
  const game = useGame((s) => s.game)!;
  const st = useGame();
  const { pending, selected, handoff, settings, reveal, flash, hint, message, invalidCells, aiThinking, aiSay, cursor } = st;
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickSettings, setQuickSettings] = useState(false);
  const [shuffleKey, setShuffleKey] = useState(0);
  const [bingo, setBingo] = useState(false);

  // one-second timer
  useEffect(() => {
    const t = window.setInterval(() => useGame.getState().tick(), 1000);
    return () => window.clearInterval(t);
  }, []);

  // bingo overlay
  useEffect(() => {
    if (flash?.bingo) {
      setBingo(true);
      const t = setTimeout(() => setBingo(false), settings.animation === 'off' ? 1500 : 2200);
      return () => clearTimeout(t);
    }
  }, [flash?.at, flash?.bingo, settings.animation]);

  const owner = rackOwner(game, handoff);
  const current = game.players[game.current];
  const isMyTurn = game.status === 'playing' && current.kind === 'human' && !handoff && !reveal && !aiThinking;
  const rack: Tile[] = owner !== null ? game.players[owner].rack : [];
  const tilesById = useMemo(() => new Map(rack.map((t) => [t.id, t])), [rack]);
  const pendingIds = new Set(pending.map((p) => p.tileId));
  const order = owner !== null ? st.rackOrder[owner] ?? rack.map((t) => t.id) : [];
  const rackTiles = order.map((id) => tilesById.get(id)).filter((t): t is Tile => !!t && !pendingIds.has(t.id));
  const evaluation = useMemo(() => st.preview(), [pending, game]); // eslint-disable-line react-hooks/exhaustive-deps

  // Possible places to put letters (learning help)
  const possible = useMemo(() => {
    if (!settings.learning.showPossiblePlaces || !isMyTurn) return [];
    const n = game.config.boardSize;
    if (game.board.every((b) => !b)) return [centerIndex(n)];
    const out: number[] = [];
    for (let i = 0; i < n * n; i++) {
      if (game.board[i]) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      if ((r > 0 && game.board[i - n]) || (r < n - 1 && game.board[i + n]) || (c > 0 && game.board[i - 1]) || (c < n - 1 && game.board[i + 1])) out.push(i);
    }
    return out;
  }, [game, settings.learning.showPossiblePlaces, isMyTurn]);

  // keyboard controls
  useEffect(() => {
    if (!settings.a11y.keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.modal || s.rulesOpen || s.handoff || s.screen !== 'game') return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const g = s.game!;
      const n = g.config.boardSize;
      const cur = s.cursor;
      const move = (dr: number, dc: number) => {
        const base = cur?.index ?? centerIndex(n);
        const r = Math.max(0, Math.min(n - 1, Math.floor(base / n) + (cur ? dr : 0)));
        const c = Math.max(0, Math.min(n - 1, (base % n) + (cur ? dc : 0)));
        s.setCursor({ index: r * n + c, dir: cur?.dir ?? 'H' });
        e.preventDefault();
      };
      if (e.key === 'ArrowUp') move(-1, 0);
      else if (e.key === 'ArrowDown') move(1, 0);
      else if (e.key === 'ArrowLeft') move(0, -1);
      else if (e.key === 'ArrowRight') move(0, 1);
      else if (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')) {
        e.preventDefault();
        s.submit();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        s.backspace();
      } else if (e.key === 'Escape') {
        if (s.cursor) s.setCursor(null);
        else s.recall();
      } else if (e.key === ' ' && cur) {
        e.preventDefault();
        s.setCursor({ ...cur, dir: cur.dir === 'H' ? 'V' : 'H' });
      } else if (/^[a-zA-Z]$/.test(e.key) && cur && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        s.typeLetter(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.a11y.keyboard]);

  const onCellClick = (i: number) => {
    if (!isMyTurn) return;
    if (selected != null) {
      st.placeTile(selected, i);
      return;
    }
    if (settings.a11y.keyboard && !game.board[i]) {
      st.setCursor(cursor?.index === i ? { index: i, dir: cursor.dir === 'H' ? 'V' : 'H' } : { index: i, dir: cursor?.dir ?? 'H' });
    }
  };

  const onRackClick = (id: number) => {
    if (!isMyTurn) return;
    if (selected != null && pendingIds.has(selected)) {
      st.returnToRack(selected, id);
      return;
    }
    st.select(selected === id ? null : id);
  };

  const flashInfo = flash && Date.now() - flash.at < 4000 ? flash : null;
  const floatAt = flashInfo
    ? { index: flashInfo.cells[flashInfo.cells.length - 1], text: `+${flashInfo.score}`, key: flashInfo.at, big: flashInfo.score >= 30 }
    : null;
  const ghost = reveal
    ? reveal.placements.slice(0, reveal.shown).map((p) => {
        const t = game.players[game.current].rack.find((x) => x.id === p.tileId);
        return { index: p.index, letter: p.letter, blank: !!t?.blank, points: t?.blank ? 0 : t?.points ?? 0 };
      })
    : [];
  const lastRec = [...game.history].reverse().find((h) => h.type === 'play');
  const left = hintsLeft(game);
  const turnName = current.kind === 'human' ? (game.mode === 'computer' ? 'Your Turn' : `${current.name}'s Turn`) : `${current.name}'s Turn`;

  return (
    <div className={`game-screen ${handoff ? 'is-handoff' : ''}`}>
      <header className="topbar">
        <div className="topbar-left">
          <span className="mini-logo">WORDCRAFT</span>
          <span className={`rules-badge ${rulesName(game.config) === 'Custom Rules' ? 'custom' : ''}`}>{rulesName(game.config)}</span>
        </div>
        <div className="topbar-mid" aria-live="polite">
          <span className={`turn-pill ${current.kind}`} style={{ borderColor: current.color }}>
            <Avatar icon={current.icon} color={current.color} size={22} /> {turnName}
          </span>
          {game.config.turnTime > 0 && current.kind === 'human' && (
            <span className={`timer ${game.turnTimeLeft <= 10 ? 'low' : ''}`} title="Time for this turn">
              <Icon name="clock" size={16} /> {formatTime(game.turnTimeLeft)}
            </span>
          )}
          {game.config.gameTime > 0 && (
            <span className="timer game" title="Game time left">
              Game {formatTime(game.gameTimeLeft)}
            </span>
          )}
          {game.config.goalTurns > 0 && <span className="timer">Turn {Math.min(game.config.goalTurns, current.turnsTaken + 1)}/{game.config.goalTurns}</span>}
        </div>
        <div className="topbar-right">
          <Button kind="ghost" icon="help" onClick={() => st.openRules()} className="howto-btn">
            How to Play
          </Button>
          <button className="icon-btn" aria-label="Game settings" title="Game settings" onClick={() => setQuickSettings(true)}>
            <Icon name="gear" />
          </button>
          <button className="icon-btn" aria-label="Menu" title="Menu" onClick={() => setMenuOpen(true)}>
            <Icon name="menu" />
          </button>
        </div>
      </header>

      <aside className="players-panel">
        {game.players.map((p, i) => (
          <div key={i} className={`player-card ${game.current === i && game.status === 'playing' ? 'active' : ''}`} style={{ ['--pc' as string]: p.color }}>
            <Avatar icon={p.icon} color={p.color} size={44} active={game.current === i} />
            <div className="pc-info">
              <b>{p.name}</b>
              <small>
                {p.kind === 'computer' ? 'Computer' : 'Player'} · {p.rack.length} letters
              </small>
              {game.current === i && game.status === 'playing' && <span className="pc-turn">{p.kind === 'human' && game.mode === 'computer' ? 'Your Turn' : `${p.name}'s Turn`}</span>}
            </div>
            <div className="pc-score" aria-label={`${p.name} score`}>
              {p.score}
            </div>
            {showAllRacks(game) && owner !== i && (
              <div className="pc-rack" aria-label={`${p.name}'s letters`}>
                {p.rack.map((t) => (
                  <TileView key={t.id} letter={t.letter} points={t.points} blank={t.blank} className="tiny" />
                ))}
              </div>
            )}
          </div>
        ))}
        {aiSay && game.players.some((p) => p.kind === 'computer') && (
          <div className="ai-bubble" aria-live="polite">
            <b>{game.players.find((p) => p.kind === 'computer')!.name}:</b> {aiThinking && !reveal ? <span className="dots">{aiSay}</span> : aiSay}
          </div>
        )}
        <button className="bag-box" onClick={() => st.setModal({ type: 'bag' })} aria-label="Letter bag">
          <Icon name="bag" size={26} />
          <span>
            <b>{game.bag.length}</b> letters left
          </span>
        </button>
      </aside>

      <main className="board-area" style={{ ['--zoom' as string]: settings.boardZoom }}>
        <Board
          size={game.config.boardSize}
          layout={game.layout}
          board={game.board}
          multipliers={game.config.multipliers}
          pending={owner !== null ? pending : []}
          tilesById={tilesById}
          ghost={ghost}
          flashCells={flashInfo?.cells}
          floatAt={floatAt}
          invalidCells={invalidCells}
          hintCells={hint?.cells}
          possible={possible}
          lastCells={lastRec?.placements.map((p) => p.index)}
          cursor={isMyTurn ? cursor : null}
          showNames={settings.showSquareNames}
          showCoords={settings.showCoords}
          canDrop={isMyTurn}
          selected={selected}
          onCellClick={onCellClick}
          onPendingClick={(id) => isMyTurn && st.select(selected === id ? null : id)}
          onPendingDrop={(id, t) => {
            if (t.cell != null) st.placeTile(id, t.cell, pending.find((p) => p.tileId === id && tilesById.get(id)?.blank)?.letter);
            else if (t.rackBefore !== undefined) st.returnToRack(id, t.rackBefore);
          }}
        />
        <div className="rack-row">
          {owner !== null ? (
            <Rack
              tiles={rackTiles}
              selected={selected}
              disabled={!isMyTurn}
              slots={game.config.rackSize - pending.length}
              shuffleKey={shuffleKey}
              onTileClick={onRackClick}
              onDrop={(id, t) => {
                if (t.cell != null) st.placeTile(id, t.cell);
                else if (t.rackBefore !== undefined) st.reorderRack(id, t.rackBefore);
              }}
            />
          ) : (
            <div className="rack hidden-rack">Letters are hidden.</div>
          )}
        </div>
        <div className="actions">
          <Button kind="primary" icon="check" onClick={st.submit} disabled={!isMyTurn || !pending.length} className="play-btn">
            Play Word
          </Button>
          <Button icon="shuffle" onClick={() => { st.shuffle(); setShuffleKey((k) => k + 1); }} disabled={owner === null} title="Mix your letters">
            Shuffle
          </Button>
          <Button icon="recall" onClick={st.recall} disabled={!isMyTurn || !pending.length} title="Take back your letters">
            Recall
          </Button>
          <Button icon="undo" onClick={st.undo} disabled={!isMyTurn || !st.undoStack.length} title="Undo last letter move">
            Undo
          </Button>
          <Button icon="swap" onClick={() => { st.recall(); st.setModal({ type: 'exchange' }); }} disabled={!isMyTurn} title="Change letters">
            Change
          </Button>
          <Button icon="skip" onClick={() => st.setModal({ type: 'pass' })} disabled={!isMyTurn} title="Skip your turn">
            Skip
          </Button>
          {game.config.hintMode !== 'none' && (
            <Button kind="gold" icon="bulb" onClick={st.requestHint} disabled={!isMyTurn} title="Get a hint">
              Hint{left != null ? ` (${left})` : ''}
            </Button>
          )}
        </div>
        {message && (
          <div className={`msg msg-${message.kind} msg-bar`} aria-hidden="true">
            {message.text}
          </div>
        )}
      </main>

      <aside className="info-panel">
        <section className="panel-block turn-block" aria-live="polite">
          <h3>This Turn</h3>
          {message && (
            <div className={`msg msg-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
              {message.text}
              {st.suggestions.length > 0 && (
                <div className="suggest">
                  Did you mean: {st.suggestions.map((w) => <b key={w}>{w}</b>)}?
                </div>
              )}
            </div>
          )}
          {!message && pending.length === 0 && isMyTurn && <p className="muted">Put letters on the board to make a word.</p>}
          {!isMyTurn && game.status === 'playing' && current.kind === 'computer' && <p className="muted">{aiThinking ? 'The computer is thinking...' : `${current.name}'s turn.`}</p>}
          {evaluation && pending.length > 0 && (
            <ScorePreview ev={evaluation} showScore={settings.learning.showScorePreview} check={settings.learning.checkBeforePlay} />
          )}
        </section>
        {hint && (
          <section className="panel-block hint-block">
            <h3>
              <Icon name="bulb" size={16} /> Hint {hint.level > 0 ? hint.level : ''}
            </h3>
            <p>{hint.text}</p>
            {hint.level >= 5 && hint.move && (
              <Button small kind="gold" onClick={st.useHintWord}>
                Use This Word
              </Button>
            )}
            {hint.level > 0 && hint.level < (game.config.hintAllowShowWord ? 5 : 4) && (
              <Button small kind="ghost" onClick={st.requestHint}>
                Next Clue
              </Button>
            )}
          </section>
        )}
        {lastRec && (settings.learning.showMeanings || settings.learning.showLevel) && (game.players[lastRec.player].kind === 'human' || settings.computer.showMeaning) && (
          <section className="panel-block">
            <h3>Last Word</h3>
            <WordCard word={lastRec.words[0].word} points={lastRec.words[0].score} compact onSave />
          </section>
        )}
        <section className="panel-block history-block">
          <h3>Moves</h3>
          <ol className="history" reversed>
            {[...game.history].reverse().map((h) => (
              <li key={h.seq}>
                <span className="dot" style={{ background: game.players[h.player].color }} />
                <span className="h-name">{game.players[h.player].name}</span>
                <span className="h-what">
                  {h.type === 'play'
                    ? h.words.map((w) => w.word).join(', ')
                    : h.type === 'exchange'
                      ? `Changed ${h.count} letter${h.count === 1 ? '' : 's'}`
                      : h.type === 'timeout'
                        ? "Time's up"
                        : 'Skipped'}
                </span>
                <span className="h-score">{h.type === 'play' ? `+${h.score}` : ''}</span>
              </li>
            ))}
            {game.history.length === 0 && <li className="muted">No moves yet.</li>}
          </ol>
        </section>
      </aside>

      <DragGhost />

      {handoff && game.status === 'playing' && (
        <div className="handoff" role="dialog" aria-modal="true" aria-label="Pass the device">
          <div className="handoff-card">
            <Avatar icon={current.icon} color={current.color} size={72} />
            <h2>Pass the device to {current.name}.</h2>
            {lastRec && (
              <p className="muted">
                {game.players[lastRec.player].name} played {lastRec.words[0].word} for {lastRec.score} points.
              </p>
            )}
            <div className="handoff-scores">
              {game.players.map((p, i) => (
                <span key={i}>
                  {p.name}: <b>{p.score}</b>
                </span>
              ))}
            </div>
            <Button kind="primary" className="btn-big" onClick={st.readyAfterHandoff}>
              I'm Ready
            </Button>
          </div>
        </div>
      )}

      {bingo && (
        <div className="bingo-overlay" aria-live="assertive">
          <div className="bingo-card">
            <h2>BINGO!</h2>
            <p>{flash && game.players[flash.player]?.kind === 'computer' ? `${game.players[flash.player].name} used all ${game.config.bingoLetters} letters!` : `You used all ${game.config.bingoLetters} letters!`}</p>
            <b>+{game.config.bingoPoints} points</b>
          </div>
        </div>
      )}
      {flashInfo?.target && <div className="target-toast">Target Word! You found a word from your lesson. +{game.config.targetWordBonus} points</div>}

      <GameModals />

      {menuOpen && (
        <Modal title="Menu" onClose={() => setMenuOpen(false)}>
          <div className="menu-modal">
            <Button icon="play" onClick={() => setMenuOpen(false)}>
              Keep Playing
            </Button>
            <Button icon="save" onClick={() => st.go('menu')}>
              Save and Go to Main Menu
            </Button>
            <Button
              kind="danger"
              icon="close"
              onClick={() => {
                setMenuOpen(false);
                st.setModal({ type: 'endGame' });
              }}
            >
              End game
            </Button>
          </div>
        </Modal>
      )}
      {quickSettings && (
        <Modal title="Game settings" onClose={() => setQuickSettings(false)} wide>
          <p className="note">You can change the look, sound and help here. Game rules can't change during a game.</p>
          <SettingsPanel inGame />
        </Modal>
      )}
      <AchievementToast />
    </div>
  );
}

function ScorePreview({ ev, showScore, check }: { ev: NonNullable<ReturnType<ReturnType<typeof useGame.getState>['preview']>>; showScore: boolean; check: boolean }) {
  if (!ev.detail) return <p className="msg msg-info">{ev.message}</p>;
  const d = ev.detail;
  const bad = new Set(ev.invalid.map((i) => i.word));
  return (
    <div className="preview">
      <ul className="preview-words">
        {d.words.map((w, i) => (
          <li key={i} className={check && bad.has(w.word) ? 'bad' : check ? 'good' : ''}>
            <b>{w.word}</b>
            {check && bad.has(w.word) && <small>not OK</small>}
            {showScore && (
              <span>
                {w.wordMultiplier > 1 && <em className="mult">×{w.wordMultiplier}</em>}
                {w.score} points
              </span>
            )}
          </li>
        ))}
      </ul>
      {showScore && (
        <>
          {d.bingo && <div className="preview-bonus">Bingo +{d.bingoPoints}</div>}
          {d.longWordPoints > 0 && <div className="preview-bonus">Long word +{d.longWordPoints}</div>}
          {d.targetPoints > 0 && <div className="preview-bonus">Target word +{d.targetPoints}</div>}
          <div className="preview-total">
            Total <b>{d.total}</b> points
          </div>
        </>
      )}
      {check && ev.message && !ev.ok && <p className="msg msg-error small">{ev.message}</p>}
    </div>
  );
}

function GameModals() {
  const st = useGame();
  const game = st.game!;
  const m = st.modal;
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  useEffect(() => setChosen(new Set()), [m?.type]);
  if (!m) return null;
  if (m.type === 'blank')
    return (
      <Modal title="Choose a letter" onClose={() => st.setModal(null)}>
        <p className="note">A blank can be any letter. It is always 0 points.</p>
        <div className="letter-grid">
          {LETTERS.map((l) => (
            <button key={l} className={`letter-btn ${m.current === l ? 'on' : ''}`} onClick={() => st.chooseBlank(l)}>
              {l}
            </button>
          ))}
        </div>
      </Modal>
    );
  if (m.type === 'exchange') {
    const rack = game.players[game.current].rack;
    const ok = canExchange(game, Math.max(1, chosen.size));
    return (
      <Modal title="Change letters" onClose={() => st.setModal(null)}>
        <p>Choose the letters you want to change.</p>
        <p className="note">Changing letters ends your turn.</p>
        <div className="rack exchange-rack">
          {rack.map((t) => (
            <button
              key={t.id}
              className="rack-slot"
              aria-pressed={chosen.has(t.id)}
              onClick={() => {
                const n = new Set(chosen);
                if (n.has(t.id)) n.delete(t.id);
                else n.add(t.id);
                setChosen(n);
              }}
            >
              <TileView letter={t.letter} points={t.points} blank={t.blank} selected={chosen.has(t.id)} />
            </button>
          ))}
        </div>
        {!ok && <p className="msg msg-error">There are not enough letters to change.</p>}
        <div className="modal-actions">
          <Button kind="ghost" onClick={() => setChosen(new Set(rack.map((t) => t.id)))}>
            Choose All
          </Button>
          <Button kind="ghost" onClick={() => st.setModal(null)}>
            Keep Playing
          </Button>
          <Button kind="primary" icon="swap" disabled={!chosen.size || !ok} onClick={() => st.doExchange([...chosen])}>
            Change {chosen.size || ''} Letter{chosen.size === 1 ? '' : 's'}
          </Button>
        </div>
      </Modal>
    );
  }
  if (m.type === 'pass')
    return (
      <Modal title="Skip your turn?" onClose={() => st.setModal(null)}>
        <p>You will get no points this turn.</p>
        <div className="modal-actions">
          <Button kind="ghost" onClick={() => st.setModal(null)}>
            Keep Playing
          </Button>
          <Button
            kind="primary"
            onClick={() => {
              st.setModal(null);
              st.recall();
              st.doPass();
            }}
          >
            Skip Turn
          </Button>
        </div>
      </Modal>
    );
  if (m.type === 'endGame')
    return (
      <Modal title="End this game?" onClose={() => st.setModal(null)}>
        <p>The game will stop now and show the results. You can't continue it later.</p>
        <div className="modal-actions">
          <Button kind="ghost" onClick={() => st.setModal(null)}>
            Keep Playing
          </Button>
          <Button kind="danger" onClick={st.endGameNow}>
            End game
          </Button>
        </div>
      </Modal>
    );
  if (m.type === 'bag') {
    const counts = effectiveCounts(game.config);
    return (
      <Modal title={`${game.bag.length} letters left`} onClose={() => st.setModal(null)} wide>
        <p className="note">
          This game started with {game.totalTiles} letters. Here are all of them with their points. You can't see which letters are still in the bag.
        </p>
        <div className="bag-grid">
          {[...LETTERS, '?'].map((l) =>
            counts[l] ? (
              <div key={l} className="bag-cell">
                <TileView letter={l} points={l === '?' ? 0 : game.config.letterPoints[l]} blank={l === '?'} className="tiny" />
                <span>× {counts[l]}</span>
              </div>
            ) : null,
          )}
        </div>
      </Modal>
    );
  }
  return null;
}

export function AchievementToast() {
  const list = useGame((s) => s.newAchievements);
  const dismiss = useGame((s) => s.dismissAchievement);
  useEffect(() => {
    if (!list.length) return;
    const t = setTimeout(dismiss, 4000);
    return () => clearTimeout(t);
  }, [list, dismiss]);
  if (!list.length) return null;
  const a = ACHIEVEMENTS.find((x) => x.id === list[0]);
  if (!a) return null;
  return (
    <div className="achievement-toast" role="status" onClick={dismiss}>
      <Icon name="trophy" size={28} />
      <div>
        <small>New award!</small>
        <b>{a.name}</b>
        <span>{a.text}</span>
      </div>
    </div>
  );
}
