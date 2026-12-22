// Player stats and achievements. Classic games and custom games are counted apart,
// and Classic-only achievements need a game with the Classic rules.
import { readJSON, writeJSON } from './storage';
import type { GameState } from '../game/types';
import { isCustomRules } from '../game/config';
import { savedCount } from '../learning/wordbook';

export interface StatBlock {
  played: number;
  won: number;
  lost: number;
  ties: number;
  bestScore: number;
  totalScore: number;
  bestWord: { word: string; score: number } | null;
  longestWord: string;
  totalWords: number;
  differentWords: string[];
  newWords: number;
  bingos: number;
  playTime: number;
  winsByDifficulty: Record<string, number>;
  hintGames: number;
}

export interface Profile {
  name: string;
  classic: StatBlock;
  custom: StatBlock;
}

export interface Achievement {
  id: string;
  name: string;
  text: string;
  classicOnly?: boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: 'First Word', text: 'Play your first word.' },
  { id: 'builder', name: 'Word Builder', text: 'Play 50 words.' },
  { id: 'big', name: 'Big Score', text: 'Get 30 points in one turn.', classicOnly: true },
  { id: 'bingo', name: 'Bingo!', text: 'Use all seven letters in one turn.', classicOnly: true },
  { id: 'long', name: 'Long Word', text: 'Play a word with 7 or more letters.' },
  { id: 'nohelp', name: 'No Help Needed', text: 'Win a game without hints.' },
  { id: 'collector', name: 'Word Collector', text: 'Save 50 words in your Word Book.' },
  { id: 'beat', name: 'Beat the Computer', text: 'Win your first game against the computer.' },
  { id: 'champion', name: 'Champion', text: 'Beat the Expert computer.' },
];

const emptyBlock = (): StatBlock => ({
  played: 0, won: 0, lost: 0, ties: 0, bestScore: 0, totalScore: 0, bestWord: null, longestWord: '', totalWords: 0,
  differentWords: [], newWords: 0, bingos: 0, playTime: 0, winsByDifficulty: {}, hintGames: 0,
});

export function getProfiles(): Record<string, Profile> {
  return readJSON<Record<string, Profile>>('wc.profiles', {});
}
export function getUnlocked(): Record<string, number> {
  return readJSON<Record<string, number>>('wc.achievements', {});
}

/** Classic rules = not changed from the Classic preset (word level may be easier, which is still fair). */
export function isClassicGame(state: GameState): boolean {
  return state.config.preset === 'classic' && !isCustomRules(state.config);
}

/** Records a finished game once. Returns new achievement ids. */
export function recordGame(state: GameState, newWordsCount: number): string[] {
  const done = readJSON<string[]>('wc.recorded', []);
  if (done.includes(state.id) || state.status !== 'over' || !state.result) return [];
  writeJSON('wc.recorded', [...done.slice(-200), state.id]);
  const profiles = getProfiles();
  const unlocked = getUnlocked();
  const fresh: string[] = [];
  const unlock = (id: string) => {
    if (!unlocked[id]) {
      unlocked[id] = Date.now();
      fresh.push(id);
    }
  };
  const classic = isClassicGame(state);
  const tie = state.result.winners.length > 1;
  state.players.forEach((p, i) => {
    if (p.kind !== 'human') return;
    const prof = profiles[p.name] ?? { name: p.name, classic: emptyBlock(), custom: emptyBlock() };
    const b = classic ? prof.classic : prof.custom;
    const won = !tie && state.result!.winners.includes(i);
    b.played++;
    if (tie) b.ties++;
    else if (won) b.won++;
    else b.lost++;
    b.bestScore = Math.max(b.bestScore, p.score);
    b.totalScore += p.score;
    b.bingos += p.bingos;
    b.playTime += state.elapsed;
    if (p.hintsUsed > 0) b.hintGames++;
    const mine = state.history.filter((h) => h.player === i && h.type === 'play');
    const words = mine.flatMap((h) => h.words);
    b.totalWords += words.length;
    const diff = new Set(b.differentWords);
    for (const w of words) {
      diff.add(w.word);
      if (!b.bestWord || w.score > b.bestWord.score) b.bestWord = { ...w };
      if (w.word.length > b.longestWord.length) b.longestWord = w.word;
    }
    b.differentWords = [...diff].slice(-5000);
    b.newWords += newWordsCount;
    const opp = state.players.find((q) => q.kind === 'computer');
    if (won && opp?.difficulty) b.winsByDifficulty[opp.difficulty] = (b.winsByDifficulty[opp.difficulty] || 0) + 1;
    profiles[p.name] = prof;

    // achievements
    const hintsCount = state.config.hintsAffectStats ? p.hintsUsed : 0;
    if (words.length) unlock('first');
    const allWords = prof.classic.totalWords + prof.custom.totalWords;
    if (allWords >= 50) unlock('builder');
    if (words.some((w) => w.word.length >= 7)) unlock('long');
    if (classic) {
      if (mine.some((h) => h.score >= 30)) unlock('big');
      if (mine.some((h) => h.bingo)) unlock('bingo');
    }
    if (won && hintsCount === 0) unlock('nohelp');
    if (won && opp) unlock('beat');
    if (won && opp?.difficulty === 'expert') unlock('champion');
  });
  if (savedCount() >= 50) unlock('collector');
  writeJSON('wc.profiles', profiles);
  writeJSON('wc.achievements', unlocked);
  return fresh;
}

export function checkCollector(): string[] {
  const unlocked = getUnlocked();
  if (!unlocked.collector && savedCount() >= 50) {
    unlocked.collector = Date.now();
    writeJSON('wc.achievements', unlocked);
    return ['collector'];
  }
  return [];
}

export function mergeBlocks(a: StatBlock, b: StatBlock): StatBlock {
  return {
    played: a.played + b.played,
    won: a.won + b.won,
    lost: a.lost + b.lost,
    ties: a.ties + b.ties,
    bestScore: Math.max(a.bestScore, b.bestScore),
    totalScore: a.totalScore + b.totalScore,
    bestWord: !a.bestWord ? b.bestWord : !b.bestWord ? a.bestWord : a.bestWord.score >= b.bestWord.score ? a.bestWord : b.bestWord,
    longestWord: a.longestWord.length >= b.longestWord.length ? a.longestWord : b.longestWord,
    totalWords: a.totalWords + b.totalWords,
    differentWords: [...new Set([...a.differentWords, ...b.differentWords])],
    newWords: a.newWords + b.newWords,
    bingos: a.bingos + b.bingos,
    playTime: a.playTime + b.playTime,
    winsByDifficulty: Object.fromEntries(
      ['easy', 'normal', 'hard', 'expert'].map((d) => [d, (a.winsByDifficulty[d] || 0) + (b.winsByDifficulty[d] || 0)]),
    ),
    hintGames: a.hintGames + b.hintGames,
  };
}

export { emptyBlock };
