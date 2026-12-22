import type { GameState } from '../game/types';

/**
 * Whose letters may be shown on screen right now. null = nobody's.
 * - vs Computer: always the human's letters (the computer's are never shown).
 * - with a Friend: the current player's letters, but none while the device is being passed.
 */
export function rackOwner(game: GameState, handoff: boolean): number | null {
  if (game.mode === 'computer') {
    const i = game.players.findIndex((p) => p.kind === 'human');
    return i >= 0 ? i : null;
  }
  if (handoff) return null;
  return game.current;
}

/** In a friend game with "Hide Letters Between Turns" off (for teaching), everyone's letters can be shown. */
export function showAllRacks(game: GameState): boolean {
  return game.mode === 'friend' && !game.config.hideRacks;
}

export function needsHandoff(game: GameState): boolean {
  return game.mode === 'friend' && game.config.hideRacks && game.status === 'playing';
}
