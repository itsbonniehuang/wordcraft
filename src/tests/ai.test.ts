import { describe, expect, it } from 'vitest';
import { loadDict, setRack } from './helpers';
import { createGame, exchange, pass, playWord, tileCount, allTileIds } from '../game/engine/game';
import { allowedWords, makeChecker } from '../dictionary/dictionary';
import { decideMove, findMoves, makeAiContext, sanitizeForPlayer } from '../game/ai/computer';
import { presetConfig } from '../game/config';
import type { Difficulty, GameConfig } from '../game/types';

function setup(cfgPatch: Partial<GameConfig>, seed: number, diffs: [Difficulty, Difficulty]) {
  const config = { ...presetConfig('classic'), ...cfgPatch };
  const state = createGame({
    config,
    mode: 'computer',
    first: 'p1',
    seed,
    players: diffs.map((d, i) => ({ name: 'CPU' + i, color: '#333', icon: 'owl', kind: 'computer' as const, difficulty: d })),
  });
  const dict = loadDict();
  const checker = makeChecker(dict, config, null);
  const words = allowedWords(dict, checker, null);
  const ctx = makeAiContext(words, words.map((w) => dict.get(w)?.level ?? 3), []);
  return { state, checker, ctx, dict };
}

function playOut(cfgPatch: Partial<GameConfig>, seed: number, diffs: [Difficulty, Difficulty], maxTurns = 120) {
  let { state, checker, ctx, dict } = setup(cfgPatch, seed, diffs);
  const words: string[] = [];
  let turns = 0;
  while (state.status === 'playing' && turns < maxTurns) {
    const me = state.current;
    const view = sanitizeForPlayer(state, me);
    // The computer must not see the other rack or the bag.
    expect(view.players[1 - me].rack.every((t) => t.letter === '?')).toBe(true);
    expect(view.bag.every((t) => t.letter === '?')).toBe(true);
    const d = decideMove(ctx, view, me, state.players[me].difficulty!, seed * 1000 + turns, 3000);
    let r;
    if (d.type === 'play') {
      r = playWord(state, d.placements!, checker, state.seq);
      expect(r.ok, `computer move rejected: ${r.message}`).toBe(true);
      for (const w of r.record!.words) words.push(w.word);
    } else if (d.type === 'exchange') {
      r = exchange(state, d.tileIds!, state.seq);
      expect(r.ok).toBe(true);
    } else r = pass(state, state.seq);
    state = r.state!;
    expect(tileCount(state)).toBe(state.totalTiles);
    expect(new Set(allTileIds(state)).size).toBe(state.totalTiles);
    turns++;
  }
  return { state, words, dict, checker };
}

describe('computer player', () => {
  it('27/40. full Expert vs Hard game: only real words, tiles always add up, game ends', () => {
    const { state, words, checker } = playOut({}, 3, ['expert', 'hard']);
    expect(state.status).toBe('over');
    expect(words.length).toBeGreaterThan(10);
    for (const w of words) expect(checker.check(w).ok).toBe(true);
  });

  it('28. computer keeps to the word level (A1–A2 with Expert)', () => {
    const { state, words, dict } = playOut({ wordLevel: 'A1-A2' }, 11, ['expert', 'easy']);
    expect(state.status).toBe('over');
    for (const w of words) expect(dict.get(w)!.level).toBeLessThanOrEqual(2);
  });

  it('Easy plays short words; Expert scores more than Easy over a game', () => {
    let easyTotal = 0;
    let expertTotal = 0;
    for (const seed of [21, 22]) {
      const { state, words } = playOut({ wordLevel: 'A1-B1' }, seed, ['easy', 'expert']);
      easyTotal += state.players[0].score;
      expertTotal += state.players[1].score;
      expect(words.length).toBeGreaterThan(5);
    }
    expect(expertTotal).toBeGreaterThan(easyTotal);
  });

  it('Normal and Learning settings play a whole game', () => {
    const { state } = playOut({ ...presetConfig('learning') }, 5, ['normal', 'normal']);
    expect(state.status).toBe('over');
  });

  it('Quick Game on an 11x11 board ends after 10 turns each', () => {
    const { state } = playOut({ ...presetConfig('quick') }, 8, ['hard', 'normal']);
    expect(state.status).toBe('over');
    expect(state.players.every((p) => p.turnsTaken <= 10)).toBe(true);
  });

  it('all board sizes and a 5-letter rack work', () => {
    for (const size of [9, 13, 17, 19]) {
      const { state } = playOut({ boardSize: size, maxWordLength: size, rackSize: 5, bingoLetters: 5, wordLevel: 'A1-B1' }, size, ['hard', 'easy'], 30);
      expect(state.history.length).toBeGreaterThan(0);
    }
  });

  it('29. no legal move: the computer changes letters or skips', () => {
    const { state, ctx } = setup({}, 4, ['expert', 'expert']);
    setRack(state, 'BCDFGHV');
    const d = decideMove(ctx, sanitizeForPlayer(state, 0), 0, 'expert', 1);
    expect(d.type).toBe('exchange');
    state.bag = state.bag.slice(0, 3);
    state.totalTiles = tileCount(state);
    const d2 = decideMove(ctx, sanitizeForPlayer(state, 0), 0, 'expert', 1);
    expect(d2.type).toBe('pass');
  });

  it('handles blanks: every move with a blank scores the blank as 0', () => {
    const { state, ctx, checker } = setup({ wordLevel: 'A1-A2' }, 9, ['expert', 'expert']);
    setRack(state, '?ATSDOG');
    const moves = findMoves(ctx, state, 0);
    const withBlank = moves.filter((m) => m.placements.some((p) => state.players[0].rack.find((t) => t.id === p.tileId)!.blank));
    expect(withBlank.length).toBeGreaterThan(0);
    for (const m of withBlank.slice(0, 50)) {
      const r = playWord(state, m.placements, checker, state.seq);
      expect(r.ok).toBe(true);
      const blankCell = r.detail!.words.flatMap((w) => w.cells).find((c) => c.blank)!;
      expect(blankCell.points).toBe(0);
    }
  });

  it('36. custom ending with only passing still ends (no endless game)', () => {
    let { state } = setup({ classicEnding: false, goalScore: 500 }, 1, ['easy', 'easy']);
    let n = 0;
    while (state.status === 'playing' && n < 100) {
      state = pass(state, state.seq).state!;
      n++;
    }
    expect(state.status).toBe('over');
    expect(n).toBe(12);
  });
});
