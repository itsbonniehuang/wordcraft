import type { GameConfig, WordCheck, WordChecker, WordLevel } from '../game/types';
import { lengthCheck } from '../game/rules/validate';

/** Level codes in words.txt: 1=A1, 2=A2, 3=B1, 4=above B1 (common), 5=rare. All are estimates. */
export interface WordEntry {
  level: number;
  forms: string; // b=base, p=plural, v=verb form (-s/-ing), d=past, c=comparative
  base: string;
}

export const LEVEL_NAMES: Record<number, string> = { 1: 'A1', 2: 'A2', 3: 'B1', 4: 'B2+', 5: 'Rare' };

export const WORD_LEVEL_INFO: Record<WordLevel, { name: string; text: string; levels: number[] }> = {
  A1: { name: 'A1', text: 'Very easy words', levels: [1] },
  A2: { name: 'A2', text: 'Easy everyday words', levels: [2] },
  B1: { name: 'B1', text: 'More words to learn', levels: [3] },
  'A1-A2': { name: 'A1–A2', text: 'Basic English', levels: [1, 2] },
  'A1-B1': { name: 'A1–B1', text: 'Everyday English', levels: [1, 2, 3] },
  all: { name: 'All Words', text: 'All words in our list', levels: [1, 2, 3, 4, 5] },
  custom: { name: 'Custom', text: 'Your own word list', levels: [] },
};

export class Dictionary {
  entries = new Map<string, WordEntry>();
  size = 0;

  static parse(text: string): Dictionary {
    const d = new Dictionary();
    let start = 0;
    while (start < text.length) {
      let end = text.indexOf('\n', start);
      if (end < 0) end = text.length;
      const line = text.slice(start, end);
      start = end + 1;
      if (!line) continue;
      const t1 = line.indexOf('\t');
      const t2 = line.indexOf('\t', t1 + 1);
      const t3 = line.indexOf('\t', t2 + 1);
      const word = line.slice(0, t1).toUpperCase();
      d.entries.set(word, {
        level: Number(line.slice(t1 + 1, t2)),
        forms: line.slice(t2 + 1, t3 < 0 ? undefined : t3),
        base: t3 < 0 ? '' : line.slice(t3 + 1).toUpperCase(),
      });
    }
    d.size = d.entries.size;
    return d;
  }

  get(word: string): WordEntry | undefined {
    return this.entries.get(word.toUpperCase());
  }
}

export interface CustomWordSet {
  words: Set<string>;
  mode: GameConfig['customListMode'];
}

function formAllowed(e: WordEntry, cfg: GameConfig): WordCheck {
  if (e.forms.includes('b') || e.forms.includes('c')) return { ok: true };
  const p = e.forms.includes('p');
  const v = e.forms.includes('v');
  const d = e.forms.includes('d');
  if ((p && cfg.allowPlural) || (v && cfg.allowVerbForms) || (d && cfg.allowPast)) return { ok: true };
  if (p) return { ok: false, reason: 'plural' };
  if (d) return { ok: false, reason: 'past' };
  return { ok: false, reason: 'verb' };
}

/** Builds the word checker for one game. Both players and the computer use the same one. */
export function makeChecker(dict: Dictionary, cfg: GameConfig, custom: CustomWordSet | null): WordChecker {
  const bonusMode = !!custom && custom.mode === 'bonus';
  // In Bonus Words mode the lesson words do not limit play: the normal word level is used
  // (Basic English if the level is set to Custom), and lesson words give extra points.
  const levelSet = new Set(
    cfg.wordLevel === 'custom' ? (bonusMode ? [1, 2] : []) : WORD_LEVEL_INFO[cfg.wordLevel].levels,
  );
  const useCustom = cfg.wordLevel === 'custom' && custom && !bonusMode;
  const extraCustom = (cfg.allowCustomWords || bonusMode) && custom ? custom.words : null;
  const isTarget = (w: string) => !!custom && custom.mode === 'bonus' && custom.words.has(w);
  return {
    check(raw: string): WordCheck {
      const word = raw.toUpperCase();
      const lc = lengthCheck(word, cfg);
      if (lc) return { ok: false, reason: lc };
      const e = dict.get(word);
      if (useCustom) {
        const inCustom = custom!.words.has(word);
        if (custom!.mode === 'only') return inCustom ? { ok: true } : { ok: false, reason: 'custom' };
        if (inCustom) return { ok: true };
        if (!e) return { ok: false, reason: 'notFound' };
        if (custom!.mode === 'plusEasy' && e.level > 2) return { ok: false, reason: 'level' };
        if (custom!.mode === 'bonus' && e.level > 2) return { ok: false, reason: 'level' };
        return formAllowed(e, cfg);
      }
      if (extraCustom && extraCustom.has(word)) return { ok: true };
      if (!e) return { ok: false, reason: 'notFound' };
      if (!levelSet.has(e.level)) return { ok: false, reason: 'level' };
      return formAllowed(e, cfg);
    },
    isTarget: custom && custom.mode === 'bonus' ? isTarget : undefined,
  };
}

export const WORD_ERRORS: Record<NonNullable<WordCheck['reason']>, string> = {
  notFound: 'is not in our word list.',
  level: 'is not in your word level.',
  plural: 'is a plural word. Plural words are off in this game.',
  verb: 'is a verb form. Verb forms are off in this game.',
  past: 'is past tense. Past tense words are off in this game.',
  short: 'is too short for this game.',
  long: 'is too long for this game.',
  custom: 'is not in your word list.',
};

/** All allowed words for this game (used to build the computer's word tree). */
export function allowedWords(dict: Dictionary, checker: WordChecker, custom: CustomWordSet | null): string[] {
  const out: string[] = [];
  for (const w of dict.entries.keys()) if (checker.check(w).ok) out.push(w);
  if (custom) for (const w of custom.words) if (!dict.entries.has(w) && checker.check(w).ok) out.push(w);
  return out;
}
