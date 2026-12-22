import { describe, expect, it } from 'vitest';
import { checker, game, idx, loadDict, place, setRack } from './helpers';
import { allTileIds, endByTime, evaluateMove, exchange, pass, playWord, tileCount, timeout, useHint } from '../game/engine/game';
import { scoreMove } from '../game/rules/validate';
import { draw } from '../game/tiles/bag';
import { makeChecker } from '../dictionary/dictionary';
import type { FormedWord, GameState, SquareType } from '../game/types';
import { presetConfig, validateConfig, isCustomRules } from '../game/config';
import { buildLayout, centerIndex } from '../game/board/layouts';
import { Rng } from '../game/rng';

/** Puts a word straight on the board (tiles come from the bag, so tile counts stay right). */
function putWord(s: GameState, word: string, r: number, c: number, dir: 'H' | 'V') {
  for (let i = 0; i < word.length; i++) {
    const index = idx(s, dir === 'H' ? r : r + i, dir === 'H' ? c + i : c);
    if (s.board[index]) continue;
    const ti = s.bag.findIndex((t) => !t.blank && t.letter === word[i]);
    const [tile] = s.bag.splice(ti, 1);
    s.board[index] = { tile, letter: word[i], player: 0, seq: -1 };
  }
}

function firstCat(): GameState {
  const s = game();
  setRack(s, 'CATSDOG');
  const r = playWord(s, place(s, 'CAT', 7, 6, 'H'), checker(s), s.seq);
  expect(r.ok).toBe(true);
  return r.state!;
}

describe('placement rules', () => {
  it('1. first word must touch the star', () => {
    const s = game();
    setRack(s, 'CATSDOG');
    const r = playWord(s, place(s, 'CAT', 6, 6, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Your first word must touch the star.');
  });

  it('Example 1: CAT on the star scores 10', () => {
    const s = game();
    setRack(s, 'CATSDOG');
    const r = playWord(s, place(s, 'CAT', 7, 6, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    expect(r.detail!.total).toBe(10);
    expect(r.state!.players[0].score).toBe(10);
  });

  it('2. no diagonal words', () => {
    const s = game();
    const rack = setRack(s, 'CATSDOG');
    const r = evaluateMove(s, 0, [
      { index: idx(s, 7, 7), tileId: rack[0].id, letter: 'C' },
      { index: idx(s, 8, 8), tileId: rack[1].id, letter: 'A' },
    ], checker(s));
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Put your letters in one line.');
  });

  it('3. no words that do not connect', () => {
    const s = firstCat();
    setRack(s, 'DOGSEAT');
    const r = playWord(s, place(s, 'DOG', 0, 0, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Connect your word to another word.');
  });

  it('4. no spaces inside a word', () => {
    const s = firstCat();
    const rack = setRack(s, 'DOGSEAT');
    const r = evaluateMove(s, s.current, [
      { index: idx(s, 8, 6), tileId: rack[1].id, letter: 'O' },
      { index: idx(s, 10, 6), tileId: rack[0].id, letter: 'D' },
    ], checker(s));
    expect(r.message).toBe("Don't leave spaces in your word.");
  });

  it('5. can use letters already on the board inside a new word', () => {
    const s = firstCat();
    setRack(s, 'OBSEDRN');
    // B (6,7) + A (7,7 on board) + N (8,7) = BAN, going down through the A
    const r = playWord(s, place(s, 'BAN', 6, 7, 'V'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    expect(r.detail!.words.map((w) => w.word)).toEqual(['BAN']);
    // B=3 A=1 N=1. The star was used last turn, so no bonus now.
    expect(r.detail!.total).toBe(5);
  });

  it('6. Example 2: CAT + S = CATS scores the whole word', () => {
    const s = firstCat();
    setRack(s, 'SODGERN');
    const r = playWord(s, place(s, 'CATS', 7, 6, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    expect(r.detail!.words[0].word).toBe('CATS');
    expect(r.detail!.total).toBe(6); // 14. the center DW is not used again
  });

  it('7/15. one letter can make two words, and all are scored', () => {
    const s = firstCat();
    putWord(s, 'ON', 8, 9, 'V');
    setRack(s, 'SDGERNA');
    const r = playWord(s, place(s, 'S', 7, 9, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    const words = r.detail!.words.map((w) => w.word).sort();
    expect(words).toEqual(['CATS', 'SON']);
    expect(r.detail!.total).toBe(6 + 3);
  });

  it('8. every new word must be real, and bad words are listed', () => {
    const s = firstCat();
    setRack(s, 'XQDGERN');
    const r = playWord(s, place(s, 'CATX', 7, 6, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(false);
    expect(r.invalid![0].word).toBe('CATX');
    expect(r.invalid![0].cells.length).toBe(4);
    expect(r.message).toContain('not in our word list');
    // nothing changed
    expect(s.players[s.current].rack.length).toBe(7);
  });

  it('cannot put a letter on a used square', () => {
    const s = firstCat();
    const rack = setRack(s, 'SODGERN');
    const r = evaluateMove(s, s.current, [{ index: idx(s, 7, 7), tileId: rack[0].id, letter: 'S' }], checker(s));
    expect(r.message).toBe('There is already a letter here.');
  });

  it('word level is checked', () => {
    const s = game({ wordLevel: 'A1-A2' });
    setRack(s, 'QIDEERN');
    // QI is a real word in the big list but not an easy word
    const r = playWord(s, place(s, 'QI', 7, 7, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(false);
    expect(r.message).toBe('QI is not in your word level.');
  });

  it('plural words can be turned off (uses word tags, not the letter S)', () => {
    const s = game({ allowPlural: false });
    setRack(s, 'BOYSUXE');
    const bad = evaluateMove(s, 0, place(s, 'BOYS', 7, 6, 'H'), checker(s));
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('plural');
    const ok = evaluateMove(s, 0, place(s, 'BUS', 7, 6, 'H'), checker(s));
    expect(ok.ok).toBe(true); // BUS ends in S but is not a plural
  });

  it('past tense can be turned off (irregular too)', () => {
    const s = game({ allowPast: false });
    setRack(s, 'WENTRAN');
    expect(evaluateMove(s, 0, place(s, 'WENT', 7, 5, 'H'), checker(s)).message).toContain('past tense');
  });
});

function cell(letter: string, points: number, square: SquareType, isNew = true, blank = false) {
  return { index: 0, letter, points: blank ? 0 : points, isNew, square, blank };
}
function word(cells: ReturnType<typeof cell>[]): FormedWord {
  return { word: cells.map((c) => c.letter).join(''), cells, score: 0, letterBonus: false, wordMultiplier: 1, main: true };
}

describe('scoring', () => {
  const cfg = presetConfig('classic');
  it('9. Double Letter', () => {
    expect(scoreMove([word([cell('C', 3, 'DL'), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(8);
  });
  it('10. Triple Letter', () => {
    expect(scoreMove([word([cell('C', 3, 'TL'), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(11);
  });
  it('11. Double Word', () => {
    expect(scoreMove([word([cell('C', 3, 'DW'), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(10);
  });
  it('12. Triple Word', () => {
    expect(scoreMove([word([cell('C', 3, 'TW'), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(15);
  });
  it('13. many bonus squares: DW+DW = x4, DW+TW = x6, letter bonus first', () => {
    expect(scoreMove([word([cell('C', 3, 'DW'), cell('A', 1, 'N'), cell('T', 1, 'DW')])], 3, cfg).total).toBe(20);
    expect(scoreMove([word([cell('C', 3, 'DW'), cell('A', 1, 'N'), cell('T', 1, 'TW')])], 3, cfg).total).toBe(30);
    expect(scoreMove([word([cell('C', 3, 'DL'), cell('A', 1, 'N'), cell('T', 1, 'DW')])], 3, cfg).total).toBe(16);
  });
  it('14. bonus squares under old letters do not count again', () => {
    expect(scoreMove([word([cell('C', 3, 'TW', false), cell('A', 1, 'DL', false), cell('T', 1, 'N')])], 1, cfg).total).toBe(5);
  });
  it('16. a blank is always 0, even on a letter bonus', () => {
    expect(scoreMove([word([cell('C', 3, 'TL', true, true), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(2);
  });
  it('17. a blank still makes a word bonus work', () => {
    expect(scoreMove([word([cell('C', 3, 'TW', true, true), cell('A', 1, 'N'), cell('T', 1, 'N')])], 3, cfg).total).toBe(6);
  });
  it('18. Bingo gives +50 for using all 7 letters', () => {
    const s = game();
    setRack(s, 'PLAYERS');
    const r = playWord(s, place(s, 'PLAYERS', 7, 1, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    // P3 L1 A1x2(DL) Y4 E1 R1 S1 = 13, x2 (star) = 26, + 50
    expect(r.detail!.bingo).toBe(true);
    expect(r.detail!.total).toBe(76);
    expect(r.state!.players[0].bonusPoints).toBe(50);
  });
  it('custom multipliers and long word bonus (only the best matching bonus)', () => {
    const c = { ...cfg, multipliers: { DL: 2, TL: 3, DW: 3, TW: 4 }, longWordBonus: { enabled: true, table: { 5: 5, 6: 10, 7: 15 } } };
    const w = word([cell('H', 4, 'DW'), cell('O', 1, 'N'), cell('U', 1, 'N'), cell('S', 1, 'N'), cell('E', 1, 'N'), cell('S', 1, 'N')]);
    const d = scoreMove([w], 6, c);
    expect(d.wordTotal).toBe(27);
    expect(d.longWordPoints).toBe(10);
  });
  it('real cross-word with a new bonus square counts for both words', () => {
    // A new letter on a DL that makes two words gets the DL in both.
    const a = word([cell('A', 1, 'N', false), cell('X', 8, 'DL')]);
    const b = { ...word([cell('X', 8, 'DL'), cell('I', 1, 'N', false)]), main: false };
    expect(scoreMove([a, b], 1, cfg).total).toBe(17 + 17);
  });
});

describe('turns and the bag', () => {
  it('19. exchange: same number of letters, turn ends, no points, cannot get same tiles back', () => {
    const s = game();
    const before = s.players[0].rack.map((t) => t.id);
    const give = before.slice(0, 3);
    const r = exchange(s, give, s.seq);
    expect(r.ok).toBe(true);
    const after = r.state!.players[0].rack.map((t) => t.id);
    expect(after.length).toBe(7);
    for (const g of give) expect(after).not.toContain(g);
    expect(r.state!.bag.length).toBe(s.bag.length);
    expect(r.state!.current).toBe(1);
    expect(r.state!.players[0].score).toBe(0);
    expect(r.state!.history[0].type).toBe('exchange');
  });

  it('exchange needs at least 7 letters in the bag', () => {
    const s = game();
    s.bag = s.bag.slice(0, 6);
    s.totalTiles = tileCount(s);
    const r = exchange(s, [s.players[0].rack[0].id], s.seq);
    expect(r.ok).toBe(false);
    expect(r.message).toBe('There are not enough letters to change.');
  });

  it('20/21. bag has 100 tiles, every tile is unique', () => {
    const s = game();
    expect(s.totalTiles).toBe(100);
    expect(tileCount(s)).toBe(100);
    const ids = allTileIds(s);
    expect(new Set(ids).size).toBe(100);
    expect(s.bag.filter((t) => t.blank).length + s.players.flatMap((p) => p.rack).filter((t) => t.blank).length).toBe(2);
    expect(s.bag.filter((t) => t.letter === 'E').length + s.players.flatMap((p) => p.rack).filter((t) => t.letter === 'E').length).toBe(12);
  });

  it('bag is shuffled differently for different seeds, and the same for the same seed', () => {
    const a = game({}, 1).bag.map((t) => t.letter).join('');
    const b = game({}, 2).bag.map((t) => t.letter).join('');
    const c = game({}, 1).bag.map((t) => t.letter).join('');
    expect(a).not.toBe(b);
    expect(a).toBe(c);
  });

  it('22. an empty bag never makes new tiles', () => {
    const bag = game().bag;
    bag.length = 0;
    expect(draw(bag, 5)).toEqual([]);
  });

  it('23. skip turn gives no points and moves to the next player', () => {
    const s = game();
    const r = pass(s, s.seq);
    expect(r.ok).toBe(true);
    expect(r.state!.current).toBe(1);
    expect(r.state!.zeroStreak).toBe(1);
    expect(r.state!.history[0].type).toBe('pass');
  });

  it('24/25. six zero-point turns end the game; each player loses their own letters', () => {
    let s = game();
    const left = s.players.map((p) => p.rack.reduce((a, t) => a + t.points, 0));
    for (let i = 0; i < 6; i++) s = pass(s, s.seq).state!;
    expect(s.status).toBe('over');
    expect(s.result!.reason).toBe('zero');
    expect(s.players[0].score).toBe(-left[0]);
    expect(s.players[1].score).toBe(-left[1]);
  });

  it('25. going out with an empty bag wins the other rack points', () => {
    let s = firstCat(); // Ann 10, now Ben's turn
    s.bag = [];
    setRackFromNothing(s, 1, ['S']);
    setRackFromNothing(s, 0, ['Q', 'Z']);
    s.totalTiles = tileCount(s);
    const r = playWord(s, place(s, 'CATS', 7, 6, 'H'), checker(s), s.seq);
    expect(r.ok).toBe(true);
    s = r.state!;
    expect(s.status).toBe('over');
    expect(s.result!.reason).toBe('out');
    expect(s.players[1].score).toBe(6 + 20);
    expect(s.players[0].score).toBe(10 - 20);
    expect(s.result!.winners).toEqual([1]);
  });

  it('26. same score = tie, no other tie-break', () => {
    let s = game();
    s.players[0].rack = [];
    s.players[1].rack = [];
    s.bag = [];
    for (let i = 0; i < 6; i++) s = pass(s, s.seq).state!;
    expect(s.result!.winners).toEqual([0, 1]);
  });

  it('38. pressing Play Word twice does not score twice', () => {
    const s = game();
    setRack(s, 'CATSDOG');
    const pl = place(s, 'CAT', 7, 6, 'H');
    const r1 = playWord(s, pl, checker(s), s.seq);
    const r2 = playWord(r1.state!, pl, checker(s), s.seq);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(false);
    expect(r2.state).toBeUndefined();
    expect(r1.state!.players[0].score).toBe(10);
  });

  it('39. cannot play for a player whose turn it is not', () => {
    const s = game();
    setRack(s, 'CATSDOG', 1);
    const pl = place({ ...s, current: 1 }, 'CAT', 7, 6, 'H');
    const r = playWord(s, pl, checker(s), s.seq, 1);
    expect(r.ok).toBe(false);
  });

  it('35. time up: invalid word is taken back and the turn is skipped', () => {
    const s = game({ turnTime: 30, timeoutAction: 'playIfValid' });
    setRack(s, 'CATSDOG');
    const bad = place(s, 'CAT', 0, 0, 'H');
    const r = timeout(s, bad, checker(s), s.seq);
    expect(r.state!.history[0].type).toBe('timeout');
    expect(r.state!.players[0].rack.length).toBe(7);
    expect(r.state!.board.every((b) => !b)).toBe(true);
    const good = place(s, 'CAT', 7, 6, 'H');
    const r2 = timeout(s, good, checker(s), s.seq);
    expect(r2.state!.history[0].type).toBe('play');
    const s3 = game({ turnTime: 30, timeoutAction: 'skip' });
    setRack(s3, 'CATSDOG');
    expect(timeout(s3, place(s3, 'CAT', 7, 6, 'H'), checker(s3), s3.seq).state!.history[0].type).toBe('timeout');
  });

  it('game time ending', () => {
    const s = endByTime(game({ gameTime: 600 }));
    expect(s.status).toBe('over');
    expect(s.result!.reason).toBe('time');
  });

  it('goal: first to a score, and number of turns', () => {
    const s = game({ goalScore: 10 });
    setRack(s, 'CATSDOG');
    const r = playWord(s, place(s, 'CAT', 7, 6, 'H'), checker(s), s.seq);
    expect(r.state!.status).toBe('over');
    expect(r.state!.result!.reason).toBe('score');
    let t = game({ goalTurns: 2, classicEnding: false });
    for (let i = 0; i < 3; i++) t = pass(t, t.seq).state!;
    expect(t.status).toBe('playing');
    t = pass(t, t.seq).state!;
    expect(t.status).toBe('over');
    expect(t.result!.reason).toBe('turns');
  });

  it('hints: limits per game and penalty', () => {
    let s = game({ hintMode: 'perGame', hintLimit: 1, hintPenalty: 2 });
    s = useHint(s)!;
    expect(s.players[0].score).toBe(-2);
    expect(s.hintLevel).toBe(1);
    s = useHint(s)!; // next level of the same hint is free
    expect(s.hintLevel).toBe(2);
    expect(s.players[0].hintsUsed).toBe(1);
    s = pass(s, s.seq).state!;
    s = pass(s, s.seq).state!;
    expect(useHint(s)).toBeNull();
    expect(useHint(game({ hintMode: 'none' }))).toBeNull();
  });
});

function setRackFromNothing(s: GameState, who: number, letters: string[]) {
  const std: Record<string, number> = { Q: 10, Z: 10, S: 1 };
  s.players[who].rack = letters.map((l, i) => ({ id: 5000 + who * 10 + i, letter: l, points: std[l], blank: false }));
}

describe('config and boards', () => {
  it('every board size has a center star with DW and a symmetric layout', () => {
    for (const size of [9, 11, 13, 15, 17, 19]) {
      const cfg = { ...presetConfig('classic'), boardSize: size, maxWordLength: size };
      const l = buildLayout(cfg);
      expect(l.length).toBe(size * size);
      expect(l[centerIndex(size)]).toBe('DW');
      for (let r = 0; r < size; r++)
        for (let c = 0; c < size; c++) {
          expect(l[r * size + c]).toBe(l[(size - 1 - r) * size + c]);
          expect(l[r * size + c]).toBe(l[r * size + (size - 1 - c)]);
        }
      expect(l.filter((t) => t === 'TW').length).toBeGreaterThan(3);
      expect(validateConfig(cfg)).toEqual([]);
    }
  });

  it('15x15 standard board has the usual number of bonus squares', () => {
    const l = buildLayout(presetConfig('classic'));
    const n = (t: SquareType) => l.filter((x) => x === t).length;
    expect([n('TW'), n('DW'), n('TL'), n('DL')]).toEqual([8, 17, 12, 24]);
  });

  it('presets are valid; changes show as Custom Rules', () => {
    for (const p of ['classic', 'learning', 'quick'] as const) {
      expect(validateConfig(presetConfig(p))).toEqual([]);
      expect(isCustomRules(presetConfig(p))).toBe(false);
    }
    expect(isCustomRules({ ...presetConfig('classic'), bingoPoints: 40 })).toBe(true);
    expect(isCustomRules({ ...presetConfig('classic'), hideRacks: false })).toBe(false);
  });

  it('bad letter bag settings are found', () => {
    const cfg = presetConfig('classic');
    const counts = Object.fromEntries(Object.keys(cfg.letterCounts).map((k) => [k, 0]));
    expect(validateConfig({ ...cfg, letterCounts: counts }).length).toBeGreaterThan(0);
  });

  it('34. a custom board works in a game', () => {
    const layout = new Array(225).fill('N') as SquareType[];
    layout[idx(game(), 7, 6)] = 'TW';
    const s = game({ bonusStyle: 'custom', customLayout: layout });
    setRack(s, 'CATSDOG');
    const r = playWord(s, place(s, 'CAT', 7, 6, 'H'), checker(s), s.seq);
    // C on TW, A on center DW: 5 x 3 x 2
    expect(r.detail!.total).toBe(30);
  });

  it('Quick Game uses an 11x11 board and a smaller bag', () => {
    const s = game({}, 7, 'quick');
    expect(s.config.boardSize).toBe(11);
    expect(s.totalTiles).toBe(60);
    expect(tileCount(s)).toBe(60);
  });

  it('More Vowels and Remove Hard Letters change the bag only at the start', () => {
    const s = game({ removeHardLetters: true, moreVowels: true });
    const all = [...s.bag, ...s.players.flatMap((p) => p.rack)];
    expect(all.some((t) => ['Q', 'X', 'Z', 'J'].includes(t.letter))).toBe(false);
    expect(all.filter((t) => t.letter === 'A').length).toBe(12);
  });
});

describe('saving', () => {
  it('32. a saved game loads with the same racks, bag and turn', () => {
    const s = firstCat();
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    expect(back).toEqual(s);
    setRack(back, 'SODGERN');
    const r = playWord(back, place(back, 'CATS', 7, 6, 'H'), checker(back), back.seq);
    expect(r.ok).toBe(true);
  });

  it('exchange after reload gives the same result (random state is saved)', () => {
    const s = game({}, 99);
    const a = exchange(s, [s.players[0].rack[0].id], s.seq).state!;
    const copy = JSON.parse(JSON.stringify(s));
    const b = exchange(copy, [copy.players[0].rack[0].id], copy.seq).state!;
    expect(a.players[0].rack).toEqual(b.players[0].rack);
  });
});

describe('dictionary', () => {
  it('has a real word list', () => {
    const d = loadDict();
    expect(d.size).toBeGreaterThan(100000);
    for (const w of ['CAT', 'HOUSE', 'APPLE', 'QUIZ', 'RUNNING', 'WENT']) expect(d.get(w)).toBeTruthy();
    for (const w of ['XQZ', 'A', 'LONDON']) expect(d.get(w)).toBeFalsy();
  });
  it('no single letters, no proper names, no apostrophes', () => {
    const d = loadDict();
    for (const w of d.entries.keys()) {
      expect(w.length).toBeGreaterThan(1);
      expect(/^[A-Z]+$/.test(w)).toBe(true);
    }
  });
  it('custom only mode', () => {
    const s = game({ wordLevel: 'custom', customListId: 'x' });
    const c = makeChecker(loadDict(), s.config, { words: new Set(['CAT', 'ZEBRA']), mode: 'only' });
    expect(c.check('CAT').ok).toBe(true);
    expect(c.check('DOG').ok).toBe(false);
  });
  it('bonus words mode gives extra points', () => {
    const s = game({ wordLevel: 'A1-A2', customListId: 'x', targetWordBonus: 10 });
    const c = makeChecker(loadDict(), s.config, { words: new Set(['CAT']), mode: 'bonus' });
    setRack(s, 'CATSDOG');
    const r = playWord(s, place(s, 'CAT', 7, 6, 'H'), c, s.seq);
    expect(r.detail!.targetPoints).toBe(10);
    expect(r.detail!.total).toBe(20);
  });
});

describe('random', () => {
  it('seeded rng is repeatable', () => {
    const a = new Rng(5);
    const b = new Rng(5);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });
});
