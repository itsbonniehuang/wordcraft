import { readJSON, writeJSON } from '../storage/storage';

export type ThemeId = 'classic' | 'cafe' | 'ocean' | 'forest' | 'pastel' | 'dark' | 'minimal';
export type TileStyle = 'wood' | 'classic' | 'marble' | 'candy' | 'flat' | 'dark';

export interface AppSettings {
  theme: ThemeId;
  boardTheme: ThemeId | 'match';
  tileStyle: TileStyle;
  background: 'theme' | 'felt' | 'wood' | 'plain' | 'paper';
  font: 'classic' | 'rounded' | 'easy';
  animation: 'normal' | 'fast' | 'off';
  boardZoom: number;
  showSquareNames: boolean;
  showCoords: boolean;
  sound: { master: number; music: number; effects: number; letters: boolean; score: boolean; voice: boolean; mute: boolean };
  accent: 'en-US' | 'en-GB';
  a11y: { largeText: boolean; highContrast: boolean; colorBlind: boolean; reduceMotion: boolean; keyboard: boolean; largeLetters: boolean; easyFont: boolean };
  learning: {
    showMeanings: boolean;
    showExamples: boolean;
    readAloud: boolean;
    showLevel: boolean;
    checkBeforePlay: boolean;
    showScorePreview: boolean;
    showPossiblePlaces: boolean;
    autoSaveNewWords: boolean;
    suggestions: boolean;
  };
  computer: { speed: 'fast' | 'normal' | 'slow'; showMeaning: boolean };
  tutorialAsked: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'classic',
  boardTheme: 'match',
  tileStyle: 'wood',
  background: 'theme',
  font: 'classic',
  animation: 'normal',
  boardZoom: 1,
  showSquareNames: true,
  showCoords: false,
  sound: { master: 0.7, music: 0.25, effects: 0.8, letters: true, score: true, voice: true, mute: false },
  accent: 'en-US',
  a11y: { largeText: false, highContrast: false, colorBlind: false, reduceMotion: false, keyboard: true, largeLetters: false, easyFont: false },
  learning: {
    showMeanings: true,
    showExamples: true,
    readAloud: false,
    showLevel: true,
    checkBeforePlay: true,
    showScorePreview: true,
    showPossiblePlaces: false,
    autoSaveNewWords: false,
    suggestions: true,
  },
  computer: { speed: 'normal', showMeaning: true },
  tutorialAsked: false,
};

export function loadSettings(): AppSettings {
  const s = readJSON<Partial<AppSettings>>('wc.settings', {});
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    sound: { ...DEFAULT_SETTINGS.sound, ...(s.sound ?? {}) },
    a11y: { ...DEFAULT_SETTINGS.a11y, ...(s.a11y ?? {}) },
    learning: { ...DEFAULT_SETTINGS.learning, ...(s.learning ?? {}) },
    computer: { ...DEFAULT_SETTINGS.computer, ...(s.computer ?? {}) },
  };
}

export function saveSettings(s: AppSettings) {
  writeJSON('wc.settings', s);
}

export const THEMES: { id: ThemeId; name: string; text: string; swatch: string[] }[] = [
  { id: 'classic', name: 'Classic Wood', text: 'Green board, wood letters, warm table.', swatch: ['#1f4d3a', '#e9d3a8', '#b5793f'] },
  { id: 'cafe', name: 'Cozy Cafe', text: 'Cream, coffee brown and warm yellow.', swatch: ['#6b4a35', '#f6ead6', '#e5b65a'] },
  { id: 'ocean', name: 'Ocean Blue', text: 'Navy, light blue and white.', swatch: ['#1d3557', '#a8d0e6', '#f7fbff'] },
  { id: 'forest', name: 'Forest', text: 'Forest green, sage and natural wood.', swatch: ['#2f4a2a', '#a9b99a', '#c69c6d'] },
  { id: 'pastel', name: 'Pastel', text: 'Pink, light purple and light blue.', swatch: ['#f6c6d8', '#cfc3ef', '#bfe0f5'] },
  { id: 'dark', name: 'Dark Mode', text: 'Dark gray, dark blue and soft lights.', swatch: ['#1a1f2b', '#2a3446', '#e3b75f'] },
  { id: 'minimal', name: 'Minimal', text: 'White, gray and clean lines.', swatch: ['#ffffff', '#d6d6d6', '#333333'] },
];

export const TILE_STYLES: { id: TileStyle; name: string }[] = [
  { id: 'wood', name: 'Wood' },
  { id: 'classic', name: 'Classic' },
  { id: 'marble', name: 'Marble' },
  { id: 'candy', name: 'Candy' },
  { id: 'flat', name: 'Flat' },
  { id: 'dark', name: 'Dark' },
];
