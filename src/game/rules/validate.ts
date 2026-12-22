import type { BoardTile, FormedWord, FormedWordCell, GameConfig, Placement, SquareType, Tile } from '../types';
import { centerIndex } from '../board/layouts';
import { effectiveMinLength } from '../config';

export interface BoardView {
  size: number;
  board: (BoardTile | null)[];
  layout: SquareType[];
}

export type PlacementError =
  | 'empty'
  | 'occupied'
  | 'line'
  | 'gap'
  | 'star'
  | 'connect'
  | 'firstShort'
  | 'duplicate'
  | 'notInRack';

export const PLACEMENT_MESSAGES: Record<PlacementError, string> = {
  empty: 'Put some letters on the board first.',
  occupied: 'There is already a letter here.',
  line: 'Put your letters in one line.',
  gap: "Don't leave spaces in your word.",
  star: 'Your first word must touch the star.',
  connect: 'Connect your word to another word.',
  firstShort: 'Your first word needs at least two letters.',
  duplicate: 'You used the same letter twice.',
  notInRack: "You can't put letters here.",
};

export interface Analysis {
  ok: boolean;
  error?: PlacementError;
  words: FormedWord[];
  direction: 'H' | 'V';
}

/**
 * Checks the shape of a move (one line, no gaps, connected, first move on the star)
 * and finds every new word it makes. It does not check the dictionary.
 */
export function analyzePlacement(
  view: BoardView,
  placements: Placement[],
  tilesById: Map<number, Tile>,
): Analysis {
  const { size, board } = view;
  const fail = (error: PlacementError): Analysis => ({ ok: false, error, words: [], direction: 'H' });
  if (placements.length === 0) return fail('empty');

  const seenIdx = new Set<number>();
  const seenTile = new Set<number>();
  for (const p of placements) {
    if (p.index < 0 || p.index >= size * size) return fail('notInRack');
    if (board[p.index]) return fail('occupied');
    if (seenIdx.has(p.index) || seenTile.has(p.tileId)) return fail('duplicate');
    if (!tilesById.has(p.tileId)) return fail('notInRack');
    if (!/^[A-Z]$/.test(p.letter)) return fail('notInRack');
    seenIdx.add(p.index);
    seenTile.add(p.tileId);
  }

  const rows = new Set(placements.map((p) => Math.floor(p.index / size)));
  const cols = new Set(placements.map((p) => p.index % size));
  if (rows.size > 1 && cols.size > 1) return fail('line');

  const newAt = new Map<number, Placement>();
  for (const p of placements) newAt.set(p.index, p);
  const filled = (i: number) => !!board[i] || newAt.has(i);

  const boardEmpty = board.every((b) => !b);

  // Pick direction
  let direction: 'H' | 'V';
  if (placements.length > 1) direction = rows.size === 1 ? 'H' : 'V';
  else {
    const i = placements[0].index;
    const r = Math.floor(i / size);
    const c = i % size;
    const hasH = (c > 0 && filled(i - 1)) || (c < size - 1 && filled(i + 1));
    const hasV = (r > 0 && filled(i - size)) || (r < size - 1 && filled(i + size));
    direction = hasH || !hasV ? 'H' : 'V';
  }

  const step = direction === 'H' ? 1 : size;
  const idxs = placements.map((p) => p.index).sort((a, b) => a - b);
  const first = idxs[0];
  const last = idxs[idxs.length - 1];
  for (let i = first; i <= last; i += step) if (!filled(i)) return fail('gap');

  if (boardEmpty) {
    if (!newAt.has(centerIndex(size))) return fail('star');
    if (placements.length < 2) return fail('firstShort');
  } else {
    let touches = false;
    for (const p of placements) {
      const r = Math.floor(p.index / size);
      const c = p.index % size;
      const nb = [
        r > 0 ? p.index - size : -1,
        r < size - 1 ? p.index + size : -1,
        c > 0 ? p.index - 1 : -1,
        c < size - 1 ? p.index + 1 : -1,
      ];
      if (nb.some((n) => n >= 0 && board[n])) touches = true;
    }
    for (let i = first; i <= last; i += step) if (board[i]) touches = true;
    if (!touches) return fail('connect');
  }

  const words: FormedWord[] = [];
  const readWord = (start: number, dir: 'H' | 'V'): FormedWordCell[] => {
    const st = dir === 'H' ? 1 : size;
    const inLine = (a: number, b: number) => (dir === 'H' ? Math.floor(a / size) === Math.floor(b / size) : true);
    let s = start;
    while (s - st >= 0 && inLine(s - st, s) && filled(s - st)) s -= st;
    const cells: FormedWordCell[] = [];
    for (let i = s; i < size * size && inLine(i, s) && filled(i); i += st) {
      const np = newAt.get(i);
      if (np) {
        const t = tilesById.get(np.tileId)!;
        cells.push({ index: i, letter: np.letter, points: t.blank ? 0 : t.points, isNew: true, square: view.layout[i], blank: t.blank });
      } else {
        const b = board[i]!;
        cells.push({ index: i, letter: b.letter, points: b.tile.blank ? 0 : b.tile.points, isNew: false, square: view.layout[i], blank: b.tile.blank });
      }
    }
    return cells;
  };
  const toWord = (cells: FormedWordCell[], main: boolean): FormedWord => ({
    word: cells.map((c) => c.letter).join(''),
    cells,
    score: 0,
    letterBonus: false,
    wordMultiplier: 1,
    main,
  });

  const main = readWord(first, direction);
  if (main.length >= 2) words.push(toWord(main, true));
  const cross: 'H' | 'V' = direction === 'H' ? 'V' : 'H';
  for (const p of [...placements].sort((a, b) => a.index - b.index)) {
    const cw = readWord(p.index, cross);
    if (cw.length >= 2) words.push(toWord(cw, false));
  }
  if (words.length === 0) return fail(boardEmpty ? 'firstShort' : 'connect');
  return { ok: true, words, direction };
}

export interface ScoreDetail {
  words: FormedWord[];
  wordTotal: number;
  bingo: boolean;
  bingoPoints: number;
  longWordPoints: number;
  targetPoints: number;
  targetWords: string[];
  total: number;
}

/** Scores the words of a move. Bonus squares only count for tiles placed this turn. */
export function scoreMove(
  words: FormedWord[],
  placementsCount: number,
  cfg: GameConfig,
  isTarget?: (w: string) => boolean,
): ScoreDetail {
  const m = cfg.multipliers;
  const scored = words.map((w) => {
    let sum = 0;
    let wordMult = 1;
    let letterBonus = false;
    for (const c of w.cells) {
      let pts = c.points;
      if (c.isNew) {
        if (c.square === 'DL') { pts *= m.DL; letterBonus = letterBonus || c.points > 0; }
        if (c.square === 'TL') { pts *= m.TL; letterBonus = letterBonus || c.points > 0; }
        if (c.square === 'DW') wordMult *= m.DW;
        if (c.square === 'TW') wordMult *= m.TW;
      }
      sum += pts;
    }
    return { ...w, score: sum * wordMult, wordMultiplier: wordMult, letterBonus };
  });
  const wordTotal = scored.reduce((a, w) => a + w.score, 0);
  const bingo = cfg.bingoEnabled && placementsCount >= cfg.bingoLetters && placementsCount >= 1;
  const bingoPoints = bingo ? cfg.bingoPoints : 0;
  let longWordPoints = 0;
  if (cfg.longWordBonus.enabled) {
    const mainWord = scored.find((w) => w.main) ?? scored[0];
    const len = mainWord ? mainWord.word.length : 0;
    let best = 0;
    for (const [k, v] of Object.entries(cfg.longWordBonus.table)) {
      if (len >= Number(k) && Number(k) >= best) { best = Number(k); longWordPoints = v; }
    }
  }
  const targetWords = isTarget ? scored.map((w) => w.word).filter((w) => isTarget(w)) : [];
  const targetPoints = targetWords.length * (cfg.targetWordBonus || 0);
  return {
    words: scored,
    wordTotal,
    bingo,
    bingoPoints,
    longWordPoints,
    targetPoints,
    targetWords,
    total: wordTotal + bingoPoints + longWordPoints + targetPoints,
  };
}

export function lengthCheck(word: string, cfg: GameConfig): 'short' | 'long' | null {
  if (word.length < effectiveMinLength(cfg)) return 'short';
  if (word.length > cfg.maxWordLength) return 'long';
  return null;
}
