import { create } from 'zustand';
import type { GameConfig, GameState, Placement, PlayerSetup, Tile } from '../game/types';
import {
  createGame,
  endByTime,
  evaluateMove,
  exchange as engineExchange,
  finish,
  pass as enginePass,
  playWord,
  timeout as engineTimeout,
  useHint as engineUseHint,
  tileCount,
  type FirstPlayer,
  type Evaluation,
  type PlayResult,
} from '../game/engine/game';
import { clone, rulesName } from '../game/config';
import { checkerFor, getDictionary, loadDictionary } from '../dictionary/service';
import { computerMove, findHintMoves, type HintMove } from '../game/ai/client';
import { deleteGame, loadGame, saveGame } from '../storage/storage';
import { loadSettings, saveSettings, type AppSettings } from '../settings/settings';
import { play, setSoundSettings, speak } from '../audio/audio';
import { loadWordInfo, clueFor, wordInfo } from '../learning/wordInfo';
import { recordPlayedWords, getBook, setSaved } from '../learning/wordbook';
import { recordGame, checkCollector } from '../storage/stats';
import { needsHandoff, rackOwner } from './visibility';
import { LETTERS } from '../game/types';
import { personalityLine } from '../game/ai/personality';
import { WORD_LEVEL_INFO } from '../dictionary/dictionary';

export type Screen = 'loading' | 'menu' | 'setup' | 'game' | 'over' | 'wordbook' | 'lists' | 'stats' | 'settings' | 'editor' | 'tutorial' | 'saves';

export type Modal =
  | { type: 'blank'; tileId: number; index: number; current?: string }
  | { type: 'exchange' }
  | { type: 'pass' }
  | { type: 'endGame' }
  | { type: 'word'; word: string }
  | { type: 'bag' }
  | { type: 'tutorialAsk' };

export interface SetupData {
  config: GameConfig;
  players: PlayerSetup[];
  mode: 'friend' | 'computer';
  first: FirstPlayer;
}

export interface Flash {
  cells: number[];
  score: number;
  player: number;
  bingo: boolean;
  words: string[];
  at: number;
  target: boolean;
}

export interface HintView {
  level: number;
  text: string;
  cells: number[];
  move: HintMove | null;
}

interface Reveal {
  placements: Placement[];
  shown: number;
  seq: number;
}

interface State {
  screen: Screen;
  settings: AppSettings;
  dictReady: boolean;
  dictError: string | null;
  lastSetup: SetupData | null;
  setupMode: 'friend' | 'computer';
  game: GameState | null;
  pending: Placement[];
  undoStack: Placement[][];
  rackOrder: Record<number, number[]>;
  selected: number | null; // tile id
  handoff: boolean;
  rulesOpen: boolean;
  rulesTab: string;
  modal: Modal | null;
  message: { text: string; kind: 'error' | 'info' | 'good' } | null;
  invalidCells: number[];
  suggestions: string[];
  aiThinking: boolean;
  aiSay: string;
  reveal: Reveal | null;
  queuedAi: (() => void) | null;
  flash: Flash | null;
  hint: HintView | null;
  hintMoves: { seq: number; moves: HintMove[] } | null;
  lastWords: string[];
  newAchievements: string[];
  overInfo: { newWords: string[]; achievements: string[] } | null;
  busy: boolean;
  cursor: { index: number; dir: 'H' | 'V' } | null;
  possible: number[];

  init(): Promise<void>;
  go(screen: Screen): void;
  updateSettings(fn: (s: AppSettings) => AppSettings): void;
  setSetupMode(m: 'friend' | 'computer'): void;
  startGame(setup: SetupData): void;
  continueGame(id: string): boolean;
  loadImported(state: GameState): boolean;
  readyAfterHandoff(): void;
  select(tileId: number | null): void;
  placeTile(tileId: number, index: number, letter?: string): void;
  chooseBlank(letter: string): void;
  returnToRack(tileId: number, beforeId?: number | null): void;
  reorderRack(tileId: number, beforeId: number | null): void;
  recall(): void;
  undo(): void;
  shuffle(): void;
  submit(): void;
  doExchange(tileIds: number[]): void;
  doPass(): void;
  requestHint(): Promise<void>;
  useHintWord(): void;
  openRules(tab?: string): void;
  closeRules(): void;
  setModal(m: Modal | null): void;
  endGameNow(): void;
  tick(): void;
  clearMessage(): void;
  preview(): Evaluation | null;
  saveWordsToBook(words: string[]): void;
  setCursor(c: { index: number; dir: 'H' | 'V' } | null): void;
  typeLetter(letter: string): void;
  backspace(): void;
  dismissAchievement(): void;
}

function persist(game: GameState | null) {
  if (game) saveGame(game, rulesName(game.config));
}

function orderFor(rack: Tile[], old: number[] | undefined): number[] {
  const ids = rack.map((t) => t.id);
  const kept = (old ?? []).filter((id) => ids.includes(id));
  return [...kept, ...ids.filter((id) => !kept.includes(id))];
}

function speedMs(s: AppSettings) {
  return s.computer.speed === 'fast' ? 350 : s.computer.speed === 'slow' ? 2200 : 1000;
}
function revealMs(s: AppSettings) {
  if (s.animation === 'off' || s.a11y.reduceMotion) return 0;
  return s.animation === 'fast' ? 140 : 380;
}

let aiToken = 0;
let revealTimer: number | null = null;

export const useGame = create<State>((set, get) => {
  /** Applies a finished move (play / exchange / pass) from anyone. */
  const afterMove = (res: PlayResult, opts: { human: boolean }) => {
    const prev = get().game!;
    const g = res.state!;
    const rec = res.record!;
    const rackOrder = { ...get().rackOrder };
    g.players.forEach((p, i) => (rackOrder[i] = orderFor(p.rack, rackOrder[i])));
    const s = get().settings;
    let flash: Flash | null = null;
    if (rec.type === 'play') {
      flash = {
        cells: rec.placements.map((p) => p.index),
        score: rec.score,
        player: rec.player,
        bingo: rec.bingo,
        words: rec.words.map((w) => w.word),
        at: Date.now(),
        target: (res.detail?.targetPoints ?? 0) > 0,
      };
      play(rec.bingo ? 'bingo' : 'success');
      setTimeout(() => play('score'), 250);
      if (opts.human) recordPlayedWords(rec.words, s.learning.autoSaveNewWords);
      const main = rec.words[0]?.word;
      if (main && s.learning.readAloud) speak(main, s.accent);
    } else play('turn');
    const handoff = g.status === 'playing' && needsHandoff(g) && g.players[g.current].kind === 'human' && g.current !== prev.current;
    set({
      game: g,
      pending: [],
      undoStack: [],
      selected: null,
      rackOrder,
      flash,
      hint: null,
      message: null,
      invalidCells: [],
      suggestions: [],
      lastWords: rec.type === 'play' ? rec.words.map((w) => w.word) : get().lastWords,
      handoff,
      modal: null,
      cursor: null,
      possible: [],
    });
    persist(g);
    if (g.status === 'over') {
      setTimeout(() => finishUp(), rec.type === 'play' ? 1600 : 300);
      return;
    }
    setTimeout(() => get().game?.id === g.id && runComputer(), rec.type === 'play' ? 900 : 300);
  };

  const finishUp = () => {
    const g = get().game;
    if (!g || g.status !== 'over') return;
    const book = getBook();
    const humanWords = g.history
      .filter((h) => h.type === 'play' && g.players[h.player].kind === 'human')
      .flatMap((h) => h.words.map((w) => w.word));
    const newWords = [...new Set(humanWords)].filter((w) => (book[w]?.firstPlayed ?? 0) >= g.createdAt);
    const achievements = g.result?.reason === 'quit' ? [] : recordGame(g, newWords.length);
    play('win');
    set({ screen: 'over', overInfo: { newWords, achievements }, newAchievements: achievements, aiThinking: false, reveal: null });
  };

  const runComputer = () => {
    const g = get().game;
    if (!g || g.status !== 'playing' || get().screen !== 'game') return;
    const me = g.current;
    const p = g.players[me];
    if (p.kind !== 'computer' || get().aiThinking) return;
    const token = ++aiToken;
    const seq = g.seq;
    set({ aiThinking: true, aiSay: personalityLine(p, 'thinking') });
    const started = Date.now();
    const limit = p.difficulty === 'expert' ? 4000 : p.difficulty === 'hard' ? 2500 : 1500;
    let checker;
    try {
      checker = checkerFor(g.id, g.config);
    } catch {
      set({ aiThinking: false });
      return;
    }
    computerMove(g, me, p.difficulty ?? 'normal', limit, p.wordLevel ? WORD_LEVEL_INFO[p.wordLevel].levels : undefined).then((d) => {
      const wait = Math.max(0, speedMs(get().settings) - (Date.now() - started));
      setTimeout(() => {
        const apply = () => {
          const cur = get().game;
          if (token !== aiToken || !cur || cur.id !== g.id || cur.seq !== seq || cur.status !== 'playing') {
            set({ aiThinking: false });
            return;
          }
          if (d.type === 'play' && d.placements) {
            const ms = revealMs(get().settings);
            set({ reveal: { placements: d.placements, shown: ms ? 0 : d.placements.length, seq }, aiSay: personalityLine(p, 'play', d.mainWord) });
            const step = () => {
              const r = get().reveal;
              if (!r || token !== aiToken) return;
              if (get().rulesOpen) {
                revealTimer = window.setTimeout(step, 200);
                return;
              }
              if (r.shown < r.placements.length) {
                set({ reveal: { ...r, shown: r.shown + 1 } });
                play('place');
                revealTimer = window.setTimeout(step, ms);
                return;
              }
              const res = playWord(get().game!, r.placements, checker!, seq);
              set({ reveal: null, aiThinking: false });
              if (res.ok) afterMove(res, { human: false });
              else {
                const pr = enginePass(get().game!, seq);
                if (pr.ok) afterMove(pr, { human: false });
              }
            };
            revealTimer = window.setTimeout(step, ms || 10);
          } else if (d.type === 'exchange' && d.tileIds) {
            const res = engineExchange(cur, d.tileIds, seq);
            set({ aiThinking: false, aiSay: personalityLine(p, 'exchange') });
            if (res.ok) afterMove(res, { human: false });
            else {
              const pr = enginePass(cur, seq);
              if (pr.ok) afterMove(pr, { human: false });
            }
          } else {
            const res = enginePass(cur, seq);
            set({ aiThinking: false, aiSay: personalityLine(p, 'pass') });
            if (res.ok) afterMove(res, { human: false });
          }
        };
        // Don't play behind the rules window: wait until it is closed.
        if (get().rulesOpen) set({ queuedAi: apply });
        else apply();
      }, wait);
    });
  };

  const myTurn = () => {
    const { game, handoff, reveal, aiThinking } = get();
    if (!game || game.status !== 'playing' || handoff || reveal || aiThinking) return false;
    return game.players[game.current].kind === 'human';
  };

  const pushUndo = () => set({ undoStack: [...get().undoStack.slice(-50), get().pending] });

  const humanRack = (): Tile[] => {
    const g = get().game!;
    return g.players[g.current].rack;
  };

  const suggest = (word: string): string[] => {
    const g = get().game!;
    const checker = checkerFor(g.id, g.config);
    const out: string[] = [];
    for (let i = 0; i < word.length && out.length < 3; i++) {
      for (const l of LETTERS) {
        if (l === word[i]) continue;
        const w = word.slice(0, i) + l + word.slice(i + 1);
        if (checker.check(w).ok && !out.includes(w)) out.push(w);
        if (out.length >= 3) break;
      }
    }
    return out;
  };

  return {
    screen: 'loading',
    settings: loadSettings(),
    dictReady: false,
    dictError: null,
    lastSetup: null,
    setupMode: 'computer',
    game: null,
    pending: [],
    undoStack: [],
    rackOrder: {},
    selected: null,
    handoff: false,
    rulesOpen: false,
    rulesTab: 'start',
    modal: null,
    message: null,
    invalidCells: [],
    suggestions: [],
    aiThinking: false,
    aiSay: '',
    reveal: null,
    queuedAi: null,
    flash: null,
    hint: null,
    hintMoves: null,
    lastWords: [],
    newAchievements: [],
    overInfo: null,
    busy: false,
    cursor: null,
    possible: [],

    async init() {
      setSoundSettings(get().settings.sound);
      try {
        await Promise.all([loadDictionary(), loadWordInfo()]);
        set({ dictReady: true, screen: 'menu', modal: get().settings.tutorialAsked ? null : { type: 'tutorialAsk' } });
      } catch {
        set({ dictError: "We couldn't load the word list. Please check your connection and try again." });
      }
    },

    go(screen) {
      aiToken++;
      if (revealTimer) clearTimeout(revealTimer);
      set({ screen, modal: null, rulesOpen: false, reveal: null, aiThinking: false, queuedAi: null, message: null, hint: null });
      if (screen === 'game') setTimeout(() => runComputer(), 300);
    },

    updateSettings(fn) {
      const s = fn(clone(get().settings));
      saveSettings(s);
      setSoundSettings(s.sound);
      set({ settings: s });
    },

    setSetupMode(m) {
      set({ setupMode: m });
    },

    startGame(setup) {
      const g = createGame({ config: setup.config, players: setup.players, mode: setup.mode, first: setup.first });
      checkerFor(g.id, g.config);
      const rackOrder: Record<number, number[]> = {};
      g.players.forEach((p, i) => (rackOrder[i] = p.rack.map((t) => t.id)));
      aiToken++;
      set({
        game: g,
        lastSetup: clone(setup),
        pending: [],
        undoStack: [],
        rackOrder,
        selected: null,
        handoff: needsHandoff(g) && g.players[g.current].kind === 'human',
        screen: 'game',
        modal: null,
        rulesOpen: false,
        flash: null,
        hint: null,
        hintMoves: null,
        message: null,
        invalidCells: [],
        overInfo: null,
        aiThinking: false,
        reveal: null,
        lastWords: [],
        aiSay: '',
      });
      persist(g);
      play('shuffle');
      setTimeout(() => runComputer(), 900);
    },

    continueGame(id) {
      const g = loadGame(id);
      if (!g || tileCount(g) !== g.totalTiles) {
        set({ message: { text: "We couldn't open your saved game.", kind: 'error' } });
        return false;
      }
      return get().loadImported(g);
    },

    loadImported(g) {
      if (!getDictionary()) return false;
      try {
        checkerFor(g.id, g.config);
      } catch {
        return false;
      }
      const rackOrder: Record<number, number[]> = {};
      g.players.forEach((p, i) => (rackOrder[i] = p.rack.map((t) => t.id)));
      aiToken++;
      set({
        game: g,
        pending: [],
        undoStack: [],
        rackOrder,
        selected: null,
        handoff: needsHandoff(g) && g.players[g.current].kind === 'human',
        screen: g.status === 'over' ? 'over' : 'game',
        modal: null,
        rulesOpen: false,
        flash: null,
        hint: null,
        hintMoves: null,
        message: null,
        invalidCells: [],
        aiThinking: false,
        reveal: null,
        overInfo: g.status === 'over' ? { newWords: [], achievements: [] } : null,
        lastSetup: { config: clone(g.config), players: g.players.map(({ name, color, icon, kind, difficulty, personality }) => ({ name, color, icon, kind, difficulty, personality })), mode: g.mode, first: 'random' },
      });
      persist(g);
      setTimeout(() => runComputer(), 600);
      return true;
    },

    readyAfterHandoff() {
      set({ handoff: false });
      play('turn');
    },

    select(tileId) {
      if (tileId !== null) play('click');
      set({ selected: tileId });
    },

    placeTile(tileId, index, letter) {
      if (!myTurn()) return;
      const g = get().game!;
      if (g.board[index]) {
        set({ message: { text: 'There is already a letter here.', kind: 'error' } });
        play('error');
        return;
      }
      const tile = humanRack().find((t) => t.id === tileId);
      if (!tile) return;
      if (tile.blank && !letter) {
        const existing = get().pending.find((p) => p.tileId === tileId);
        set({ modal: { type: 'blank', tileId, index, current: existing?.letter } });
        return;
      }
      pushUndo();
      const pending = get().pending.filter((p) => p.tileId !== tileId && p.index !== index);
      pending.push({ tileId, index, letter: tile.blank ? letter! : tile.letter });
      set({ pending, selected: null, message: null, invalidCells: [], suggestions: [] });
      play('place');
    },

    chooseBlank(letter) {
      const m = get().modal;
      if (!m || m.type !== 'blank') return;
      set({ modal: null });
      get().placeTile(m.tileId, m.index, letter);
    },

    returnToRack(tileId, beforeId) {
      if (!get().pending.some((p) => p.tileId === tileId)) {
        if (beforeId !== undefined) get().reorderRack(tileId, beforeId);
        return;
      }
      pushUndo();
      set({ pending: get().pending.filter((p) => p.tileId !== tileId), selected: null, invalidCells: [] });
      if (beforeId !== undefined) get().reorderRack(tileId, beforeId);
      play('clack');
    },

    reorderRack(tileId, beforeId) {
      const g = get().game;
      if (!g) return;
      const owner = rackOwner(g, get().handoff);
      if (owner === null) return;
      const order = (get().rackOrder[owner] ?? []).filter((id) => id !== tileId);
      const at = beforeId === null ? order.length : order.indexOf(beforeId);
      order.splice(at < 0 ? order.length : at, 0, tileId);
      set({ rackOrder: { ...get().rackOrder, [owner]: order } });
    },

    recall() {
      if (!get().pending.length) return;
      pushUndo();
      set({ pending: [], selected: null, invalidCells: [], message: null });
      play('clack');
    },

    undo() {
      const st = get().undoStack;
      if (!st.length) return;
      set({ pending: st[st.length - 1], undoStack: st.slice(0, -1), invalidCells: [] });
      play('click');
    },

    shuffle() {
      const g = get().game;
      if (!g) return;
      const owner = rackOwner(g, get().handoff);
      if (owner === null) return;
      const order = [...(get().rackOrder[owner] ?? [])];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      set({ rackOrder: { ...get().rackOrder, [owner]: order } });
      play('shuffle');
    },

    submit() {
      if (!myTurn() || get().busy) return;
      const g = get().game!;
      if (!get().pending.length) {
        set({ message: { text: 'Put some letters on the board first.', kind: 'error' } });
        play('error');
        return;
      }
      set({ busy: true });
      try {
        const checker = checkerFor(g.id, g.config);
        // Always check again here: the preview is never trusted.
        const res = playWord(g, get().pending, checker, g.seq);
        if (!res.ok) {
          const invalidCells = (res.invalid ?? []).flatMap((w) => w.cells);
          const sug = get().settings.learning.suggestions && res.invalid?.length ? suggest(res.invalid[0].word) : [];
          set({ message: { text: res.message ?? "You can't put letters here.", kind: 'error' }, invalidCells, suggestions: sug });
          play('error');
          return;
        }
        afterMove(res, { human: true });
      } finally {
        set({ busy: false });
      }
    },

    doExchange(tileIds) {
      if (!myTurn()) return;
      const g = get().game!;
      const res = engineExchange(g, tileIds, g.seq);
      if (!res.ok) {
        set({ message: { text: res.message!, kind: 'error' }, modal: null });
        play('error');
        return;
      }
      set({ pending: [] });
      afterMove(res, { human: true });
    },

    doPass() {
      if (!myTurn()) return;
      const g = get().game!;
      const res = enginePass(g, g.seq);
      if (res.ok) afterMove(res, { human: true });
    },

    async requestHint() {
      if (!myTurn()) return;
      const g = get().game!;
      let moves = get().hintMoves?.seq === g.seq ? get().hintMoves!.moves : null;
      if (!moves) {
        set({ hint: { level: 0, text: 'Looking for words...', cells: [], move: null } });
        moves = await findHintMoves(g, g.current);
        if (get().game?.seq !== g.seq) return;
        set({ hintMoves: { seq: g.seq, moves } });
      }
      if (!moves.length) {
        set({ hint: { level: 0, text: 'No words found. Try changing your letters.', cells: [], move: null } });
        return;
      }
      const next = engineUseHint(get().game!);
      if (!next) {
        set({ hint: { ...(get().hint ?? { cells: [], move: null, level: 0 }), text: 'You have no hints left.' } });
        play('error');
        return;
      }
      // Choose a helpful word: a good score, and a word with a meaning if we can.
      let move = get().hint?.move ?? null;
      if (!move || next.hintLevel === 1) {
        const withMeaning = moves.filter((m) => wordInfo(m.mainWord).source !== 'none');
        const pool = withMeaning.length ? withMeaning : moves;
        move = pool[Math.min(pool.length - 1, Math.floor(pool.length * 0.15))];
      }
      const lv = next.hintLevel;
      const rack = next.players[next.current].rack;
      let text = '';
      let cells: number[] = [];
      if (lv === 1) {
        const pl = move.placements.find((p) => !rack.find((t) => t.id === p.tileId)?.blank) ?? move.placements[0];
        text = `Try using the letter ${pl.letter}.`;
      } else if (lv === 2) text = `You can make a ${move.mainWord.length}-letter word.`;
      else if (lv === 3) text = clueFor(move.mainWord) ?? 'No meaning available yet.';
      else if (lv === 4) {
        text = 'Try putting your letters here.';
        cells = move.placements.map((p) => p.index);
      } else {
        text = `You can make ${move.mainWord} here.`;
        cells = move.placements.map((p) => p.index);
      }
      set({ game: next, hint: { level: lv, text, cells, move } });
      persist(next);
      play('click');
    },

    useHintWord() {
      const h = get().hint;
      if (!h?.move || h.level < 5 || !myTurn()) return;
      pushUndo();
      set({ pending: h.move.placements.map((p) => ({ ...p })), message: null, invalidCells: [] });
      play('clack');
    },

    openRules(tab) {
      set({ rulesOpen: true, rulesTab: tab ?? get().rulesTab });
    },

    closeRules() {
      const q = get().queuedAi;
      set({ rulesOpen: false, queuedAi: null });
      if (q) setTimeout(q, 200);
    },

    setModal(m) {
      set({ modal: m });
    },

    endGameNow() {
      const g = get().game;
      if (!g) return;
      aiToken++;
      const s = clone(g);
      finish(s, 'quit');
      set({ game: s, modal: null, reveal: null, aiThinking: false });
      persist(s);
      finishUp();
    },

    tick() {
      const { game, handoff, rulesOpen, screen, reveal } = get();
      if (!game || game.status !== 'playing' || screen !== 'game' || handoff) return;
      if (rulesOpen && game.config.pauseTimerOnRules) return;
      const g = { ...game };
      g.elapsed++;
      const human = g.players[g.current].kind === 'human';
      if (g.config.gameTime > 0) {
        g.gameTimeLeft = Math.max(0, g.gameTimeLeft - 1);
        if (g.gameTimeLeft === 0) {
          aiToken++;
          const end = endByTime(g);
          set({ game: end, message: { text: "Time's up!", kind: 'info' }, reveal: null, aiThinking: false });
          persist(end);
          setTimeout(() => finishUp(), 800);
          return;
        }
      }
      if (g.config.turnTime > 0 && human && !reveal) {
        g.turnTimeLeft = Math.max(0, g.turnTimeLeft - 1);
        if (g.turnTimeLeft === 0) {
          const checker = checkerFor(g.id, g.config);
          const res = engineTimeout(g, get().pending, checker, g.seq);
          if (res.ok) {
            afterMove(res, { human: true });
            set({ message: { text: "Time's up!", kind: 'info' } });
          }
          return;
        }
      }
      set({ game: g });
      if (g.elapsed % 5 === 0) persist(g);
    },

    clearMessage() {
      set({ message: null, suggestions: [] });
    },

    preview() {
      const { game, pending } = get();
      if (!game || !pending.length) return null;
      try {
        return evaluateMove(game, game.current, pending, checkerFor(game.id, game.config));
      } catch {
        return null;
      }
    },

    saveWordsToBook(words) {
      setSaved(words, true);
      const a = checkCollector();
      if (a.length) {
        play('achievement');
        set({ newAchievements: [...get().newAchievements, ...a] });
      }
    },

    setCursor(c) {
      set({ cursor: c });
    },

    typeLetter(letter) {
      const { cursor, game, pending, rackOrder } = get();
      if (!cursor || !game || !myTurn()) return;
      const size = game.config.boardSize;
      let idx = cursor.index;
      // skip squares that are already used
      while (idx < size * size && (game.board[idx] || pending.some((p) => p.index === idx))) {
        idx = cursor.dir === 'H' ? (idx % size === size - 1 ? size * size : idx + 1) : idx + size;
      }
      if (idx >= size * size) return;
      const used = new Set(pending.map((p) => p.tileId));
      const order = rackOrder[game.current] ?? [];
      const rack = game.players[game.current].rack;
      const byOrder = order.map((id) => rack.find((t) => t.id === id)!).filter(Boolean);
      let tile = byOrder.find((t) => !used.has(t.id) && !t.blank && t.letter === letter);
      let asBlank = false;
      if (!tile) {
        tile = byOrder.find((t) => !used.has(t.id) && t.blank);
        asBlank = !!tile;
      }
      if (!tile) {
        set({ message: { text: `You don't have the letter ${letter}.`, kind: 'error' } });
        play('error');
        return;
      }
      get().placeTile(tile.id, idx, asBlank ? letter : undefined);
      const nextIdx = cursor.dir === 'H' ? (idx % size === size - 1 ? idx : idx + 1) : Math.min(size * size - 1, idx + size);
      set({ cursor: { ...cursor, index: nextIdx } });
    },

    backspace() {
      const { pending, cursor, game } = get();
      if (!pending.length || !game) return;
      const last = pending[pending.length - 1];
      get().returnToRack(last.tileId);
      if (cursor) set({ cursor: { ...cursor, index: last.index } });
    },

    dismissAchievement() {
      set({ newAchievements: get().newAchievements.slice(1) });
    },
  };
});

export function deleteSaved(id: string) {
  deleteGame(id);
}
