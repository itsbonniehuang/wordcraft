// Core types shared by the engine, the computer player and the UI.

export type SquareType = 'N' | 'DL' | 'TL' | 'DW' | 'TW';
export const SQUARE_TYPES: SquareType[] = ['N', 'DL', 'TL', 'DW', 'TW'];

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export type LetterMap = Record<string, number>; // A-Z plus '?' for blank

export interface Tile {
  id: number;
  letter: string; // 'A'-'Z', or '?' for a blank
  points: number;
  blank: boolean;
}

export interface BoardTile {
  tile: Tile;
  letter: string; // the letter shown (chosen letter for a blank)
  player: number;
  seq: number; // move number when it was played
}

export interface Placement {
  index: number;
  tileId: number;
  letter: string; // letter shown; for a blank this is the chosen letter
}

export type WordLevel = 'A1' | 'A2' | 'B1' | 'A1-A2' | 'A1-B1' | 'all' | 'custom';
export type PresetId = 'classic' | 'learning' | 'quick';
export type BonusStyle = 'standard' | 'more' | 'fewer' | 'none' | 'custom';
export type BagStyle = 'standard' | 'easy' | 'quick' | 'custom' | 'smart';
export type PointStyle = 'standard' | 'easy' | 'custom';
export type CustomListMode = 'only' | 'plusEasy' | 'plusAll' | 'bonus';
export type HintMode = 'none' | 'perTurn' | 'perGame' | 'unlimited';
export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface GameConfig {
  preset: PresetId; // the preset this config started from
  // Board
  boardSize: number;
  bonusStyle: BonusStyle;
  customLayout: SquareType[] | null; // used when bonusStyle === 'custom'
  customLayoutName: string;
  centerBonus: SquareType;
  // Letters
  rackSize: number;
  blanks: number;
  pointStyle: PointStyle;
  bagStyle: BagStyle;
  letterPoints: LetterMap;
  letterCounts: LetterMap;
  moreVowels: boolean;
  removeHardLetters: boolean;
  minWordLength: number;
  maxWordLength: number;
  // Words
  wordLevel: WordLevel;
  allowPlural: boolean;
  allowVerbForms: boolean;
  allowPast: boolean;
  allowShortWords: boolean; // 2-letter words
  allowCustomWords: boolean;
  customListId: string | null;
  customListMode: CustomListMode;
  targetWordBonus: number;
  // Score
  bingoEnabled: boolean;
  bingoPoints: number;
  bingoLetters: number;
  multipliers: { DL: number; TL: number; DW: number; TW: number };
  hintPenalty: number;
  lettersLeftPenalty: boolean;
  longWordBonus: { enabled: boolean; table: Record<number, number> };
  invalidWordPenalty: number;
  // Time
  turnTime: number; // seconds, 0 = none
  gameTime: number; // seconds, 0 = none
  timeoutAction: 'skip' | 'playIfValid';
  pauseTimerOnRules: boolean;
  // Goal
  classicEnding: boolean;
  goalScore: number; // 0 = off
  goalTurns: number; // 0 = off
  zeroTurnLimit: number;
  // Hints
  hintMode: HintMode;
  hintLimit: number;
  hintAllowShowWord: boolean;
  hintAllowMeaning: boolean;
  hintsAffectStats: boolean;
  // Other
  exchangeMinBag: number;
  hideRacks: boolean;
}

export interface PlayerSetup {
  name: string;
  color: string;
  icon: string;
  kind: 'human' | 'computer';
  difficulty?: Difficulty;
  personality?: string;
  wordLevel?: WordLevel; // computer only: an extra limit inside the game's word level
}

export interface PlayerState extends PlayerSetup {
  score: number;
  rack: Tile[];
  turnsTaken: number;
  hintsUsed: number;
  wordPoints: number;
  bonusPoints: number;
  hintPointsLost: number;
  lettersLeftPoints: number; // final adjustment (+/-)
  bingos: number;
}

export interface FormedWordCell {
  index: number;
  letter: string;
  points: number;
  isNew: boolean;
  square: SquareType;
  blank: boolean;
}

export interface FormedWord {
  word: string;
  cells: FormedWordCell[];
  score: number;
  letterBonus: boolean;
  wordMultiplier: number;
  main: boolean;
}

export interface MoveRecord {
  seq: number;
  player: number;
  type: 'play' | 'exchange' | 'pass' | 'timeout';
  words: { word: string; score: number }[];
  score: number;
  bonus: number;
  bingo: boolean;
  placements: { index: number; letter: string; blank: boolean }[];
  count: number; // letters changed
  time: number;
}

export type EndReason = 'out' | 'zero' | 'score' | 'turns' | 'time' | 'quit';

export interface GameResult {
  reason: EndReason;
  winners: number[]; // indexes; more than one = tie
  finishedAt: number;
}

export interface GameState {
  version: 1;
  id: string;
  createdAt: number;
  updatedAt: number;
  mode: 'friend' | 'computer';
  config: GameConfig;
  layout: SquareType[];
  board: (BoardTile | null)[];
  bag: Tile[];
  totalTiles: number;
  players: PlayerState[];
  current: number;
  seq: number; // number of finished moves; used to guard against double submits
  zeroStreak: number;
  history: MoveRecord[];
  status: 'playing' | 'over';
  result: GameResult | null;
  rngState: number;
  turnTimeLeft: number;
  gameTimeLeft: number;
  elapsed: number; // seconds played
  hintsThisTurn: number;
  hintChainTurn: number; // seq of the turn the current hint chain belongs to
  hintLevel: number;
}

export interface WordCheck {
  ok: boolean;
  reason?: 'notFound' | 'level' | 'plural' | 'verb' | 'past' | 'short' | 'long' | 'custom';
}

export interface WordChecker {
  check(word: string): WordCheck;
  isTarget?(word: string): boolean;
}
