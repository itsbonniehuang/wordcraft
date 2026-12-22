/// <reference lib="webworker" />
// Runs the computer player and hint search off the main thread.
import { decideMove, findMoves, makeAiContext, type AiContext } from './computer';
import type { Difficulty, GameState } from '../types';

export type WorkerRequest =
  | { type: 'init'; key: string; words: string[]; levels: number[]; targets: string[] }
  | { type: 'move'; id: number; key: string; state: GameState; playerIdx: number; difficulty: Difficulty; seed: number; timeLimit: number; levels?: number[] }
  | { type: 'hint'; id: number; key: string; state: GameState; playerIdx: number };

const contexts = new Map<string, AiContext>();

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      if (!contexts.has(msg.key)) {
        if (contexts.size > 2) contexts.delete(contexts.keys().next().value!);
        contexts.set(msg.key, makeAiContext(msg.words, msg.levels, msg.targets));
      }
      return;
    }
    const ctx = contexts.get(msg.key);
    if (!ctx) {
      postMessage({ id: msg.id, error: 'not ready' });
      return;
    }
    if (msg.type === 'move') {
      const decision = decideMove(ctx, msg.state, msg.playerIdx, msg.difficulty, msg.seed, msg.timeLimit, msg.levels);
      postMessage({ id: msg.id, decision });
    } else if (msg.type === 'hint') {
      const moves = findMoves(ctx, msg.state, msg.playerIdx, Date.now() + 3000)
        .sort((a, b) => b.score - a.score)
        .slice(0, 60)
        .map((m) => ({ placements: m.placements, score: m.score, words: m.words, mainWord: m.mainWord }));
      postMessage({ id: msg.id, moves });
    }
  } catch (err) {
    postMessage({ id: (msg as { id?: number }).id, error: String(err) });
  }
};
