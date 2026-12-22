import { describe, expect, it } from 'vitest';
import { makeChecker } from '../dictionary/dictionary';
import { createGame, playWord, allTileIds } from '../game/engine/game';
import { presetConfig } from '../game/config';
import { buildLayout } from '../game/board/layouts';
import { rackOwner, needsHandoff, showAllRacks } from '../state/visibility';
import { parseWordList, checkPlayability, smartBag } from '../learning/customLists';
import { saveGame, loadGame, isGameState, validateBoardJSON } from '../storage/storage';
import { sanitizeForPlayer } from '../game/ai/computer';
import type { PlayerSetup, SquareType } from '../game/types';
import { checker, game, idx, loadDict, place, setRack } from './helpers';

describe('two players on one device (30)', () => {
  it('shows no letters during the hand-off and only the current player after it', () => {
    const g = game();
    expect(needsHandoff(g)).toBe(true);
    expect(rackOwner(g, true)).toBeNull();
    expect(rackOwner(g, false)).toBe(g.current);
    expect(showAllRacks(g)).toBe(false);
  });
  it('the teaching option can show all letters', () => {
    const g = game({ hideRacks: false });
    expect(needsHandoff(g)).toBe(false);
    expect(showAllRacks(g)).toBe(true);
  });
  it('vs computer: only the human rack is ever shown, and the computer sees no other rack or bag letters', () => {
    const players: PlayerSetup[] = [
      { name: 'You', color: '#c00', icon: 'star', kind: 'human' },
      { name: 'Ace', color: '#00c', icon: 'crown', kind: 'computer', difficulty: 'expert' },
    ];
    const g = createGame({ config: presetConfig('classic'), players, mode: 'computer', first: 'p2', seed: 7 });
    expect(rackOwner(g, false)).toBe(0);
    const view = sanitizeForPlayer(g, 1);
    expect(view.players[0].rack.every((t) => t.letter === '?' || t.letter === '')).toBe(true);
    expect(view.bag.every((t) => t.letter === '?' || t.letter === '')).toBe(true);
    expect(view.players[1].rack.map((t) => t.letter)).toEqual(g.players[1].rack.map((t) => t.letter));
  });
});

describe('save and restore (31, 32)', () => {
  it('a saved game loads back exactly: same racks, bag order, scores and random state', () => {
    const g = game();
    setRack(g, 'CATSXYZ');
    const r = playWord(g, place(g, 'CAT', 7, 6, 'H'), checker(g), g.seq);
    expect(r.ok).toBe(true);
    const s = r.state!;
    saveGame(s, 'Classic');
    const back = loadGame(s.id)!;
    expect(isGameState(back)).toBe(true);
    expect(back).toEqual(s);
    expect(back.players.map((p) => p.score)).toEqual(s.players.map((p) => p.score));
    expect(back.bag.map((t) => t.id)).toEqual(s.bag.map((t) => t.id));
    expect(back.rngState).toBe(s.rngState);
  });
  it('a restored game cannot replay the same move (no double points)', () => {
    const g = game();
    setRack(g, 'CATSXYZ');
    const pl = place(g, 'CAT', 7, 6, 'H');
    const s = playWord(g, pl, checker(g), g.seq).state!;
    saveGame(s, 'Classic');
    const back = loadGame(s.id)!;
    const again = playWord(back, pl, checker(back), g.seq);
    expect(again.ok).toBe(false);
  });
});

describe('quick clicks and turn order (38, 39)', () => {
  it('pressing Play Word twice only scores once', () => {
    const g = game();
    setRack(g, 'CATSXYZ');
    const pl = place(g, 'CAT', 7, 6, 'H');
    const first = playWord(g, pl, checker(g), g.seq);
    const second = playWord(first.state!, pl, checker(g), g.seq);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(first.state!.players[0].score).toBe(10);
  });
  it('a player cannot play during the other player’s (or computer’s) turn', () => {
    const g = game();
    const other = (g.current + 1) % 2;
    setRack(g, 'CATSXYZ', other);
    const pl = place({ ...g, current: other }, 'CAT', 7, 6, 'H');
    const r = playWord(g, pl, checker(g), g.seq, other);
    expect(r.ok).toBe(false);
    expect(r.message).toBe("It's not your turn.");
  });
  it('tile count stays the same after every move', () => {
    const g = game();
    setRack(g, 'CATSXYZ');
    const s = playWord(g, place(g, 'CAT', 7, 6, 'H'), checker(g), g.seq).state!;
    const ids = allTileIds(s);
    expect(ids.length).toBe(s.totalTiles);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('custom word lists (33)', () => {
  it('reads pasted words, removes repeats and bad words', () => {
    const r = parseWordList('APPLE\nbanana\nApple\nice cream\nmango2\nO\nGRAPE\n');
    expect(r.words.map((w) => w.word)).toEqual(['APPLE', 'BANANA', 'GRAPE']);
    expect(r.duplicates).toBe(1);
    expect(r.skipped.length).toBe(3);
  });
  it('reads CSV with meanings and JSON', () => {
    const csv = parseWordList('word,type,meaning,example,level\nbread,noun,"Food made from flour, water",I eat bread.,A1\nmilk,noun,A white drink,,A1', 'csv');
    expect(csv.words.map((w) => w.word)).toEqual(['BREAD', 'MILK']);
    expect(csv.words[0].meaning).toBe('Food made from flour, water');
    const json = parseWordList(JSON.stringify([{ word: 'tea', meaning: 'A hot drink' }, 'juice']), 'json');
    expect(json.words.map((w) => w.word)).toEqual(['TEA', 'JUICE']);
  });
  it('"Only My Words" accepts only lesson words, even ones not in the main list', () => {
    const cfg = { ...presetConfig('learning'), wordLevel: 'custom' as const, customListMode: 'only' as const };
    const ch = makeChecker(loadDict(), cfg, { words: new Set(['CAT', 'DOG', 'ZORBLE']), mode: 'only' });
    expect(ch.check('CAT').ok).toBe(true);
    expect(ch.check('ZORBLE').ok).toBe(true);
    expect(ch.check('HAT').ok).toBe(false);
  });
  it('"My Words + Easy Words" adds the A1–A2 words', () => {
    const cfg = { ...presetConfig('learning'), wordLevel: 'custom' as const, customListMode: 'plusEasy' as const };
    const ch = makeChecker(loadDict(), cfg, { words: new Set(['ZORBLE']), mode: 'plusEasy' });
    expect(ch.check('ZORBLE').ok).toBe(true);
    expect(ch.check('HAT').ok).toBe(true);
  });
  it('warns when a list is small and builds a smart bag before the game', () => {
    const p = checkPlayability(['CAT', 'DOG']);
    expect(p.warnings).toContain('This list is small. You may not have many words to play.');
    const bag = smartBag(['APPLE', 'BANANA', 'ORANGE', 'GRAPE', 'MANGO']);
    const total = Object.values(bag).reduce((a, b) => a + b, 0);
    expect(total).toBe(98);
    expect(bag.A).toBeGreaterThan(bag.Q ?? 0);
  });
});

describe('custom boards (34)', () => {
  it('a board file is checked when imported', () => {
    expect(typeof validateBoardJSON({ size: 10, squares: [] })).toBe('string');
    expect(typeof validateBoardJSON({ size: 9, squares: Array(81).fill('XX') })).toBe('string');
    const ok = validateBoardJSON({ name: 'Bonus World', size: 9, squares: Array(81).fill('N'), center: 'TW' });
    expect(typeof ok).toBe('object');
  });
  it('a game on a custom board uses its squares, and the center star is kept', () => {
    const squares: SquareType[] = Array(81).fill('N');
    squares[4 * 9 + 5] = 'TL';
    const cfg = { ...presetConfig('classic'), boardSize: 9, maxWordLength: 9, bonusStyle: 'custom' as const, customLayout: squares, centerBonus: 'TW' as const };
    const layout = buildLayout(cfg);
    expect(layout[4 * 9 + 4]).toBe('TW');
    const g = createGame({ config: cfg, players: game().players, mode: 'friend', first: 'p1', seed: 3 });
    setRack(g, 'CATSXYZ');
    const r = playWord(g, place(g, 'CAT', 4, 3, 'H'), makeChecker(loadDict(), cfg, null), g.seq);
    // C(3) + A(1, on star TW) + T(1 ×3 on TL) = 7, ×3 = 21
    expect(r.ok).toBe(true);
    expect(r.state!.players[0].score).toBe(21);
    expect(idx(g, 4, 4)).toBe(40);
  });
});
