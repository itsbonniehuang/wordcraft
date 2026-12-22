import type { GameConfig, Tile } from '../types';
import { LETTERS } from '../types';
import { effectiveCounts } from '../config';
import type { Rng } from '../rng';

/** Makes every tile for a new game, then shuffles them. */
export function createBag(cfg: GameConfig, rng: Rng): Tile[] {
  const counts = effectiveCounts(cfg);
  const tiles: Tile[] = [];
  let id = 1;
  for (const l of LETTERS) {
    for (let i = 0; i < counts[l]; i++) tiles.push({ id: id++, letter: l, points: cfg.letterPoints[l] ?? 0, blank: false });
  }
  for (let i = 0; i < counts['?']; i++) tiles.push({ id: id++, letter: '?', points: 0, blank: true });
  return rng.shuffle(tiles);
}

/** Takes up to n tiles from the bag. Never creates new tiles. */
export function draw(bag: Tile[], n: number): Tile[] {
  const out: Tile[] = [];
  while (out.length < n && bag.length > 0) out.push(bag.pop()!);
  return out;
}

/**
 * Exchange: draw the new tiles first, then put the old ones back and shuffle,
 * so a player can't get back the same tiles in the same exchange.
 */
export function exchangeTiles(bag: Tile[], giveBack: Tile[], rng: Rng): Tile[] {
  const fresh = draw(bag, giveBack.length);
  bag.push(...giveBack);
  rng.shuffle(bag);
  return fresh;
}

export function rackPoints(rack: Tile[]): number {
  return rack.reduce((a, t) => a + (t.blank ? 0 : t.points), 0);
}
