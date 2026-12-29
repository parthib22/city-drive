import { CFG } from './config.js';
import { vertexHeight, isRoad } from './city.js';
import { deckAt } from './roads.js';
export function rng(seed) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const chunkRng = (x, z) => rng((CFG.WORLD_SEED ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263)) | 0);
const STEP = CFG.CHUNK_SIZE / CFG.SEGMENTS;
// Surface height: road and bridge decks first, otherwise the drawn terrain triangles
export function heightAt(x, z, y = 0) {
  if (isRoad(x, z)) {
    const up = deckAt(x, z);
    return up > 0 && y > up - 2.5 ? up + 0.2 : 0.2; // on the flyover, or under it
  }
  const ix = Math.floor(x / STEP), iz = Math.floor(z / STEP), fx = x / STEP - ix, fz = z / STEP - iz;
  const h = (i, k) => vertexHeight((ix + i) * STEP, (iz + k) * STEP);
  const b = h(0, 1), d = h(1, 0);
  if (fx + fz <= 1) { const a = h(0, 0); return a + (d - a) * fx + (b - a) * fz; }
  const c = h(1, 1);
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}
