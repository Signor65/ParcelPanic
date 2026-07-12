// Deterministic seeded PRNG (mulberry32). Pure and allocation-light: each call
// returns a value and the next immutable state, so RNG use can be threaded through
// the immutable world without any hidden global state. Never use Math.random in
// gameplay simulation.
export interface RngState {
  readonly seed: number;
}

export function createRng(seed: number): RngState {
  return { seed: seed >>> 0 };
}

// Returns a float in [0, 1) and the next state.
export function nextFloat(state: RngState): { readonly value: number; readonly state: RngState } {
  const nextSeed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = nextSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: { seed: nextSeed } };
}

// Returns an integer in [minInclusive, maxInclusive] and the next state.
export function nextInt(
  state: RngState,
  minInclusive: number,
  maxInclusive: number,
): { readonly value: number; readonly state: RngState } {
  const { value, state: nextState } = nextFloat(state);
  const span = maxInclusive - minInclusive + 1;
  return { value: minInclusive + Math.floor(value * span), state: nextState };
}
