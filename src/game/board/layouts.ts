import type { GameConfig, SquareType } from '../types';

// Standard 15x15 bonus layout. T = TW, D = DW, t = TL, d = DL, * = center.
const STANDARD_15 = [
  'T..d...T...d..T',
  '.D...t...t...D.',
  '..D...d.d...D..',
  'd..D...d...D..d',
  '....D.....D....',
  '.t...t...t...t.',
  '..d...d.d...d..',
  'T..d...*...d..T',
];

const CHAR: Record<string, SquareType> = { T: 'TW', D: 'DW', t: 'TL', d: 'DL', '.': 'N', '*': 'N' };
const PRIORITY: Record<SquareType, number> = { N: 0, DL: 1, TL: 2, DW: 3, TW: 4 };

export function centerIndex(size: number): number {
  const h = (size - 1) / 2;
  return h * size + h;
}

function standard15(): SquareType[] {
  const rows = [...STANDARD_15, ...STANDARD_15.slice(0, 7).reverse()];
  return rows.flatMap((r) => r.split('').map((c) => CHAR[c]));
}

/** Scales the standard pattern to another odd size, keeping it four-way symmetric. */
function scaled(size: number): SquareType[] {
  if (size === 15) return standard15();
  const src = standard15();
  const out: SquareType[] = new Array(size * size).fill('N');
  const h = (size - 1) / 2;
  // Work in one quadrant (including the middle lines) and mirror.
  for (let r = 0; r <= 7; r++) {
    for (let c = 0; c <= 7; c++) {
      const t = src[r * 15 + c];
      if (t === 'N') continue;
      const dr = 7 - r;
      const dc = 7 - c;
      let a = Math.round((dr * h) / 7);
      let b = Math.round((dc * h) / 7);
      // keep diagonal squares on the diagonal and edge squares on the edge
      if (dr === dc) b = a;
      if (dr === 7) a = h;
      if (dc === 7) b = h;
      if (a === 0 && b === 0) continue;
      for (const [sr, sc] of [
        [h - a, h - b],
        [h - a, h + b],
        [h + a, h - b],
        [h + a, h + b],
        [h - b, h - a],
        [h - b, h + a],
        [h + b, h - a],
        [h + b, h + a],
      ]) {
        const i = sr * size + sc;
        if (PRIORITY[t] > PRIORITY[out[i]]) out[i] = t;
      }
    }
  }
  return out;
}

function quadCoords(i: number, size: number) {
  const h = (size - 1) / 2;
  const r = Math.floor(i / size);
  const c = i % size;
  return { a: Math.abs(r - h), b: Math.abs(c - h), h };
}

function moreBonus(base: SquareType[], size: number): SquareType[] {
  return base.map((t, i) => {
    if (t !== 'N') return t;
    const { a, b, h } = quadCoords(i, size);
    if (a === 0 && b === 0) return t;
    if (a !== b && (a + b) % 3 === 1 && Math.max(a, b) > 1) return 'DL';
    if (a === b && a === Math.ceil(h / 2) + 1) return 'TL';
    return t;
  });
}

function fewerBonus(base: SquareType[], size: number): SquareType[] {
  return base.map((t, i) => {
    const { a, b } = quadCoords(i, size);
    if (t === 'DL') return 'N';
    if (t === 'TL' && (a + b) % 4 === 0) return 'N';
    if (t === 'DW' && a === b && a % 2 === 0) return 'N';
    return t;
  });
}

export function buildLayout(cfg: GameConfig): SquareType[] {
  const size = cfg.boardSize;
  let layout: SquareType[];
  switch (cfg.bonusStyle) {
    case 'custom':
      layout = cfg.customLayout && cfg.customLayout.length === size * size ? [...cfg.customLayout] : scaled(size);
      break;
    case 'none':
      layout = new Array(size * size).fill('N');
      break;
    case 'more':
      layout = moreBonus(scaled(size), size);
      break;
    case 'fewer':
      layout = fewerBonus(scaled(size), size);
      break;
    default:
      layout = scaled(size);
  }
  layout[centerIndex(size)] = cfg.centerBonus;
  return layout;
}

export function standardLayout(size: number): SquareType[] {
  const l = scaled(size);
  l[centerIndex(size)] = 'DW';
  return l;
}

export const SQUARE_INFO: Record<SquareType, { short: string; name: string; text: string }> = {
  N: { short: '', name: 'Normal', text: 'Normal points.' },
  DL: { short: 'DL', name: 'Double Letter', text: 'This letter gets two times its points.' },
  TL: { short: 'TL', name: 'Triple Letter', text: 'This letter gets three times its points.' },
  DW: { short: 'DW', name: 'Double Word', text: 'The whole word gets two times the points.' },
  TW: { short: 'TW', name: 'Triple Word', text: 'The whole word gets three times the points.' },
};

export function squareText(t: SquareType, mult: GameConfig['multipliers']): string {
  if (t === 'N') return SQUARE_INFO.N.text;
  const n = mult[t];
  const times = n === 2 ? 'two times' : n === 3 ? 'three times' : `${n} times`;
  return t === 'DL' || t === 'TL' ? `This letter gets ${times} its points.` : `The whole word gets ${times} the points.`;
}
