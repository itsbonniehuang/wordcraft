import type { GameConfig, LetterMap, PresetId } from './types';
import { LETTERS } from './types';

const mk = (s: string): LetterMap => {
  const m: LetterMap = {};
  for (const part of s.trim().split(/\s+/)) {
    const [k, v] = part.split(':');
    m[k] = Number(v);
  }
  return m;
};

export const STANDARD_POINTS = mk(
  'A:1 B:3 C:3 D:2 E:1 F:4 G:2 H:4 I:1 J:8 K:5 L:1 M:3 N:1 O:1 P:3 Q:10 R:1 S:1 T:1 U:1 V:4 W:4 X:8 Y:4 Z:10',
);
export const STANDARD_COUNTS = mk(
  'A:9 B:2 C:2 D:4 E:12 F:2 G:3 H:2 I:9 J:1 K:1 L:4 M:2 N:6 O:8 P:2 Q:1 R:6 S:4 T:6 U:4 V:2 W:2 X:1 Y:2 Z:1',
);
export const EASY_POINTS = mk(
  'A:1 B:2 C:2 D:2 E:1 F:3 G:2 H:3 I:1 J:5 K:4 L:1 M:2 N:1 O:1 P:2 Q:6 R:1 S:1 T:1 U:1 V:3 W:3 X:5 Y:3 Z:6',
);
export const EASY_COUNTS = mk(
  'A:10 B:2 C:2 D:4 E:12 F:2 G:3 H:3 I:9 J:0 K:1 L:5 M:2 N:6 O:9 P:2 Q:0 R:6 S:5 T:6 U:4 V:1 W:2 X:0 Y:2 Z:0',
);
export const QUICK_COUNTS = mk(
  'A:5 B:1 C:2 D:2 E:7 F:1 G:1 H:2 I:5 J:1 K:1 L:2 M:1 N:4 O:5 P:1 Q:0 R:4 S:3 T:4 U:2 V:1 W:1 X:1 Y:1 Z:1',
);

export const VOWELS = ['A', 'E', 'I', 'O', 'U'];
export const HARD_LETTERS = ['Q', 'X', 'Z', 'J'];

const BASE: GameConfig = {
  preset: 'classic',
  boardSize: 15,
  bonusStyle: 'standard',
  customLayout: null,
  customLayoutName: '',
  centerBonus: 'DW',
  rackSize: 7,
  blanks: 2,
  pointStyle: 'standard',
  bagStyle: 'standard',
  letterPoints: { ...STANDARD_POINTS },
  letterCounts: { ...STANDARD_COUNTS },
  moreVowels: false,
  removeHardLetters: false,
  minWordLength: 2,
  maxWordLength: 15,
  wordLevel: 'all',
  allowPlural: true,
  allowVerbForms: true,
  allowPast: true,
  allowShortWords: true,
  allowCustomWords: false,
  customListId: null,
  customListMode: 'plusEasy',
  targetWordBonus: 10,
  bingoEnabled: true,
  bingoPoints: 50,
  bingoLetters: 7,
  multipliers: { DL: 2, TL: 3, DW: 2, TW: 3 },
  hintPenalty: 0,
  lettersLeftPenalty: true,
  longWordBonus: { enabled: false, table: { 5: 5, 6: 10, 7: 15 } },
  invalidWordPenalty: 0,
  turnTime: 0,
  gameTime: 0,
  timeoutAction: 'skip',
  pauseTimerOnRules: true,
  classicEnding: true,
  goalScore: 0,
  goalTurns: 0,
  zeroTurnLimit: 6,
  hintMode: 'none',
  hintLimit: 0,
  hintAllowShowWord: true,
  hintAllowMeaning: true,
  hintsAffectStats: true,
  exchangeMinBag: 7,
  hideRacks: true,
};

export const PRESETS: Record<PresetId, GameConfig> = {
  classic: clone(BASE),
  learning: {
    ...clone(BASE),
    preset: 'learning',
    wordLevel: 'A1-A2',
    bagStyle: 'easy',
    letterCounts: { ...EASY_COUNTS },
    hintMode: 'unlimited',
    hintLimit: 0,
  },
  quick: {
    ...clone(BASE),
    preset: 'quick',
    boardSize: 11,
    maxWordLength: 11,
    bagStyle: 'quick',
    letterCounts: { ...QUICK_COUNTS },
    blanks: 1,
    wordLevel: 'A1-B1',
    goalTurns: 10,
    turnTime: 60,
    hintMode: 'perGame',
    hintLimit: 3,
    zeroTurnLimit: 6,
  },
};

export const PRESET_INFO: Record<PresetId, { name: string; text: string }> = {
  classic: { name: 'Classic', text: 'The full board game. Big board, all words, no hints.' },
  learning: { name: 'Learning', text: 'Easy words, hints and word meanings. No time limit.' },
  quick: { name: 'Quick Game', text: 'Small board, 10 turns each, 60 seconds a turn.' },
};

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

export function presetConfig(id: PresetId): GameConfig {
  return clone(PRESETS[id]);
}

// Settings that do not change the rules of the game.
const NON_RULE_KEYS: (keyof GameConfig)[] = ['preset', 'hideRacks', 'pauseTimerOnRules', 'customLayoutName'];

export function isCustomRules(cfg: GameConfig): boolean {
  const base = PRESETS[cfg.preset];
  for (const k of Object.keys(base) as (keyof GameConfig)[]) {
    if (NON_RULE_KEYS.includes(k)) continue;
    if (JSON.stringify(base[k]) !== JSON.stringify(cfg[k])) return true;
  }
  return false;
}

export function rulesName(cfg: GameConfig): string {
  return isCustomRules(cfg) ? 'Custom Rules' : PRESET_INFO[cfg.preset].name;
}

/** Letter counts actually used to fill the bag (after More Vowels / Remove Hard Letters). */
export function effectiveCounts(cfg: GameConfig): LetterMap {
  const out: LetterMap = {};
  for (const l of LETTERS) {
    let n = Math.max(0, Math.floor(cfg.letterCounts[l] ?? 0));
    if (cfg.moreVowels && VOWELS.includes(l)) n = Math.ceil(n * 1.3);
    if (cfg.removeHardLetters && HARD_LETTERS.includes(l)) n = 0;
    out[l] = n;
  }
  out['?'] = Math.max(0, Math.floor(cfg.blanks));
  return out;
}

export function totalTiles(cfg: GameConfig): number {
  return Object.values(effectiveCounts(cfg)).reduce((a, b) => a + b, 0);
}

export function applyPointStyle(cfg: GameConfig, style: GameConfig['pointStyle']): GameConfig {
  const c = { ...cfg, pointStyle: style };
  if (style === 'standard') c.letterPoints = { ...STANDARD_POINTS };
  if (style === 'easy') c.letterPoints = { ...EASY_POINTS };
  return c;
}

export function applyBagStyle(cfg: GameConfig, style: GameConfig['bagStyle']): GameConfig {
  const c = { ...cfg, bagStyle: style };
  if (style === 'standard') c.letterCounts = { ...STANDARD_COUNTS };
  if (style === 'easy') c.letterCounts = { ...EASY_COUNTS };
  if (style === 'quick') c.letterCounts = { ...QUICK_COUNTS };
  return c;
}

/** Returns a list of simple problems. Empty list = the config is OK. */
export function validateConfig(cfg: GameConfig, players = 2): string[] {
  const errs: string[] = [];
  if (![9, 11, 13, 15, 17, 19].includes(cfg.boardSize)) errs.push('Choose a board size from 9 to 19.');
  if (cfg.rackSize < 5 || cfg.rackSize > 10) errs.push('Letters per player must be 5 to 10.');
  if (cfg.blanks < 0 || cfg.blanks > 5) errs.push('Blank tiles must be 0 to 5.');
  for (const l of LETTERS) {
    const n = cfg.letterCounts[l];
    const p = cfg.letterPoints[l];
    if (!Number.isFinite(n) || n < 0 || n > 30) errs.push(`Letter ${l}: use 0 to 30 tiles.`);
    if (!Number.isFinite(p) || p < 0 || p > 20) errs.push(`Letter ${l}: use 0 to 20 points.`);
  }
  const total = totalTiles(cfg);
  if (total < players * cfg.rackSize + 2) errs.push(`You need at least ${players * cfg.rackSize + 2} letters in the bag.`);
  if (total > 400) errs.push('The bag can have 400 letters at most.');
  const vowels = VOWELS.reduce((a, v) => a + (effectiveCounts(cfg)[v] || 0), 0);
  if (vowels < 4) errs.push('Add more vowels (A, E, I, O, U).');
  if (cfg.minWordLength < 2 || cfg.minWordLength > 5) errs.push('Minimum word length must be 2 to 5.');
  if (cfg.maxWordLength < cfg.minWordLength || cfg.maxWordLength > cfg.boardSize)
    errs.push('Maximum word length must fit on the board.');
  if (cfg.bonusStyle === 'custom' && (!cfg.customLayout || cfg.customLayout.length !== cfg.boardSize * cfg.boardSize))
    errs.push('Choose a custom board.');
  if (cfg.bingoLetters < 1 || cfg.bingoLetters > cfg.rackSize) errs.push('Letters needed for Bingo must be up to your letters per player.');
  if (cfg.wordLevel === 'custom' && !cfg.customListId) errs.push('Choose a word list.');
  if (cfg.zeroTurnLimit < 2) errs.push('Zero-point turn limit must be 2 or more.');
  if (!cfg.classicEnding && !cfg.goalScore && !cfg.goalTurns && !cfg.gameTime)
    errs.push('Choose at least one way to end the game.');
  return errs;
}

export function effectiveMinLength(cfg: GameConfig): number {
  return Math.max(cfg.minWordLength, cfg.allowShortWords ? 2 : 3);
}
