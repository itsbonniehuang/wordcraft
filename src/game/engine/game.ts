import type {
  EndReason,
  GameConfig,
  GameState,
  MoveRecord,
  Placement,
  PlayerSetup,
  PlayerState,
  Tile,
  WordChecker,
} from '../types';
import { buildLayout } from '../board/layouts';
import { Rng, randomSeed } from '../rng';
import { createBag, draw, exchangeTiles, rackPoints } from '../tiles/bag';
import { analyzePlacement, PLACEMENT_MESSAGES, scoreMove, type ScoreDetail } from '../rules/validate';
import { WORD_ERRORS } from '../../dictionary/dictionary';
import { clone, totalTiles } from '../config';

export type FirstPlayer = 'random' | 'p1' | 'p2' | 'computer';

export function newGameId(): string {
  return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

export function createGame(opts: {
  config: GameConfig;
  players: PlayerSetup[];
  mode: 'friend' | 'computer';
  first: FirstPlayer;
  seed?: number;
}): GameState {
  const cfg = clone(opts.config);
  const rng = new Rng(opts.seed ?? randomSeed());
  const bag = createBag(cfg, rng);
  const players: PlayerState[] = opts.players.map((p) => ({
    ...p,
    score: 0,
    rack: [],
    turnsTaken: 0,
    hintsUsed: 0,
    wordPoints: 0,
    bonusPoints: 0,
    hintPointsLost: 0,
    lettersLeftPoints: 0,
    bingos: 0,
  }));
  for (const p of players) p.rack = draw(bag, cfg.rackSize);
  let current = 0;
  if (opts.first === 'random') current = rng.int(players.length);
  else if (opts.first === 'p2') current = 1;
  else if (opts.first === 'computer') current = Math.max(0, players.findIndex((p) => p.kind === 'computer'));
  const now = Date.now();
  return {
    version: 1,
    id: newGameId(),
    createdAt: now,
    updatedAt: now,
    mode: opts.mode,
    config: cfg,
    layout: buildLayout(cfg),
    board: new Array(cfg.boardSize * cfg.boardSize).fill(null),
    bag,
    totalTiles: totalTiles(cfg),
    players,
    current,
    seq: 0,
    zeroStreak: 0,
    history: [],
    status: 'playing',
    result: null,
    rngState: rng.state,
    turnTimeLeft: cfg.turnTime,
    gameTimeLeft: cfg.gameTime,
    elapsed: 0,
    hintsThisTurn: 0,
    hintChainTurn: -1,
    hintLevel: 0,
  };
}

export interface InvalidWord {
  word: string;
  reason: string;
  cells: number[];
}

export interface Evaluation {
  ok: boolean;
  message?: string;
  invalid: InvalidWord[];
  detail?: ScoreDetail;
}

/** Validates a move on the current board and scores it. Used by players, hints and the computer. */
export function evaluateMove(state: GameState, playerIdx: number, placements: Placement[], checker: WordChecker): Evaluation {
  const rack = state.players[playerIdx].rack;
  const tilesById = new Map<number, Tile>(rack.map((t) => [t.id, t]));
  for (const p of placements) {
    const t = tilesById.get(p.tileId);
    if (!t) return { ok: false, message: PLACEMENT_MESSAGES.notInRack, invalid: [] };
    if (!t.blank && t.letter !== p.letter) return { ok: false, message: PLACEMENT_MESSAGES.notInRack, invalid: [] };
  }
  const view = { size: state.config.boardSize, board: state.board, layout: state.layout };
  const a = analyzePlacement(view, placements, tilesById);
  if (!a.ok) return { ok: false, message: PLACEMENT_MESSAGES[a.error!], invalid: [] };
  const invalid: InvalidWord[] = [];
  for (const w of a.words) {
    const r = w.word.length ? checker.check(w.word) : { ok: false, reason: 'notFound' as const };
    if (!r.ok) invalid.push({ word: w.word, reason: WORD_ERRORS[r.reason!], cells: w.cells.map((c) => c.index) });
  }
  const detail = scoreMove(a.words, placements.length, state.config, checker.isTarget);
  if (invalid.length) {
    const message =
      invalid.length === 1
        ? `${invalid[0].word} ${invalid[0].reason}`
        : `These words are not OK: ${invalid.map((i) => i.word).join(', ')}.`;
    return { ok: false, message, invalid, detail };
  }
  return { ok: true, invalid, detail };
}

function nextPlayer(state: GameState) {
  state.current = (state.current + 1) % state.players.length;
  state.turnTimeLeft = state.config.turnTime;
  state.hintsThisTurn = 0;
  state.hintLevel = 0;
}

function record(state: GameState, r: Omit<MoveRecord, 'seq' | 'player' | 'time'>): MoveRecord {
  const rec: MoveRecord = { seq: state.seq, player: state.current, time: Date.now(), ...r };
  state.history.push(rec);
  return rec;
}

export interface PlayResult {
  ok: boolean;
  message?: string;
  invalid?: InvalidWord[];
  state?: GameState;
  record?: MoveRecord;
  detail?: ScoreDetail;
}

/**
 * Plays a word. `expectedSeq` must match the game's move number, so pressing
 * Play Word twice (or a late computer move) can't be counted twice.
 */
export function playWord(
  prev: GameState,
  placements: Placement[],
  checker: WordChecker,
  expectedSeq: number,
  playerIdx = prev.current,
): PlayResult {
  if (prev.status !== 'playing') return { ok: false, message: 'This game is over.' };
  if (expectedSeq !== prev.seq) return { ok: false, message: 'This turn is already over.' };
  if (playerIdx !== prev.current) return { ok: false, message: "It's not your turn." };
  const ev = evaluateMove(prev, playerIdx, placements, checker);
  if (!ev.ok) return { ok: false, message: ev.message, invalid: ev.invalid };
  const state = clone(prev);
  const player = state.players[state.current];
  const detail = ev.detail!;
  for (const p of placements) {
    const i = player.rack.findIndex((t) => t.id === p.tileId);
    const [tile] = player.rack.splice(i, 1);
    state.board[p.index] = { tile, letter: tile.blank ? p.letter : tile.letter, player: state.current, seq: state.seq };
  }
  player.score += detail.total;
  player.wordPoints += detail.wordTotal;
  player.bonusPoints += detail.bingoPoints + detail.longWordPoints + detail.targetPoints;
  if (detail.bingo) player.bingos++;
  player.rack.push(...draw(state.bag, state.config.rackSize - player.rack.length));
  player.turnsTaken++;
  state.zeroStreak = detail.total > 0 ? 0 : state.zeroStreak + 1;
  const rec = record(state, {
    type: 'play',
    words: detail.words.map((w) => ({ word: w.word, score: w.score })),
    score: detail.total,
    bonus: detail.bingoPoints + detail.longWordPoints + detail.targetPoints,
    bingo: detail.bingo,
    placements: placements.map((p) => ({ index: p.index, letter: p.letter, blank: !!state.board[p.index]?.tile.blank })),
    count: placements.length,
  });
  state.seq++;
  state.updatedAt = Date.now();
  if (!checkEnd(state, player.rack.length === 0 && state.bag.length === 0)) nextPlayer(state);
  return { ok: true, state, record: rec, detail };
}

export function canExchange(state: GameState, count: number): boolean {
  return count > 0 && state.bag.length >= Math.max(count, state.config.exchangeMinBag);
}

export function exchange(prev: GameState, tileIds: number[], expectedSeq: number): PlayResult {
  if (prev.status !== 'playing' || expectedSeq !== prev.seq) return { ok: false, message: 'This turn is already over.' };
  if (tileIds.length === 0) return { ok: false, message: 'Choose the letters you want to change.' };
  if (!canExchange(prev, tileIds.length)) return { ok: false, message: 'There are not enough letters to change.' };
  const state = clone(prev);
  const player = state.players[state.current];
  const give: Tile[] = [];
  for (const id of new Set(tileIds)) {
    const i = player.rack.findIndex((t) => t.id === id);
    if (i < 0) return { ok: false, message: "You can't change that letter." };
    give.push(player.rack.splice(i, 1)[0]);
  }
  const rng = new Rng(state.rngState);
  player.rack.push(...exchangeTiles(state.bag, give, rng));
  state.rngState = rng.state;
  player.turnsTaken++;
  state.zeroStreak++;
  const rec = record(state, { type: 'exchange', words: [], score: 0, bonus: 0, bingo: false, placements: [], count: give.length });
  state.seq++;
  state.updatedAt = Date.now();
  if (!checkEnd(state, false)) nextPlayer(state);
  return { ok: true, state, record: rec };
}

export function pass(prev: GameState, expectedSeq: number, type: 'pass' | 'timeout' = 'pass'): PlayResult {
  if (prev.status !== 'playing' || expectedSeq !== prev.seq) return { ok: false, message: 'This turn is already over.' };
  const state = clone(prev);
  state.players[state.current].turnsTaken++;
  state.zeroStreak++;
  const rec = record(state, { type, words: [], score: 0, bonus: 0, bingo: false, placements: [], count: 0 });
  state.seq++;
  state.updatedAt = Date.now();
  if (!checkEnd(state, false)) nextPlayer(state);
  return { ok: true, state, record: rec };
}

/** Time ran out: play the current word if allowed and valid, else skip. */
export function timeout(prev: GameState, placements: Placement[], checker: WordChecker, expectedSeq: number): PlayResult {
  if (prev.config.timeoutAction === 'playIfValid' && placements.length) {
    const r = playWord(prev, placements, checker, expectedSeq);
    if (r.ok) return r;
  }
  return pass(prev, expectedSeq, 'timeout');
}

/** Records a hint. Returns null if no hint is allowed now. */
export function useHint(prev: GameState): GameState | null {
  const cfg = prev.config;
  const player = prev.players[prev.current];
  const newChain = prev.hintChainTurn !== prev.seq;
  if (newChain) {
    if (cfg.hintMode === 'none') return null;
    if (cfg.hintMode === 'perTurn' && prev.hintsThisTurn >= Math.max(1, cfg.hintLimit || 1)) return null;
    if (cfg.hintMode === 'perGame' && player.hintsUsed >= cfg.hintLimit) return null;
  }
  const state = clone(prev);
  const p = state.players[state.current];
  if (newChain) {
    state.hintChainTurn = state.seq;
    state.hintLevel = 1;
    state.hintsThisTurn++;
    p.hintsUsed++;
    if (cfg.hintPenalty > 0) {
      p.score -= cfg.hintPenalty;
      p.hintPointsLost += cfg.hintPenalty;
    }
  } else {
    const max = cfg.hintAllowShowWord ? 5 : 4;
    if (state.hintLevel >= max) return null;
    state.hintLevel++;
    if (state.hintLevel === 3 && !cfg.hintAllowMeaning) state.hintLevel = 4;
  }
  return state;
}

export function hintsLeft(state: GameState): number | null {
  const cfg = state.config;
  const p = state.players[state.current];
  if (cfg.hintMode === 'none') return 0;
  if (cfg.hintMode === 'unlimited') return null;
  if (cfg.hintMode === 'perTurn') return Math.max(0, Math.max(1, cfg.hintLimit || 1) - state.hintsThisTurn);
  return Math.max(0, cfg.hintLimit - p.hintsUsed);
}

/** Checks every end condition. Returns true if the game ended. */
export function checkEnd(state: GameState, wentOut: boolean): boolean {
  const cfg = state.config;
  if (wentOut) return finish(state, 'out');
  const zeroLimit = cfg.classicEnding ? cfg.zeroTurnLimit : cfg.zeroTurnLimit * 2;
  if (state.zeroStreak >= zeroLimit) return finish(state, 'zero');
  if (cfg.goalScore > 0 && state.players.some((p) => p.score >= cfg.goalScore)) return finish(state, 'score');
  if (cfg.goalTurns > 0 && state.players.every((p) => p.turnsTaken >= cfg.goalTurns)) return finish(state, 'turns');
  return false;
}

export function finish(state: GameState, reason: EndReason): true {
  const cfg = state.config;
  if (cfg.lettersLeftPenalty && reason !== 'quit') {
    const left = state.players.map((p) => rackPoints(p.rack));
    const outIdx = reason === 'out' ? state.current : -1;
    state.players.forEach((p, i) => {
      p.score -= left[i];
      p.lettersLeftPoints -= left[i];
    });
    if (outIdx >= 0) {
      const gain = left.reduce((a, b, i) => (i === outIdx ? a : a + b), 0);
      state.players[outIdx].score += gain;
      state.players[outIdx].lettersLeftPoints += gain;
    }
  }
  const best = Math.max(...state.players.map((p) => p.score));
  state.status = 'over';
  state.result = {
    reason,
    winners: state.players.map((p, i) => (p.score === best ? i : -1)).filter((i) => i >= 0),
    finishedAt: Date.now(),
  };
  return true;
}

export function endByTime(prev: GameState): GameState {
  const state = clone(prev);
  if (state.status === 'playing') finish(state, 'time');
  return state;
}

/** Counts every tile in the game: bag + racks + board. Must always equal totalTiles. */
export function tileCount(state: GameState): number {
  return state.bag.length + state.players.reduce((a, p) => a + p.rack.length, 0) + state.board.filter(Boolean).length;
}

export function allTileIds(state: GameState): number[] {
  return [
    ...state.bag.map((t) => t.id),
    ...state.players.flatMap((p) => p.rack.map((t) => t.id)),
    ...state.board.filter(Boolean).map((b) => b!.tile.id),
  ];
}

export function isBoardEmpty(state: GameState): boolean {
  return state.board.every((b) => !b);
}
