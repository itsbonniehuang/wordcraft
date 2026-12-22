// Loads the word list once and builds the word checker for a game.
import { Dictionary, allowedWords, makeChecker, type CustomWordSet } from './dictionary';
import type { GameConfig, WordChecker } from '../game/types';
import { getCustomList } from '../learning/customLists';
import { initComputer } from '../game/ai/client';

let dict: Dictionary | null = null;
let loading: Promise<Dictionary> | null = null;

export function loadDictionary(): Promise<Dictionary> {
  if (dict) return Promise.resolve(dict);
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL}data/words.txt`)
      .then((r) => {
        if (!r.ok) throw new Error('word list');
        return r.text();
      })
      .then((t) => (dict = Dictionary.parse(t)))
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

export function getDictionary(): Dictionary | null {
  return dict;
}

export function customSetFor(cfg: GameConfig): CustomWordSet | null {
  const list = getCustomList(cfg.customListId);
  if (!list) return null;
  if (cfg.wordLevel !== 'custom' && cfg.customListMode !== 'bonus' && !cfg.allowCustomWords) return null;
  return { words: new Set(list.words.map((w) => w.word)), mode: cfg.wordLevel === 'custom' ? cfg.customListMode : cfg.customListMode === 'bonus' ? 'bonus' : 'plusAll' };
}

let cache: { key: string; checker: WordChecker } | null = null;

/** The checker for a game; also sends the allowed words to the computer player. */
export function checkerFor(gameId: string, cfg: GameConfig): WordChecker {
  const key = gameId + JSON.stringify([cfg.wordLevel, cfg.customListId, cfg.customListMode, cfg.allowCustomWords, cfg.allowPlural, cfg.allowPast, cfg.allowVerbForms, cfg.allowShortWords, cfg.minWordLength, cfg.maxWordLength]);
  if (cache && cache.key === key) return cache.checker;
  if (!dict) throw new Error('Dictionary not loaded');
  const custom = customSetFor(cfg);
  const checker = makeChecker(dict, cfg, custom);
  cache = { key, checker };
  const words = allowedWords(dict, checker, custom);
  const levels = words.map((w) => dict!.get(w)?.level ?? 2);
  initComputer(key, words, levels, custom && custom.mode === 'bonus' ? [...custom.words] : []);
  return checker;
}

export function countAllowed(cfg: GameConfig): number {
  if (!dict) return 0;
  const custom = customSetFor(cfg);
  return allowedWords(dict, makeChecker(dict, cfg, custom), custom).length;
}
