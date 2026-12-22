// Legal move generation (anchor squares + cross-check sets, after Appel & Jacobson 1988).
import type { Trie } from './trie';

export interface RawPlacement {
  index: number;
  letter: string;
  blank: boolean;
}
export type RawMove = RawPlacement[];

const ALL = (1 << 26) - 1;

/**
 * grid: letters on the board ('' = empty), row-major.
 * rack: letters in the rack ('?' = blank).
 * Returns every legal placement whose words are all in the trie.
 */
export function generateMoves(grid: string[], size: number, rack: string[], trie: Trie, deadline = Infinity): RawMove[] {
  const counts = new Int8Array(27);
  for (const l of rack) counts[l === '?' ? 26 : l.charCodeAt(0) - 65]++;
  const out = new Map<string, RawMove>();
  const empty = grid.every((g) => !g);
  for (const transposed of [false, true]) {
    const g = transposed ? transpose(grid, size) : grid;
    genAcross(g, size, counts, trie, empty, (move) => {
      const real = transposed ? move.map((p) => ({ ...p, index: (p.index % size) * size + Math.floor(p.index / size) })) : move;
      const key = real
        .map((p) => p.index + (p.blank ? '*' : '') + p.letter)
        .sort()
        .join(',');
      if (!out.has(key)) out.set(key, real);
    }, deadline);
  }
  return [...out.values()];
}

function transpose(grid: string[], size: number): string[] {
  const t = new Array(size * size);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) t[c * size + r] = grid[r * size + c];
  return t;
}

function genAcross(
  grid: string[],
  size: number,
  rack: Int8Array,
  trie: Trie,
  empty: boolean,
  emit: (m: RawMove) => void,
  deadline: number,
) {
  const ch = trie.children;
  const term = trie.terminal;
  const center = ((size - 1) / 2) * size + (size - 1) / 2;
  const cross = new Int32Array(size * size);
  const isAnchor = new Uint8Array(size * size);

  // Cross-checks: which letters can go in each empty square, looking up and down.
  for (let i = 0; i < size * size; i++) {
    if (grid[i]) continue;
    const r = Math.floor(i / size);
    let up = '';
    for (let k = r - 1; k >= 0 && grid[k * size + (i % size)]; k--) up = grid[k * size + (i % size)] + up;
    let down = '';
    for (let k = r + 1; k < size && grid[k * size + (i % size)]; k++) down += grid[k * size + (i % size)];
    if (!up && !down) {
      cross[i] = ALL;
    } else {
      let mask = 0;
      const n0 = trie.walk(up);
      if (n0 >= 0) {
        for (let l = 0; l < 26; l++) {
          const n1 = ch[n0 * 26 + l];
          if (!n1) continue;
          const n2 = trie.walk(down, n1);
          if (n2 >= 0 && term[n2]) mask |= 1 << l;
        }
      }
      cross[i] = mask;
    }
    const c = i % size;
    if (empty) isAnchor[i] = i === center ? 1 : 0;
    else
      isAnchor[i] =
        (r > 0 && grid[i - size]) || (r < size - 1 && grid[i + size]) || (c > 0 && grid[i - 1]) || (c < size - 1 && grid[i + 1])
          ? 1
          : 0;
  }

  const placed: RawPlacement[] = [];
  let row = 0;
  let anchorCol = 0;
  let steps = 0;

  const extend = (node: number, col: number) => {
    if ((++steps & 1023) === 0 && Date.now() > deadline) return;
    const idx = row * size + col;
    if (col >= size || !grid[idx]) {
      if (col > anchorCol && term[node] && placed.length > 0) emit(placed.slice());
      if (col >= size) return;
      const mask = cross[idx];
      if (!mask) return;
      for (let l = 0; l < 26; l++) {
        const child = ch[node * 26 + l];
        if (!child || !((mask >> l) & 1)) continue;
        const letter = String.fromCharCode(65 + l);
        if (rack[l] > 0) {
          rack[l]--;
          placed.push({ index: idx, letter, blank: false });
          extend(child, col + 1);
          placed.pop();
          rack[l]++;
        }
        if (rack[26] > 0) {
          rack[26]--;
          placed.push({ index: idx, letter, blank: true });
          extend(child, col + 1);
          placed.pop();
          rack[26]++;
        }
      }
    } else {
      const l = grid[idx].charCodeAt(0) - 65;
      const child = ch[node * 26 + l];
      if (child) extend(child, col + 1);
    }
  };

  const leftPart = (node: number, limit: number, letters: RawPlacement[]) => {
    // place the left part ending just before the anchor
    const start = anchorCol - letters.length;
    for (let k = 0; k < letters.length; k++) placed.push({ ...letters[k], index: row * size + start + k });
    extend(node, anchorCol);
    placed.length -= letters.length;
    if (limit <= 0) return;
    for (let l = 0; l < 26; l++) {
      const child = ch[node * 26 + l];
      if (!child) continue;
      const letter = String.fromCharCode(65 + l);
      if (rack[l] > 0) {
        rack[l]--;
        letters.push({ index: -1, letter, blank: false });
        leftPart(child, limit - 1, letters);
        letters.pop();
        rack[l]++;
      }
      if (rack[26] > 0) {
        rack[26]--;
        letters.push({ index: -1, letter, blank: true });
        leftPart(child, limit - 1, letters);
        letters.pop();
        rack[26]++;
      }
    }
  };

  const rackSize = rack.reduce((a, b) => a + b, 0);
  for (row = 0; row < size; row++) {
    for (anchorCol = 0; anchorCol < size; anchorCol++) {
      const idx = row * size + anchorCol;
      if (!isAnchor[idx] || grid[idx]) continue;
      if (anchorCol > 0 && grid[idx - 1]) {
        // Existing letters to the left form a fixed prefix.
        let s = anchorCol - 1;
        while (s > 0 && grid[row * size + s - 1]) s--;
        let prefix = '';
        for (let k = s; k < anchorCol; k++) prefix += grid[row * size + k];
        const node = trie.walk(prefix);
        if (node >= 0) extend(node, anchorCol);
      } else {
        let limit = 0;
        for (let k = anchorCol - 1; k >= 0; k--) {
          const j = row * size + k;
          if (grid[j] || isAnchor[j]) break;
          limit++;
        }
        leftPart(0, Math.min(limit, rackSize - 1), []);
      }
      if (Date.now() > deadline) return;
    }
  }
}
