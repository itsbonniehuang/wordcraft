// Word meanings. Our own simple meanings come first, then WordNet definitions, then custom list meanings.
import { getDictionary } from '../dictionary/service';
import { LEVEL_NAMES } from '../dictionary/dictionary';
import { listCustomLists } from './customLists';

export interface WordInfo {
  word: string;
  partOfSpeech: string;
  meaning: string;
  example: string;
  level: string;
  source: 'wordcraft' | 'wordnet' | 'custom' | 'none';
  base: string;
}

interface CoreEntry {
  level: string;
  pos: string;
  meaning: string;
  example: string;
  tags: string[];
  senses: { pos: string; meaning: string; example: string }[];
}

let core: Record<string, CoreEntry> | null = null;
let glosses: Record<string, [string, string]> | null = null;
let loading: Promise<void> | null = null;

export function loadWordInfo(): Promise<void> {
  if (!loading) {
    const base = import.meta.env.BASE_URL;
    loading = Promise.all([
      fetch(`${base}data/learn.json`).then((r) => r.json()),
      fetch(`${base}data/glosses.json`).then((r) => r.json()),
    ])
      .then(([c, g]) => {
        core = c;
        glosses = g;
      })
      .catch(() => {
        core = core ?? {};
        glosses = glosses ?? {};
      });
  }
  return loading;
}

export function coreWords(): Record<string, CoreEntry> {
  return core ?? {};
}

export function wordInfo(raw: string): WordInfo {
  const word = raw.toUpperCase();
  const lower = word.toLowerCase();
  const dict = getDictionary();
  const entry = dict?.get(word);
  const level = entry ? LEVEL_NAMES[entry.level] : '';
  const base = entry?.base ?? '';
  const info: WordInfo = { word, partOfSpeech: '', meaning: '', example: '', level, source: 'none', base };
  const c = core?.[lower];
  if (c) return { ...info, partOfSpeech: c.pos, meaning: c.meaning, example: c.example, source: 'wordcraft' };
  // custom lists written by the teacher
  for (const l of listCustomLists()) {
    const w = l.words.find((x) => x.word === word && x.meaning);
    if (w) return { ...info, partOfSpeech: w.type, meaning: w.meaning, example: w.example, level: w.level || level, source: 'custom' };
  }
  const bl = base.toLowerCase();
  const cb = bl ? core?.[bl] : undefined;
  if (cb) {
    const formName = entry?.forms.includes('p') ? `plural of ${base}` : entry?.forms.includes('d') ? `past of ${base}` : entry?.forms.includes('c') ? `form of ${base}` : `form of ${base}`;
    return { ...info, partOfSpeech: `${cb.pos} (${formName.toLowerCase()})`, meaning: cb.meaning, example: cb.example, source: 'wordcraft' };
  }
  const g = glosses?.[lower] ?? (bl ? glosses?.[bl] : undefined);
  if (g) {
    const capital = g[1].charAt(0).toUpperCase() + g[1].slice(1);
    return { ...info, partOfSpeech: glosses?.[lower] ? g[0] : `${g[0]} (form of ${base})`, meaning: capital.endsWith('.') ? capital : capital + '.', source: 'wordnet' };
  }
  return info;
}

/** A simple clue for hints: uses our tags when we have them. */
export function clueFor(raw: string): string | null {
  const lower = raw.toLowerCase();
  const dict = getDictionary();
  const base = dict?.get(raw)?.base?.toLowerCase();
  const c = core?.[lower] ?? (base ? core?.[base] : undefined);
  if (c) {
    const tag = c.tags[0];
    const tagText: Record<string, string> = {
      animals: 'It is an animal.', food: 'It is about food or drink.', colors: 'It is a color.', body: 'It is a part of the body.',
      home: 'You find it at home.', school: 'It is about school.', travel: 'It is about travel.', nature: 'It is in nature.',
      sports: 'It is about sports.', clothes: 'You wear it.', family: 'It is a family word.', time: 'It is about time.',
      money: 'It is about money.', shopping: 'It is about shopping.', music: 'It is about music.', people: 'It is a person.', work: 'It is about work.',
    };
    const first = tag ? tagText[tag] : `It is a ${c.pos}.`;
    return `${first} ${c.meaning}`;
  }
  const info = wordInfo(raw);
  if (info.meaning) return `It is a ${info.partOfSpeech.split(' ')[0] || 'word'}: ${info.meaning}`;
  return null;
}
