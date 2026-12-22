// Talks to the computer-player worker. Falls back to running on the main thread if workers are not available.
import type { Difficulty, GameState, Placement } from '../types';
import type { AiDecision } from './computer';
import { decideMove, findMoves, makeAiContext, sanitizeForPlayer, type AiContext } from './computer';

export interface HintMove {
  placements: Placement[];
  score: number;
  words: string[];
  mainWord: string;
}

let worker: Worker | null = null;
let seq = 1;
const waiting = new Map<number, (v: { decision?: AiDecision; moves?: HintMove[]; error?: string }) => void>();
let fallback: { key: string; ctx: AiContext } | null = null;
let fallbackData: { key: string; words: string[]; levels: number[]; targets: string[] } | null = null;
let initKey = '';

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const cb = waiting.get(e.data.id);
      if (cb) {
        waiting.delete(e.data.id);
        cb(e.data);
      }
    };
    worker.onerror = () => {
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

export function initComputer(key: string, words: string[], levels: number[], targets: string[]) {
  if (initKey === key) return;
  initKey = key;
  fallbackData = { key, words, levels, targets };
  const w = getWorker();
  if (w) w.postMessage({ type: 'init', key, words, levels, targets });
}

function fallbackCtx(): AiContext {
  if (!fallbackData) throw new Error('not ready');
  if (!fallback || fallback.key !== fallbackData.key)
    fallback = { key: fallbackData.key, ctx: makeAiContext(fallbackData.words, fallbackData.levels, fallbackData.targets) };
  return fallback.ctx;
}

function ask<T>(msg: Record<string, unknown>, timeoutMs: number, local: () => T, pick: (v: { decision?: AiDecision; moves?: HintMove[] }) => T): Promise<T> {
  const w = getWorker();
  if (!w) return Promise.resolve(local());
  return new Promise((resolve) => {
    const id = seq++;
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve(local());
    }, timeoutMs);
    waiting.set(id, (v) => {
      clearTimeout(timer);
      if (v.error) resolve(local());
      else resolve(pick(v));
    });
    w.postMessage({ ...msg, id, key: initKey });
  });
}

/** Asks the computer for its move. It only gets the board, its own rack and the bag size. */
export function computerMove(state: GameState, playerIdx: number, difficulty: Difficulty, timeLimit = 4000, levels?: number[]): Promise<AiDecision> {
  const view = sanitizeForPlayer(state, playerIdx);
  const seed = (state.rngState ^ (state.seq * 2654435761)) >>> 0;
  return ask(
    { type: 'move', state: view, playerIdx, difficulty, seed, timeLimit, levels },
    timeLimit + 4000,
    () => {
      try {
        return decideMove(fallbackCtx(), view, playerIdx, difficulty, seed, Math.min(timeLimit, 1500), levels);
      } catch {
        return { type: 'pass' } as AiDecision;
      }
    },
    (v) => v.decision!,
  );
}

export function findHintMoves(state: GameState, playerIdx: number): Promise<HintMove[]> {
  const view = sanitizeForPlayer(state, playerIdx);
  return ask(
    { type: 'hint', state: view, playerIdx },
    8000,
    () => {
      try {
        return findMoves(fallbackCtx(), view, playerIdx, Date.now() + 1500)
          .sort((a, b) => b.score - a.score)
          .slice(0, 60);
      } catch {
        return [];
      }
    },
    (v) => v.moves ?? [],
  );
}
