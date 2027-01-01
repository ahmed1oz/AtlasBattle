import { GameState } from './types';

/** Deep copy so engine functions can mutate freely without touching React's previous state. */
export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}
