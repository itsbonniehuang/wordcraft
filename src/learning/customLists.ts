// Teacher word lists: create, import (paste / CSV / TXT / JSON), check how playable they are,
// and build a "Smart Letter Bag" from the letters the list uses.
import { readJSON, writeJSON } from '../storage/storage';
import type { LetterMap } from '../game/types';
import { LETTERS } from '../game/types';

export interface CustomWord {
  word: string; // A-Z only, upper case
  type: string;
  meaning: string;
  example: string;
  level: string;
}

export interface CustomList {
  id: string;
  name: string;
  description: string;
  words: CustomWord[];
  updatedAt: number;
}

const KEY = 'wc.lists';

export function listCustomLists(): CustomList[] {
  return readJSON<CustomList[]>(KEY, []);
}
export function saveCustomLists(lists: CustomList[]) {
  writeJSON(KEY, lists);
}
export function getCustomList(id: string | null): CustomList | null {
  if (!id) return null;
  return listCustomLists().find((l) => l.id === id) ?? null;
}

export function newListId() {
  return 'l' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
}

export interface ImportResult {
  words: CustomWord[];
  skipped: { text: string; reason: string }[];
  duplicates: number;
}

export function cleanWord(raw: string): { word?: string; reason?: string } {
  const t = raw.trim();
  if (!t) return { reason: 'empty' };
  if (/\s/.test(t)) return { reason: 'Words with spaces are not allowed.' };
  if (/[-']/.test(t)) return { reason: 'Words with - or \' are not allowed.' };
  if (/\d/.test(t)) return { reason: 'Words with numbers are not allowed.' };
  if (!/^[A-Za-z]+$/.test(t)) return { reason: 'Use only the letters A to Z.' };
  if (t.length < 2) return { reason: 'Words need at least 2 letters.' };
  if (t.length > 19) return { reason: 'Words can have 19 letters at most.' };
  return { word: t.toUpperCase() };
}

function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Reads pasted text, TXT, CSV or JSON. Removes repeats and words with bad characters. */
export function parseWordList(text: string, format: 'auto' | 'txt' | 'csv' | 'json' = 'auto', existing: CustomWord[] = []): ImportResult {
  const res: ImportResult = { words: [], skipped: [], duplicates: 0 };
  const seen = new Set(existing.map((w) => w.word));
  const add = (raw: Partial<CustomWord> & { word: string }) => {
    const c = cleanWord(raw.word);
    if (!c.word) {
      if (c.reason !== 'empty') res.skipped.push({ text: raw.word, reason: c.reason! });
      return;
    }
    if (seen.has(c.word)) { res.duplicates++; return; }
    seen.add(c.word);
    res.words.push({
      word: c.word,
      type: (raw.type ?? '').toString().slice(0, 20),
      meaning: (raw.meaning ?? '').toString().slice(0, 200),
      example: (raw.example ?? '').toString().slice(0, 200),
      level: (raw.level ?? '').toString().slice(0, 10),
    });
  };
  const trimmed = text.trim();
  const fmt = format === 'auto' ? (trimmed.startsWith('[') || trimmed.startsWith('{') ? 'json' : trimmed.includes(',') ? 'csv' : 'txt') : format;
  if (fmt === 'json') {
    let data: unknown;
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new Error("We couldn't open this word list.");
    }
    const arr = Array.isArray(data) ? data : Array.isArray((data as { words?: unknown[] }).words) ? (data as { words: unknown[] }).words : null;
    if (!arr) throw new Error("We couldn't open this word list.");
    for (const item of arr) {
      if (typeof item === 'string') add({ word: item });
      else if (item && typeof item === 'object' && typeof (item as CustomWord).word === 'string') {
        const it = item as CustomWord & { partOfSpeech?: string };
        add({ ...it, type: it.type ?? it.partOfSpeech });
      }
    }
  } else if (fmt === 'csv') {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    let cols = ['word', 'type', 'meaning', 'example', 'level'];
    const head = splitCSVLine(lines[0] ?? '').map((h) => h.toLowerCase());
    if (head.includes('word')) {
      cols = head.map((h) => (h === 'part of speech' || h === 'partofspeech' || h === 'word type' ? 'type' : h));
      lines.shift();
    }
    for (const line of lines) {
      const cells = splitCSVLine(line);
      const o: Record<string, string> = {};
      cols.forEach((c, i) => (o[c] = cells[i] ?? ''));
      add({ word: o.word ?? '', type: o.type, meaning: o.meaning, example: o.example, level: o.level });
    }
  } else {
    for (const part of trimmed.split(/[\r\n;]+/)) add({ word: part });
  }
  return res;
}

export interface Playability {
  count: number;
  short: number; // 2-3 letters
  avgLength: number;
  letters: number; // different letters used
  vowelShare: number;
  crossScore: number; // 0-1: how often words share letters
  warnings: string[];
  ok: boolean;
}

/** Checks if a word list has enough words to play with. */
export function checkPlayability(words: string[]): Playability {
  const count = words.length;
  const short = words.filter((w) => w.length <= 3).length;
  const avgLength = count ? words.reduce((a, w) => a + w.length, 0) / count : 0;
  const freq: Record<string, number> = {};
  let total = 0;
  for (const w of words) for (const ch of w) { freq[ch] = (freq[ch] || 0) + 1; total++; }
  const letters = Object.keys(freq).length;
  const vowelShare = total ? ['A', 'E', 'I', 'O', 'U'].reduce((a, v) => a + (freq[v] || 0), 0) / total : 0;
  // How many letters appear in at least 3 words (good for crossing).
  const inWords: Record<string, number> = {};
  for (const w of words) for (const ch of new Set(w)) inWords[ch] = (inWords[ch] || 0) + 1;
  const crossLetters = Object.values(inWords).filter((n) => n >= 3).length;
  const crossScore = Math.min(1, crossLetters / 12);
  const warnings: string[] = [];
  if (count < 40) warnings.push('This list is small. You may not have many words to play.');
  if (short < Math.max(5, count * 0.15)) warnings.push('Add some short words (2 or 3 letters). They help a lot.');
  if (crossScore < 0.6) warnings.push('Your words share few letters, so crossing words will be hard.');
  if (avgLength > 7) warnings.push('Many words are long. Long words are hard to make with 7 letters.');
  if (warnings.length) warnings.push('Try adding more words or using easy words too.');
  return { count, short, avgLength, letters, vowelShare, crossScore, warnings, ok: warnings.length === 0 };
}

/**
 * Smart Letter Bag: letter counts that follow the letters in the word list.
 * Made once, before the game starts. It never changes during a game.
 */
export function smartBag(words: string[], totalLetters = 98): LetterMap {
  const freq: Record<string, number> = {};
  let total = 0;
  for (const w of words) for (const ch of w) { freq[ch] = (freq[ch] || 0) + 1; total++; }
  const out: LetterMap = {};
  if (!total) {
    for (const l of LETTERS) out[l] = 4;
    return out;
  }
  let sum = 0;
  for (const l of LETTERS) {
    const share = (freq[l] || 0) / total;
    out[l] = freq[l] ? Math.max(1, Math.round(share * totalLetters)) : 0;
    sum += out[l];
  }
  // make sure there are enough vowels
  for (const v of ['A', 'E', 'I', 'O']) if (out[v] < 3 && (freq[v] || 0) > 0) { sum += 3 - out[v]; out[v] = 3; }
  // fix the total by changing the most common letters
  const order = [...LETTERS].sort((a, b) => (freq[b] || 0) - (freq[a] || 0));
  let i = 0;
  while (sum !== totalLetters && i < 1000) {
    const l = order[i % 5];
    if (sum < totalLetters) { out[l]++; sum++; }
    else if (out[l] > 1) { out[l]--; sum--; }
    i++;
  }
  return out;
}

export function listToCSV(list: CustomList): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return ['word,type,meaning,example,level', ...list.words.map((w) => [w.word, w.type, w.meaning, w.example, w.level].map(esc).join(','))].join('\n');
}

export const SAMPLE_LISTS: { name: string; description: string; words: string }[] = [
  { name: 'Food & Drinks', description: 'Words for food and things we drink.', words: 'APPLE BANANA BREAD CAKE CHEESE COFFEE EGG FISH GRAPE JAM JUICE LEMON MANGO MEAT MILK NUT ORANGE PEAR RICE SALT SOUP SUGAR TEA WATER PIE BUN HAM TOAST PASTA PIZZA SALAD TACO OAT FIG PEA YAM CORN BEAN BEEF' },
  { name: 'Animals', description: 'Animals at home, on the farm and in the wild.', words: 'ANT APE BAT BEAR BEE BIRD CAT COW DOG DUCK FISH FOX FROG GOAT HEN HORSE LION MOUSE OWL PIG RAT SHEEP TIGER WOLF ZEBRA YAK ELK EEL EMU HARE DEER CRAB SEAL MOLE TOAD LAMB CALF KID PUP' },
  { name: 'Shopping & Money', description: 'Words for shops and money.', words: 'BAG BANK BILL BUY CARD CASH CHEAP COIN COST DEAL EURO FREE GIFT LIST MALL MONEY PAY PRICE SALE SELL SHOP SIZE STORE TAX TILL BOX CART RECEIPT CHANGE SPEND SAVE RICH SHELF ORDER' },
  { name: 'School Life', description: 'Things we see and do at school.', words: 'ART BAG BOOK CLASS DESK EXAM HALL INK LESSON MAP MATH NOTE PAGE PAPER PEN PENCIL QUIZ READ RULE RULER STUDY TEST TEACH WRITE GYM BUS LAB TERM GRADE CLUB TEAM PLAY DRAW LEARN' },
];
