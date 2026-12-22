import fs from 'node:fs';
import path from 'node:path';
import { Dictionary, makeChecker } from '../dictionary/dictionary';
import { createGame } from '../game/engine/game';
import { presetConfig } from '../game/config';
import type { GameConfig, GameState, Placement, PlayerSetup, Tile } from '../game/types';

let dict: Dictionary | null = null;
export function loadDict(): Dictionary {
  if (!dict) dict = Dictionary.parse(fs.readFileSync(path.resolve(__dirname, '../../public/data/words.txt'), 'utf8'));
  return dict;
}

export const P2: PlayerSetup[] = [
  { name: 'Ann', color: '#c0392b', icon: 'fox', kind: 'human' },
  { name: 'Ben', color: '#2e86c1', icon: 'owl', kind: 'human' },
];

export function game(cfgPatch: Partial<GameConfig> = {}, seed = 42, preset: 'classic' | 'learning' | 'quick' = 'classic'): GameState {
  const config = { ...presetConfig(preset), ...cfgPatch };
  return createGame({ config, players: P2, mode: 'friend', first: 'p1', seed });
}

export function checker(state: GameState) {
  return makeChecker(loadDict(), state.config, null);
}

let nextId = 10000;
export function tile(letter: string, points?: number): Tile {
  if (letter === '?') return { id: nextId++, letter: '?', points: 0, blank: true };
  const std: Record<string, number> = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10 };
  return { id: nextId++, letter, points: points ?? std[letter], blank: false };
}

/** Gives the current player exactly these letters (old rack goes back to the bag so counts stay right). */
export function setRack(state: GameState, letters: string, who = state.current): Tile[] {
  const p = state.players[who];
  const want = letters.split('');
  const pool = [...p.rack, ...state.bag];
  const rack: Tile[] = [];
  for (const l of want) {
    const i = pool.findIndex((t) => (l === '?' ? t.blank : !t.blank && t.letter === l));
    if (i < 0) throw new Error('no tile ' + l);
    rack.push(pool.splice(i, 1)[0]);
  }
  p.rack = rack;
  state.bag = pool;
  return rack;
}

export const idx = (state: GameState, r: number, c: number) => r * state.config.boardSize + c;

/** Places a word from the rack: e.g. word 'CAT' at row 7 col 6 across. '?x' not supported: use blankAs. */
export function place(state: GameState, word: string, r: number, c: number, dir: 'H' | 'V', blankAs: Record<number, boolean> = {}): Placement[] {
  const rack = [...state.players[state.current].rack];
  const out: Placement[] = [];
  let k = 0;
  for (let i = 0; i < word.length; i++) {
    const rr = dir === 'H' ? r : r + i;
    const cc = dir === 'H' ? c + i : c;
    const index = idx(state, rr, cc);
    if (state.board[index]) continue;
    const l = word[i];
    const useBlank = blankAs[k];
    const ti = rack.findIndex((t) => (useBlank ? t.blank : !t.blank && t.letter === l));
    if (ti < 0) throw new Error('rack missing ' + l);
    const t = rack.splice(ti, 1)[0];
    out.push({ index, tileId: t.id, letter: l });
    k++;
  }
  return out;
}
