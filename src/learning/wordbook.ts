import { readJSON, writeJSON } from '../storage/storage';

export interface BookEntry {
  word: string;
  firstPlayed: number;
  lastPlayed: number;
  times: number;
  bestScore: number;
  saved: boolean;
  favorite: boolean;
  played: boolean;
}

const KEY = 'wc.wordbook';

export function getBook(): Record<string, BookEntry> {
  return readJSON<Record<string, BookEntry>>(KEY, {});
}
function put(b: Record<string, BookEntry>) {
  writeJSON(KEY, b);
}

/** Adds words played in a game. Returns the words that were new to this device. */
export function recordPlayedWords(words: { word: string; score: number }[], autoSave: boolean): string[] {
  const b = getBook();
  const fresh: string[] = [];
  const now = Date.now();
  for (const { word, score } of words) {
    const e = b[word];
    if (!e || !e.played) {
      fresh.push(word);
      b[word] = { word, firstPlayed: now, lastPlayed: now, times: 1, bestScore: score, saved: autoSave || !!e?.saved, favorite: !!e?.favorite, played: true };
    } else {
      e.lastPlayed = now;
      e.times++;
      e.bestScore = Math.max(e.bestScore, score);
    }
  }
  put(b);
  return [...new Set(fresh)];
}

export function setSaved(words: string[], saved: boolean) {
  const b = getBook();
  const now = Date.now();
  for (const w of words) {
    const e = b[w] ?? { word: w, firstPlayed: now, lastPlayed: now, times: 0, bestScore: 0, saved: false, favorite: false, played: false };
    e.saved = saved;
    if (!saved) e.favorite = false;
    b[w] = e;
  }
  put(b);
}

export function toggleFavorite(word: string) {
  const b = getBook();
  const now = Date.now();
  const e = b[word] ?? { word, firstPlayed: now, lastPlayed: now, times: 0, bestScore: 0, saved: true, favorite: false, played: false };
  e.favorite = !e.favorite;
  if (e.favorite) e.saved = true;
  b[word] = e;
  put(b);
}

export function removeEntry(word: string) {
  const b = getBook();
  if (b[word]) {
    if (b[word].played) {
      b[word].saved = false;
      b[word].favorite = false;
    } else delete b[word];
  }
  put(b);
}

export function savedCount(): number {
  return Object.values(getBook()).filter((e) => e.saved).length;
}
