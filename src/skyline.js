// Distant LOD: low-detail stand-ins built from the same city map, in two draw calls
import * as THREE from 'three';
import { CFG } from './config.js';
import { zone, hash, riverDist, mountain } from './city.js';
const FAR = 12, MAX = (FAR * 2 + 1) ** 2, S = CFG.CHUNK_SIZE;
const tall = { downtown: [30, 60], midrise: [10, 18], houses: [4, 4], docks: [5, 6], terminal: [9, 2], park: [4, 3] };

export function makeSkyline(scene) {
  const box = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D(), c = new THREE.Color();
  const make = n => {
    const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 1 }), n);
    m.frustumCulled = false; scene.add(m); return m;
  };
  const ground = make(MAX * 4), towers = make(MAX * 3), peaks = make(MAX);
  peaks.geometry = new THREE.ConeGeometry(0.7, 1, 6);
  let key = '';
  const put = (mesh, x, y, z, w, h, d, color) => {
    o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix();
    mesh.setMatrixAt(mesh.count, o.matrix); mesh.setColorAt(mesh.count++, c.setHex(color));
  };
  return (x, z) => {
    const px = Math.floor(x / S), pz = Math.floor(z / S);
    const id = [px, pz, CFG.RENDER_DISTANCE].join();
    if (key === id) return;
    key = id; ground.count = towers.count = peaks.count = 0;
    for (let i = -FAR; i <= FAR; i++) for (let k = -FAR; k <= FAR; k++) {
      if (Math.max(Math.abs(i), Math.abs(k)) <= CFG.RENDER_DISTANCE) continue;
      const cx = px + i, cz = pz + k, kind = zone(cx, cz);
      for (const a of [16, 48]) for (const b of [16, 48]) {
        const gx = cx * S + a, gz = cz * S + b, wet = kind === 'sea' || riverDist(gx, gz) < 1;
        put(ground, gx, wet ? -2 : -0.6, gz, 32, 1, 32, wet ? 0x2f6680 : kind === 'runway' ? 0x45474d : tall[kind] && kind !== 'park' ? 0x77716a : 0x5f8f43);
      }
      const m = mountain(cx * S + 32, cz * S + 32);
      if (m > 6) put(peaks, cx * S + 32, m / 2 - 1, cz * S + 32, 60, m, 60, 0x6d7d5a);
      const t = tall[kind];
      if (!t) continue;
      for (let n = 0; n < 3; n++) {
        const tx = cx * S + 20 + (n % 2) * 28, tz = cz * S + 18 + n * 16;
        if (riverDist(tx, tz) < 2) continue;
        const h = t[0] + hash(cx, cz, 20 + n) * t[1];
        put(towers, tx, h / 2, tz, 14, h, 13, kind === 'park' ? 0x3f7a42 : [0x7fa8c9, 0xc7c2b8, 0xc96f53, 0x5e7896][(hash(cx, cz, 30 + n) * 4) | 0]);
      }
    }
    for (const m of [ground, towers, peaks]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };
}
