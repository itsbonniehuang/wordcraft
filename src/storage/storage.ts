// Local saves. Everything stays on this device (localStorage). No account needed.
import type { GameState, SquareType } from '../game/types';

const memory = new Map<string, string>();
function ls(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* private mode */
  }
  return null;
}

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = ls()?.getItem(key) ?? memory.get(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown): boolean {
  const raw = JSON.stringify(value);
  try {
    const s = ls();
    if (s) s.setItem(key, raw);
    else memory.set(key, raw);
    return true;
  } catch {
    memory.set(key, raw);
    return false;
  }
}

export function remove(key: string) {
  try {
    ls()?.removeItem(key);
  } catch {
    /* ignore */
  }
  memory.delete(key);
}

// ---------- games ----------
export interface SaveSummary {
  id: string;
  updatedAt: number;
  createdAt: number;
  mode: GameState['mode'];
  names: string[];
  scores: number[];
  status: GameState['status'];
  rules: string;
}

const INDEX = 'wc.games';
const gameKey = (id: string) => `wc.game.${id}`;

export function listSaves(): SaveSummary[] {
  return readJSON<SaveSummary[]>(INDEX, []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveGame(state: GameState, rules: string) {
  writeJSON(gameKey(state.id), state);
  const list = listSaves().filter((s) => s.id !== state.id);
  list.unshift({
    id: state.id,
    updatedAt: state.updatedAt,
    createdAt: state.createdAt,
    mode: state.mode,
    names: state.players.map((p) => p.name),
    scores: state.players.map((p) => p.score),
    status: state.status,
    rules,
  });
  // keep the 20 newest games
  for (const old of list.slice(20)) remove(gameKey(old.id));
  writeJSON(INDEX, list.slice(0, 20));
}

export function loadGame(id: string): GameState | null {
  const g = readJSON<GameState | null>(gameKey(id), null);
  return g && isGameState(g) ? g : null;
}

export function deleteGame(id: string) {
  remove(gameKey(id));
  writeJSON(INDEX, listSaves().filter((s) => s.id !== id));
}

export function latestUnfinished(): SaveSummary | null {
  return listSaves().find((s) => s.status === 'playing' && loadGame(s.id)) ?? null;
}

export function isGameState(g: unknown): g is GameState {
  const s = g as GameState;
  return (
    !!s &&
    s.version === 1 &&
    typeof s.id === 'string' &&
    Array.isArray(s.board) &&
    Array.isArray(s.bag) &&
    Array.isArray(s.players) &&
    s.players.length >= 2 &&
    !!s.config &&
    s.board.length === s.config.boardSize * s.config.boardSize &&
    Array.isArray(s.layout)
  );
}

// ---------- custom boards ----------
export interface SavedBoard {
  id: string;
  name: string;
  size: number;
  squares: SquareType[];
  center: SquareType;
  updatedAt: number;
}

export function listBoards(): SavedBoard[] {
  return readJSON<SavedBoard[]>('wc.boards', []);
}
export function saveBoards(b: SavedBoard[]) {
  writeJSON('wc.boards', b);
}

export function validateBoardJSON(data: unknown): SavedBoard | string {
  const d = data as Partial<SavedBoard>;
  if (!d || typeof d !== 'object') return 'This is not a board file.';
  if (typeof d.size !== 'number' || ![9, 11, 13, 15, 17, 19].includes(d.size)) return 'The board size must be 9, 11, 13, 15, 17 or 19.';
  if (!Array.isArray(d.squares) || d.squares.length !== d.size * d.size) return 'The number of squares is wrong.';
  const ok = ['N', 'DL', 'TL', 'DW', 'TW'];
  if (!d.squares.every((s) => ok.includes(s))) return 'Some squares are not DL, TL, DW, TW or normal.';
  const center = ok.includes(d.center as string) ? (d.center as SquareType) : 'DW';
  return {
    id: 'b' + Date.now().toString(36),
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 40) : 'My Board',
    size: d.size,
    squares: d.squares as SquareType[],
    center,
    updatedAt: Date.now(),
  };
}

export function downloadFile(name: string, text: string, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}
