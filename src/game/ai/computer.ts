// The computer player. It only sees the board, its own rack and the number of letters in the bag.
import type { Difficulty, GameState, Placement, Tile, WordChecker } from '../types';
import { LETTERS } from '../types';
import { Trie } from './trie';
import { generateMoves } from './movegen';
import { evaluateMove, canExchange } from '../engine/game';
import { effectiveCounts } from '../config';
import { Rng } from '../rng';

export interface AiContext {
  trie: Trie;
  allowed: Set<string>;
  levels: Map<string, number>;
  targets: Set<string>;
  checker: WordChecker;
}

export function makeAiContext(words: string[], levels: number[], targets: string[]): AiContext {
  const allowed = new Set(words);
  const lv = new Map<string, number>();
  words.forEach((w, i) => lv.set(w, levels[i] ?? 3));
  const tset = new Set(targets);
  return {
    trie: Trie.from(words),
    allowed,
    levels: lv,
    targets: tset,
    checker: {
      check: (w) => (allowed.has(w) ? { ok: true } : { ok: false, reason: 'notFound' }),
      isTarget: tset.size ? (w) => tset.has(w) : undefined,
    },
  };
}

export interface ScoredMove {
  placements: Placement[];
  score: number;
  words: string[];
  mainWord: string;
  leave: Tile[];
  value: number;
}

export interface AiDecision {
  type: 'play' | 'exchange' | 'pass';
  placements?: Placement[];
  tileIds?: number[];
  score?: number;
  words?: string[];
  mainWord?: string;
}

/** Removes everything the computer must not see: other racks and the bag order. */
export function sanitizeForPlayer(state: GameState, playerIdx: number): GameState {
  return {
    ...state,
    bag: state.bag.map((_, i) => ({ id: -1 - i, letter: '?', points: 0, blank: true })),
    players: state.players.map((p, i) => (i === playerIdx ? p : { ...p, rack: p.rack.map((_, k) => ({ id: -100 - k, letter: '?', points: 0, blank: true })) })),
  };
}

function toPlacements(raw: { index: number; letter: string; blank: boolean }[], rack: Tile[]): Placement[] | null {
  const used = new Set<number>();
  const out: Placement[] = [];
  for (const p of raw) {
    const t = rack.find((t) => !used.has(t.id) && (p.blank ? t.blank : !t.blank && t.letter === p.letter));
    if (!t) return null;
    used.add(t.id);
    out.push({ index: p.index, tileId: t.id, letter: p.letter });
  }
  return out;
}

/** All legal moves for a player, scored by the same engine the players use. */
export function findMoves(ctx: AiContext, state: GameState, playerIdx: number, deadline = Infinity): ScoredMove[] {
  const size = state.config.boardSize;
  const grid = state.board.map((b) => (b ? b.letter : ''));
  const rack = state.players[playerIdx].rack;
  const raw = generateMoves(grid, size, rack.map((t) => (t.blank ? '?' : t.letter)), ctx.trie, deadline);
  const out: ScoredMove[] = [];
  for (const r of raw) {
    const pl = toPlacements(r, rack);
    if (!pl) continue;
    const ev = evaluateMove(state, playerIdx, pl, ctx.checker);
    if (!ev.ok || !ev.detail) continue;
    const usedIds = new Set(pl.map((p) => p.tileId));
    const main = ev.detail.words.find((w) => w.main) ?? ev.detail.words[0];
    out.push({
      placements: pl,
      score: ev.detail.total,
      words: ev.detail.words.map((w) => w.word),
      mainWord: main.word,
      leave: rack.filter((t) => !usedIds.has(t.id)),
      value: ev.detail.total,
    });
  }
  return out;
}

// ---------- strategy helpers ----------
const LEAVE: Record<string, number> = {
  '?': 25, S: 8, E: 3, A: 1, R: 1.5, T: 1, N: 1, L: 0.5, I: -0.5, O: -1, D: 0.5, H: 0.5, C: 0.5, M: 0.5,
  P: 0, G: -1, B: -2, F: -2, K: -2, W: -3, Y: -1, U: -3, V: -5, J: -2, X: 2, Z: 2, Q: -7,
};
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export function leaveValue(leave: Tile[]): number {
  if (!leave.length) return 0;
  let v = 0;
  const seen: Record<string, number> = {};
  let vowels = 0;
  let cons = 0;
  for (const t of leave) {
    const l = t.blank ? '?' : t.letter;
    v += LEAVE[l] ?? 0;
    seen[l] = (seen[l] || 0) + 1;
    if (seen[l] > 1 && l !== '?') v -= l === 'S' ? 1 : 3;
    if (!t.blank) (VOWELS.has(l) ? vowels++ : cons++);
  }
  if (leave.length >= 2) {
    if (vowels === 0) v -= 4;
    if (cons === 0) v -= 4;
    if (vowels > cons + 2) v -= 3;
    if (cons > vowels + 3) v -= 3;
  }
  return v;
}

/** Penalty for opening bonus squares to the other player. */
function exposure(state: GameState, move: ScoredMove): number {
  const size = state.config.boardSize;
  const newIdx = new Set(move.placements.map((p) => p.index));
  let pen = 0;
  for (const i of newIdx) {
    const r = Math.floor(i / size);
    const c = i % size;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const j = rr * size + cc;
      if (state.board[j] || newIdx.has(j)) continue;
      const t = state.layout[j];
      const near = Math.abs(dr) + Math.abs(dc) === 1 ? 1 : 0.5;
      if (t === 'TW') pen += 5 * near;
      else if (t === 'DW') pen += 1.5 * near;
      else if (t === 'TL') pen += 1 * near;
    }
  }
  return pen;
}

/** Letters the computer has not seen (in the bag or the other rack). Public information only. */
export function unseenLetters(state: GameState, playerIdx: number): Record<string, number> {
  const counts = effectiveCounts(state.config);
  for (const b of state.board) if (b) counts[b.tile.blank ? '?' : b.tile.letter]--;
  for (const t of state.players[playerIdx].rack) counts[t.blank ? '?' : t.letter]--;
  return counts;
}

function chooseExchange(rack: Tile[], max: number): number[] {
  // keep the best letters, change the rest
  const scored = rack.map((t) => ({ t, v: LEAVE[t.blank ? '?' : t.letter] ?? 0 }));
  const seen: Record<string, number> = {};
  for (const s of scored) {
    const l = s.t.blank ? '?' : s.t.letter;
    seen[l] = (seen[l] || 0) + 1;
    if (seen[l] > 1 && l !== '?') s.v -= 4;
  }
  scored.sort((a, b) => a.v - b.v);
  const out = scored.filter((s) => s.v < 1).map((s) => s.t.id);
  if (!out.length) out.push(scored[0].t.id);
  return out.slice(0, max);
}

function pickInWindow<T>(sortedAsc: T[], lo: number, hi: number, rng: Rng): T {
  const n = sortedAsc.length;
  const a = Math.min(n - 1, Math.floor(n * lo));
  const b = Math.max(a, Math.min(n - 1, Math.floor(n * hi)));
  return sortedAsc[a + rng.int(b - a + 1)];
}

function simulate(state: GameState, playerIdx: number, move: ScoredMove): GameState {
  const board = state.board.slice();
  const rack = state.players[playerIdx].rack;
  for (const p of move.placements) {
    const tile = rack.find((t) => t.id === p.tileId)!;
    board[p.index] = { tile, letter: p.letter, player: playerIdx, seq: state.seq };
  }
  const players = state.players.map((pl, i) => (i === playerIdx ? { ...pl, rack: move.leave } : pl));
  return { ...state, board, players };
}

export function decideMove(
  ctx: AiContext,
  state: GameState,
  playerIdx: number,
  difficulty: Difficulty,
  seed: number,
  timeLimitMs = 4000,
  allowedLevels?: number[],
): AiDecision {
  const start = Date.now();
  const deadline = start + timeLimitMs;
  const rng = new Rng(seed);
  const rack = state.players[playerIdx].rack;
  const bagCount = state.bag.length;
  let moves = findMoves(ctx, state, playerIdx, deadline);
  if (allowedLevels && allowedLevels.length) {
    const ok = new Set(allowedLevels);
    moves = moves.filter((m) => m.words.every((w) => ok.has(ctx.levels.get(w) ?? 2)));
  }
  const exchangeOk = canExchange(state, 1);

  if (!moves.length) {
    if (exchangeOk) {
      const ids = chooseExchange(rack, Math.min(rack.length, bagCount));
      if (canExchange(state, ids.length)) return { type: 'exchange', tileIds: ids };
    }
    return { type: 'pass' };
  }
  const endgame = bagCount === 0;
  const lv = (w: string) => ctx.levels.get(w) ?? 3;
  let chosen: ScoredMove;

  if (difficulty === 'easy') {
    let pool = moves.filter((m) => m.mainWord.length <= 4 && m.words.every((w) => lv(w) <= 2));
    if (!pool.length) pool = moves.filter((m) => m.mainWord.length <= 5);
    if (!pool.length) pool = moves;
    pool.sort((a, b) => a.score - b.score);
    chosen = rng.next() < 0.2 ? pickInWindow(pool, 0, 0.3, rng) : pickInWindow(pool, 0.25, 0.7, rng);
  } else if (difficulty === 'normal') {
    let pool = moves.filter((m) => m.mainWord.length >= 3 && m.mainWord.length <= 6 && m.words.every((w) => lv(w) <= 3));
    if (pool.length < 3) pool = moves;
    pool.sort((a, b) => a.score - b.score);
    chosen = pickInWindow(pool, 0.55, 0.9, rng);
  } else if (difficulty === 'hard') {
    for (const m of moves) m.value = m.score + (endgame ? 0 : 0.6 * leaveValue(m.leave));
    moves.sort((a, b) => b.value - a.value);
    chosen = rng.next() < 0.75 ? moves[0] : moves[Math.min(moves.length - 1, rng.int(3))];
  } else {
    const unseen = unseenLetters(state, playerIdx);
    const unseenTotal = Object.values(unseen).reduce((a, b) => a + b, 0);
    for (const m of moves) {
      let v = m.score;
      if (endgame) {
        // Going out ends the game and wins the other rack's points.
        if (m.leave.length === 0) v += 10 + unseenTotal;
        v -= m.leave.reduce((a, t) => a + (t.blank ? 0 : t.points), 0) * 0.5;
      } else {
        v += leaveValue(m.leave);
        v -= exposure(state, m);
        if (bagCount < 8 && unseen['Q'] > 0 && m.leave.some((t) => t.letter === 'Q')) v -= 6;
      }
      m.value = v;
    }
    moves.sort((a, b) => b.value - a.value);
    // Look one turn ahead: how good is the next move with the letters we keep?
    const top = moves.slice(0, 6);
    for (const m of top) {
      if (Date.now() > deadline - 300) break;
      const next = simulate(state, playerIdx, m);
      const follow = findMoves(ctx, next, playerIdx, Math.min(deadline - 200, Date.now() + 250));
      const best = follow.reduce((a, f) => Math.max(a, f.score), 0);
      m.value += best * 0.25;
    }
    top.sort((a, b) => b.value - a.value);
    chosen = top[0];
  }

  // Hard and Expert change letters when the best play is very poor and the rack is bad.
  if ((difficulty === 'hard' || difficulty === 'expert') && !endgame && bagCount >= Math.max(14, state.config.exchangeMinBag)) {
    const best = moves.reduce((a, m) => Math.max(a, m.score), 0);
    if (best < 8 && leaveValue(rack) < -8) {
      const ids = chooseExchange(rack, rack.length);
      if (canExchange(state, ids.length)) return { type: 'exchange', tileIds: ids };
    }
  }
  return { type: 'play', placements: chosen.placements, score: chosen.score, words: chosen.words, mainWord: chosen.mainWord };
}

export const LETTER_LIST = LETTERS;
