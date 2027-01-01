// Moving voxel trains and aircraft
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CFG } from './config.js';
import { zone, isAirport } from './city.js';
import { point, railPos } from './roads.js';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
// voxels are [x, y, z, width, height, length, colour]; one merged mesh per model
export function voxels(list) {
  return mergeGeometries(list.map(([x, y, z, w, h, d, color]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new THREE.Color(color);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }));
}
const WHITE = 0xf2f2ee, GREY = 0x8a8f98, DARK = 0x1c2430;
function airliner(livery, body = WHITE) {
  const v = [[0, 3, 0, 3, 3, 20, body], [0, 2.8, 10.8, 2.4, 2.4, 1.6, body], [0, 2.6, 12, 1.4, 1.4, 1, livery],
    [0, 3.2, -11, 2.2, 2.2, 2, body], [0, 3.6, -12.8, 1.2, 1.4, 1.8, body], [0, 4, 10.4, 2.5, 0.8, 1, DARK], [0, 2.2, 0, 3.1, 0.5, 20, livery]];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) v.push([s * (2.6 + i * 2.2), 2.4 + i * 0.12, -i * 1.1, 2.2, 0.5, 5 - i * 0.65, GREY]); // swept wing
    v.push([s * 5, 1.4, 0.8, 1.7, 1.7, 3.4, livery], [s * 5, 1.4, 2.7, 1.2, 1.2, 0.5, DARK],
      [s * 2.6, 3.6, -11, 3.4, 0.35, 2.4, GREY], [s * 1.55, 3.6, 1, 0.1, 0.6, 15, DARK], [s * 1.6, 0.7, -1, 0.4, 1.4, 0.4, DARK], [s * 1.6, 0.3, -1, 0.6, 0.7, 1.1, DARK]);
  }
  for (let i = 0; i < 4; i++) v.push([0, 5 + i * 1.1, -10 - i * 0.7, 0.45, 1.2, 3.4 - i * 0.5, livery]); // tail fin
  v.push([0, 0.9, 8, 0.3, 1.4, 0.3, DARK], [0, 0.3, 8, 0.6, 0.6, 0.8, DARK]);
  return voxels(v);
}
const propPlane = livery => voxels([[0, 2, 0, 2, 2, 11, livery], [0, 2, 6, 1.4, 1.4, 1.4, WHITE], [0, 2, 7, 4.5, 0.25, 0.2, DARK],
  [0, 2, 7, 0.25, 4, 0.2, DARK], [0, 3.4, 1, 16, 0.35, 2.6, WHITE], [0, 2.9, 2.6, 1.9, 0.8, 1.6, DARK], [0, 2.3, -6.4, 6, 0.25, 1.6, WHITE],
  [0, 3.8, -6.4, 0.3, 2.6, 1.6, WHITE], [-1.4, 0.5, 2, 0.5, 1, 1, DARK], [1.4, 0.5, 2, 0.5, 1, 1, DARK]]);
function coach(color, kind) {
  const v = [[0, 0.6, 0, 2.6, 0.5, 11.6, DARK]];
  for (const z of [-4, 4]) for (const x of [-1.1, 1.1]) v.push([x, 0.35, z, 0.3, 0.7, 2, DARK]);
  if (kind === 'freight') {
    [0xc0392b, 0x2e7d5b, 0xd98c21].forEach((c, i) => v.push([0, 2.1, -3.8 + i * 3.8, 2.8, 2.5, 3.5, c]));
  } else {
    v.push([0, 2.3, 0, 3, 2.9, 11.6, color], [0, 3.9, 0, 2.4, 0.4, 11, GREY]);
    for (const x of [-1.52, 1.52]) for (let z = -4.2; z <= 4.2; z += 1.7) v.push([x, 2.7, z, 0.06, 1, 1.1, DARK]);
    v.push([-1.53, 1.5, 0, 0.06, 0.35, 11.4, WHITE], [1.53, 1.5, 0, 0.06, 0.35, 11.4, WHITE]);
  }
  return voxels(v);
}
const bogies = [...[-4, 4].flatMap(z => [-1.1, 1.1].map(x => [x, 0.35, z, 0.3, 0.7, 2, DARK])), [0, 0.8, 0, 2.6, 0.5, 11.4, DARK], [0, 0.9, 6, 0.4, 0.3, 0.8, GREY]];
const tanker = () => voxels([...bogies, [0, 2.3, 0, 2.2, 2.6, 10, 0x2b2f36], [0, 2.3, 0, 2.8, 1.8, 9.6, 0x2b2f36], [0, 3.75, 0, 1, 0.4, 1.4, 0xf2c230],
  ...[-3.5, 0, 3.5].map(z => [0, 2.3, z, 2.9, 2.75, 0.25, GREY])]);
const hopper = () => voxels([...bogies, [0, 2, 0, 2.9, 1.9, 10.4, 0x7a3b2a], ...[-5, -2.5, 0, 2.5, 5].map(z => [0, 2, z, 3.05, 2, 0.25, 0x5a2a1f]),
  ...[-3.6, -1.2, 1.2, 3.6].map((z, i) => [i % 2 ? 0.3 : -0.3, 3.2, z, 2.1, 0.6 + (i % 3) * 0.2, 2.3, 0x17181b])]);
function engine(color) {
  const v = [[0, 0.6, 0, 2.6, 0.5, 11.6, DARK], [0, 2.3, -1.4, 3, 2.9, 8.8, color], [0, 2, 3.8, 3, 2.3, 1.6, color],
    [0, 1.6, 5.2, 2.8, 1.5, 1.2, color], [0, 3.35, 3.4, 2.7, 0.9, 0.9, DARK], [-0.8, 1.7, 5.85, 0.5, 0.4, 0.1, 0xfff3b0], [0.8, 1.7, 5.85, 0.5, 0.4, 0.1, 0xfff3b0]];
  for (const z of [-4, 4]) for (const x of [-1.1, 1.1]) v.push([x, 0.35, z, 0.3, 0.7, 2, DARK]);
  return voxels(v);
}

export function makeTraffic(scene) {
  const planes = [airliner(0xc62828), airliner(0x1e5aa8), airliner(0xf29f05, 0xdfe6ee), airliner(0x14806f), propPlane(0xd64545), propPlane(0xf2c230)];
  const trains = [[engine(0x1f5fa8), coach(0x1f5fa8)], [engine(0xe8e8e4), coach(0xb3262e)], [engine(0x2f6b3c), coach(0, 'freight'), tanker(), hopper()]];
  const distant = voxels([[0, 0, 0, 2.5, 2.5, 20, WHITE], [0, 0, 0, 22, 0.5, 3.5, GREY], [0, 2.8, -9, 0.5, 4, 3, 0xc62828]]);
  const pool = new Map(), used = new Map();
  // borrow a mesh for this frame; meshes share geometry and are reused
  const show = (geometry, x, y, z, yaw, pitch = 0, scale = 1) => {
    if (!pool.has(geometry)) pool.set(geometry, []);
    const list = pool.get(geometry), n = used.get(geometry) || 0;
    if (!list[n]) { list[n] = new THREE.Mesh(geometry, material); list[n].castShadow = true; list[n].rotation.order = 'YXZ'; scene.add(list[n]); }
    used.set(geometry, n + 1);
    const m = list[n];
    m.visible = true; m.position.set(x, y, z); m.rotation.set(pitch, yaw, 0); m.scale.setScalar(scale);
  };
  const runways = new Map(), sky = [], near = { train: 1e9, plane: 1e9 };
  // push the car out of a long body lying along `yaw`
  const solid = (car, x, y, z, yaw, half, radius, kind) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), along = (car.x - x) * fx + (car.z - z) * fz;
    const t = Math.max(-half, Math.min(half, along)), dx = car.x - x - fx * t, dz = car.z - z - fz * t, d = Math.hypot(dx, dz);
    near[kind] = Math.min(near[kind], Math.hypot(car.x - x, y - car.y, car.z - z));
    if (d >= radius || !d || Math.abs(car.y - y) > 4) return;
    car.x += dx / d * (radius - d); car.z += dz / d * (radius - d); car.vx *= 0.5; car.vz *= 0.5;
  };
  for (let i = 0; i < 16; i++) sky.push({ x: Math.random() * 2400, z: Math.random() * 2400, y: 130 + Math.random() * 120,
    yaw: Math.random() * 6.28, speed: 25 + Math.random() * 30, scale: 0.7 + Math.random() * 0.6 });
  let time = 0, cycles = 0;

  function airports(car) {
    const rx = Math.floor(car.x / 1536), rz = Math.floor(car.z / 1536);
    for (let a = rx - 1; a <= rx + 1; a++) for (let b = rz - 1; b <= rz + 1; b++) {
      const cx = a * 24 + 5, cz = b * 24 + 8;
      if (zone(cx, cz) !== 'runway') continue;
      const x0 = cx * 64, z0 = cz * 64;
      if (Math.hypot(x0 + 320 - car.x, z0 - car.z) > 1400) continue;
      for (let i = 0; i < 4; i++) { show(planes[(Math.abs(a + b) + i) % 4], x0 + 64 * (3 + i) + 32, 0.1, z0 + 148, Math.PI);
        solid(car, x0 + 64 * (3 + i) + 32, 0.1, z0 + 148, Math.PI, 10, 3.4, 'parked'); }
      for (let r = 0; r < 2; r++) {
        const key = `${a},${b},${r}`, z = z0 + 32 + r * 64;
        let f = runways.get(key);
        if (!f) runways.set(key, f = { start: time + Math.random() * 10 });
        if (f.model === undefined || time > f.start + 26) {
          if (f.model !== undefined) f.start = time + CFG.AIRPORT_GAP * (0.4 + Math.random() * 1.2);
          f.model = Math.random() * planes.length | 0; f.landing = Math.random() < 0.5;
        }
        const p = (time - f.start) / 26;
        if (p < 0 || p > 1) continue;
        let x, y = 0.1, pitch = 0;
        if (f.landing) {
          if (p < 0.55) { const q = p / 0.55; x = x0 - 900 + 960 * q; y += 150 * (1 - q) ** 1.6; pitch = -0.04 + 0.12 * (1 - q); }
          else { const q = (p - 0.55) / 0.45; x = x0 + 60 + 520 * (1 - (1 - q) ** 2); }
        } else {
          x = x0 + 20 + 1500 * p * p;
          const air = Math.max(0, x - x0 - 380);
          y += Math.min(240, air * air / 2200); pitch = -Math.min(0.24, air / 900);
        }
        show(planes[f.model], x, y, z, Math.PI / 2, pitch);
        solid(car, x, y, z, Math.PI / 2, 10, 3.4, 'plane');
      }
    }
  }
  function railway(car) {
    const K = Math.round((car.z - 360) / 960), period = 1500, cycle = period / CFG.TRAIN_SPEED + 10;
        for (let k = K - 1; k <= K + 1; k++) for (const dir of [1, -1]) for (let n = 0; n < CFG.TRAINS; n++) {
      const clock = cycles + Math.abs(Math.sin(k * 91.7 + n * 7.3)) + (dir < 0 ? 0.5 : 0), leg = Math.floor(clock);
      const dwell = (3 + 7 * Math.abs(Math.sin(leg * 12.9 + k * 78.2 + dir))) / cycle; // random wait at each station
      const q = Math.max(0, (clock - leg - dwell) / (1 - dwell)), offset = (leg + q * q * (3 - 2 * q)) * dir + n / CFG.TRAINS;
      const m = Math.round((car.x - 60) / period - offset);
      const head = 60 + period * (m + offset), kind = Math.abs((m + k * 2 + n + (dir > 0 ? 0 : 1)) % 3);
      for (let c = 0; c < 4; c++) {
        const u = head - dir * (c * 12.4 - 18.6);
        const at = s => point(1, railPos(360 + k * 960, s) + 2.3 * dir, s);
        const [x, z] = at(u);
        if (Math.hypot(x - car.x, z - car.z) > CFG.RENDER_DISTANCE * 64 + 20 || isAirport(zone(Math.floor(x / 64), Math.floor(z / 64)))) continue;
        const [ax, az] = at(u + dir * 2);
        show(trains[kind][c ? 1 + (c - 1) % (trains[kind].length - 1) : 0], x, 0.36, z, Math.atan2(ax - x, az - z));
        solid(car, x, 0.2, z, Math.atan2(ax - x, az - z), 5, 3.2, 'train');
      }
    }
  }
  return (dt, car) => {
    time += dt;
    near.train = near.plane = 1e9;
    cycles += dt / (1500 / CFG.TRAIN_SPEED + 10);
    used.clear();
    pool.forEach(list => list.forEach(m => m.visible = false));
    airports(car);
    railway(car);
    for (let i = 0; i < CFG.FLIGHTS; i++) { // high flights wrap around you
      const p = sky[i], wrap = v => ((v % 2400) + 2400) % 2400 - 1200;
      p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt;
      show(distant, car.x + wrap(p.x - car.x), p.y, car.z + wrap(p.z - car.z), p.yaw, 0, p.scale);
    }
    return near;
  };
}
