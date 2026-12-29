import * as THREE from 'three';
import { QUALITY_CONFIG as Q } from './quality.js';

// Tileable multi-octave value noise in 0..1
export function noise(u, v, period = 8) {
  let sum = 0, amp = 0.5;
  for (let o = 0; o < 4; o++, amp /= 2, period *= 2) {
    const x = u * period, y = v * period, ix = Math.floor(x), iy = Math.floor(y);
    const h = (a, b) => { const s = Math.sin((a % period) * 127.1 + (b % period) * 311.7) * 43758.5453; return s - Math.floor(s); };
    const sm = t => t * t * (3 - 2 * t), fx = sm(x - ix), fy = sm(y - iy);
    const top = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * fx;
    const bot = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * fx;
    sum += (top + (bot - top) * fy) * amp;
  }
  return sum / 0.9375;
}

// Turns an albedo canvas into map, normal, roughness and AO textures
export function pbrSet(src, rx, ry) {
  const n = Q.textureSize, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'); if (src) g.drawImage(src, 0, 0, n, n);
  const albedo = g.getImageData(0, 0, n, n), a = albedo.data;
  const height = new Float32Array(n * n), glass = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const grain = noise((i % n) / n, Math.floor(i / n) / n, 16);
    if (!src) { a.fill(90 + grain * 110, i * 4, i * 4 + 3); a[i * 4 + 3] = 255; }
    glass[i] = src && a[i * 4 + 2] > a[i * 4] + 25 ? 1 : 0;
    height[i] = glass[i] ? 0.1 : a[i * 4] / 255 * 0.7 + grain * 0.3;
    if (src) for (let k = 0; k < 3; k++) a[i * 4 + k] *= 0.85 + grain * 0.3;
  }
  g.putImageData(albedo, 0, 0);
  const normal = new Uint8Array(n * n * 4), orm = new Uint8Array(n * n * 4);
  const at = (x, y) => height[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // data textures are not flipped like canvas textures, so flip rows here
    const i = ((n - 1 - y) * n + x) * 4;
    const v = new THREE.Vector3(at(x - 1, y) - at(x + 1, y), at(x, y + 1) - at(x, y - 1), 0.6).normalize();
    normal.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 255], i);
    const ao = 190 + at(x, y) * 65, rough = glass[y * n + x] ? 25 : 235 - at(x, y) * 40;
    orm.set([ao, rough, 0, 255], i);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const data = d => { const t = new THREE.DataTexture(d, n, n); t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; return t; };
  const normalMap = data(normal), ormMap = data(orm);
  for (const t of [map, normalMap, ormMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = Q.anisotropy; t.needsUpdate = true;
  }
  return { map, normalMap, roughnessMap: ormMap, aoMap: ormMap, roughness: 1 };
}
