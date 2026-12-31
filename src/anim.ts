/** Animation timing. Time is stepped at 12 frames a second ("on twos") for a hand-drawn feel. */
export const RISE_SECONDS = 0.7;
export const POP_SECONDS = 0.6;
export const FLY_SECONDS = 0.9;
export const GLITCH_SECONDS = 0.6;

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const onTwos = (seconds: number) => Math.floor(seconds * 12) / 12;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Height factor of a building rising: 0, a small overshoot, then 1. */
export function riseScale(elapsed: number, delay: number) {
  const u = clamp((elapsed - delay) / RISE_SECONDS) - 1;
  return 1 + 2.7 * u ** 3 + 1.7 * u ** 2;
}

/** Squash and stretch of a selected building. Starts and ends at 1. */
export function popScale(elapsed: number) {
  const u = clamp(elapsed / POP_SECONDS);
  return 1 + Math.sin(u * Math.PI * 3) * (1 - u) * 0.3;
}
