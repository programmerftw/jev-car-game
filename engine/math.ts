export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth5 = (t: number) => { const u = clamp(t, 0, 1); return u * u * u * (10 + u * (-15 + 6 * u)); };
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export function seededRandom(seed: number) {
  let x = seed >>> 0;
  return () => { x += 0x6d2b79f5; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
