import { load } from './prefs.js';
const low = matchMedia('(pointer:coarse)').matches || location.search.includes('q=low');
export const QUALITY_CONFIG = {
  pixelRatio: low ? 1 : 1.5, msaa: low ? 0 : 4, textureSize: 256, anisotropy: 8,
  shadows: true, shadowMapSize: low ? 1024 : 2048, shadowRange: 70,
  reflections: !low, reflectionSize: 512,
  particles: low ? 300 : 1200,
  dust: true, godRays: !low, motionBlur: !low, colorGrade: true,
  exposure: 0.55, fogDensity: 0.0024
};
load(QUALITY_CONFIG);
