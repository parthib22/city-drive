// Everything in a chunk is instanced from a few shared shapes
import * as THREE from 'three';
import { CFG } from './config.js';
import { chunkRng, heightAt } from './terrain.js';
import { zone, riverDist, mountain, nearWater, isAirport, rural } from './city.js';
import { roadAt, tunnelAt, liftOf, level, line, exists, point, lift, warp, railPos, GAP } from './roads.js';
import { translucent } from './graphics.js';

// Facades and ground detail are drawn by shaders in world metres
const NOISE = `float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9,78.2))) * 43758.5); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+1.0), f.x), f.y); }
`;
function worldShader(m, color, extra = s => s) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vW; varying vec3 vN;\n' + s.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
       vW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;
       vN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);`);
    s.fragmentShader = extra('varying vec3 vW; varying vec3 vN;\nfloat glass = 0.0, lit = 0.0;\n' + NOISE +
      s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + color));
  };
  m.customProgramCacheKey = () => color; // each look needs its own shader program
  return m;
}
const facade = () => worldShader(new THREE.MeshStandardMaterial({ roughness: 0.85 }), `
  float side = step(abs(vN.y), 0.5), u = abs(vN.x) > 0.5 ? vW.z : vW.x;
  vec2 g = vec2(u / 2.6, vW.y / 3.2), f = fract(g), id = floor(g);
  float shop = step(vW.y, 3.2) * side;
  float frame = side * step(0.17,f.x) * step(f.x,0.83) * step(0.26,f.y) * step(f.y,0.84);
  float win = side * step(0.22,f.x) * step(f.x,0.78) * step(0.3,f.y) * step(f.y,0.8);
  win = mix(win, step(0.06,f.x) * step(f.x,0.94) * step(vW.y,2.7) * step(0.4,vW.y), shop);
  glass = win;
  lit = win * step(0.86, hh(id));
  vec3 wall = diffuseColor.rgb * (0.82 + 0.25 * vn(vec2(u, vW.y) * 0.35) + 0.12 * vn(vec2(u, vW.y) * 5.0));
  wall *= 1.0 - side * 0.28 * vn(vec2(u * 2.0, vW.y * 0.12));          // rain streaks
  wall *= mix(1.0, 1.35, side * step(f.y, 0.07));                      // floor ledges
  wall = mix(wall, wall * 0.45, (frame - win) * (1.0 - shop));         // recess around windows
  vec3 pane = mix(vec3(0.015,0.022,0.03), vec3(0.22,0.19,0.15), step(0.75, hh(id + 7.0)) * step(0.55, f.y));
  pane *= 1.0 - 0.7 * step(abs(f.x - 0.5), 0.012);
  diffuseColor.rgb = mix(wall, pane, win) * mix(0.5, 1.0, clamp(vW.y / 5.0, 0.0, 1.0));`,
  s => s.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, glass);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = glass * 0.6;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lit * vec3(0.9,0.6,0.28);'));
// asphalt grain, patches and wear; paving joints on pale flat surfaces
const ground = m => worldShader(m, `
  float up = step(0.5, vN.y), lum = dot(diffuseColor.rgb, vec3(0.333));
  float n = vn(vW.xz * 7.0) * 0.35 + vn(vW.xz * 0.6) * 0.3 + vn(vW.xz * 0.09) * 0.35;
  diffuseColor.rgb *= 0.65 + 0.7 * n;
  vec2 j = fract(vW.xz / 1.2);
  if (up > 0.5 && lum > 0.25 && lum < 0.55) diffuseColor.rgb *= 1.0 - 0.3 * max(step(j.x, 0.03), step(j.y, 0.03));
  if (up > 0.5 && lum > 0.5) diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.25, 0.6, vn(vW.xz * 3.0));`);

export function makeProps() {
  const broken = new Set(), gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const glow = color => new THREE.MeshBasicMaterial({ color });
  const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(0.5, 8, 6);
  const names = ['aR', 'aY', 'aG', 'bR', 'bY', 'bG'], lights = names.map(() => glow(0));
  const kinds = {
    box: [box, ground(std())], bld: [box, facade()], cyl: [new THREE.CylinderGeometry(0.5, 0.5, 1, 8), std()],
    cone: [new THREE.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4), std()],
    tree: [new THREE.ConeGeometry(0.5, 1, 7), translucent(std())],
    lamp: [ball, glow(0xffd890)], ...Object.fromEntries(names.map((n, i) => [n, [ball, lights[i]]]))
  };
  const spawn = (cx, cz) => {
    const S = CFG.CHUNK_SIZE, ox = cx * S, oz = cz * S, rnd = chunkRng(cx, cz), k = zone(cx, cz);
    const list = {}, solids = [], o = new THREE.Object3D(), pick = a => a[(rnd() * a.length) | 0];
    o.rotation.order = 'YXZ';
    // world x, base y, world z, size, colour, heading, pitch
    const add = (type, x, y, z, w, h, d, color = 0xffffff, yaw = 0, tilt = 0, roll = 0) => {
      o.position.set(x, y + h / 2, z); o.scale.set(w, h, d); o.rotation.set(tilt, yaw, roll); o.updateMatrix(); log.push([type, (list[type] ??= []).length]);
      (list[type]).push([o.matrix.clone(), new THREE.Color(color)]);
    };
    let log = [];
    const block = (x, z, w, d, y0, y1) => { const s = { x0: x - w/2, x1: x + w/2, z0: z - d/2, z1: z + d/2, y0, y1 }; solids.push(s); return s; };
    // everything added since log was cleared breaks together
    const fragile = s => { s.parts = log; log = []; }; // close the list
    const inside = (x, z) => x >= ox && x < ox + S && z >= oz && z < oz + S;
    const airport = k === 'runway' || k === 'terminal';

    // roads and railway: short angled segments that follow each curved line
    const run = (axis, c, base, rail, present) => {
      const at = q => rail ? railPos(c, q) : c; // rails wander
      const [u, v] = warp(ox + 32, oz + 32), mid = axis === 0 ? v : axis === 1 ? u : (v - u) * 0.7071;
      const built = q => {
        const [a, b] = point(axis, at(q + 4), q + 4), j = zone(Math.floor(a / S), Math.floor(b / S));
        return present(q) && !isAirport(j);
      };
      for (let t = Math.floor((mid - 80) / 8) * 8; t < mid + 80; t += 8) {
        const a = point(axis, at(t), t), b = point(axis, at(t + 8), t + 8), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
        if (!inside(x, z) || !built(t)) continue;
        const width = !rail && base === 10 && rural(x, z) ? 18 : base;
        const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.6;
        const y = rail ? 0 : liftOf(axis, c, t + 4), slope = rail ? 0 : liftOf(axis, c, t + 8) - liftOf(axis, c, t);
        const tilt = -Math.atan(slope / 8), sx = Math.cos(yaw), sz = -Math.sin(yaw);
        // is this strip on top of a crossing road or rail?
        const crosses = off => !y && [-4, 0, 4].some(q => roadAt(x + sx * off + Math.sin(yaw) * q, z + sz * off + Math.cos(yaw) * q, rail ? 3 : axis).d < 0.5);
        const part = (off, base, w, h, color, d = len) => add('box', x + sx * off, y + base, z + sz * off, w, h, d, color, yaw, tilt);
        const half = width / 2, wet = [-8, -4, 0, 4, 8].some(q => nearWater(x + Math.sin(yaw) * q, z + Math.cos(yaw) * q)), urban = k !== 'country' && k !== 'lake';
        for (const e of [-1, 1]) if (!built(t + e * 8)) { // the road ends: barrier and dead end sign
          const ex = x + Math.sin(yaw) * e * 4, ez = z + Math.cos(yaw) * e * 4;
          if ([2, 8, 14].some(q => roadAt(ex + Math.sin(yaw) * e * q, ez + Math.cos(yaw) * e * q, axis).d < 1) || roadAt(ex, ez, axis).d < 1) continue;
          add('box', ex, 0, ez, width, 1, 0.6, 0xd62828, yaw); add('cyl', ex, 0, ez, 0.3, 4, 0.3, 0x444444);
          add('box', ex, 3, ez, 3, 1.8, 0.3, 0xffd34d, yaw); add('box', ex, 3.7, ez, 2, 0.35, 0.4, 0x14161a, yaw);
          for (let q = -half; q <= half; q += 2) block(ex + sx * q, ez + sz * q, 2, 2, y - 1, y + 3);
        }
        if (rail) {
          part(0, -0.2, 9.6, 0.5, 0xb4b2ac);
          for (const s of [-1, 1]) add('box', x + sx * s * 5.4, y + 0.05, z + sz * s * 5.4, 1.4, 0.2, len, 0xa3a19b, yaw, 0, -s * 0.22);
          for (const s of [-2.3, 2.3]) {
            for (const q of [-2, 2]) add('box', x + sx * s + Math.sin(yaw) * q, 0.26, z + sz * s + Math.cos(yaw) * q, 3, 0.08, 0.7, 0x4a3628, yaw);
            for (const e of [-0.8, 0.8]) part(s + e, 0.31, 0.14, 0.08, 0x70757c);
          }
          if (wet) { // steel truss bridge
            const steel = 0x5b7486;
            for (const s of [-5.8, 5.8]) {
              part(s, 0, 0.5, 0.6, steel); part(s, 7, 0.45, 0.45, steel);
              add('box', x + sx * s - Math.sin(yaw) * 4, 0, z + sz * s - Math.cos(yaw) * 4, 0.4, 7.2, 0.4, steel, yaw);
              add('box', x + sx * s, 3.4, z + sz * s, 0.3, 0.3, 10.6, steel, yaw, (t / 8 & 1 ? 1 : -1) * 0.72);
              for (const q of [-3, -1, 1, 3]) block(x + sx * s + Math.sin(yaw) * q, z + sz * s + Math.cos(yaw) * q, 1.2, 1.2, -1, 5);
            }
            add('box', x, 7.1, z, 12, 0.3, 0.4, steel, yaw);
          }
        } else {
          part(0, -0.35, width, 0.5 + (width === 26 ? 0.03 : width === 18 ? 0.018 : 0.006) + axis * 0.003, 0x4c4c4a);
          for (let lane = -half + 5; lane <= half - 5; lane += 4) if (!crosses(lane)) part(lane, 0.19, 0.12, 0.01, lane === 0 ? 0xffd34d : 0xeeeeee);
          if (!urban && !wet && y < 0.3) for (const s of [-1, 1]) if (!crosses(s * (half - 0.3))) {
            const off = s * (half - 0.3);
            part(off, 0.6, 0.2, 0.35, 0xc9ccd1); part(off, 0.15, 0.25, 0.45, 0x666b73, 0.4);
            for (const n of [-3, -1, 1, 3]) block(x + sx * off + Math.sin(yaw) * n * len / 8, z + sz * off + Math.cos(yaw) * n * len / 8, 1.2, 1.2, y - 1, y + 3);
          }
          if (urban && !wet && y < 0.3) for (const s of [-1, 1]) if (!crosses(s * (half + 1.6))) part(s * (half + 1.6), -0.3, 3, 0.55, 0x99958c);
          if (width < 26 && urban && y < 0.3 && Math.abs(t % 32) < 8 && !wet && !crosses(half + 2.8)) {
            const lx = x + sx * (half + 2.8), lz = z + sz * (half + 2.8);
            log = []; add('cyl', lx, 0, lz, 0.3, 6, 0.3, 0x555b66); add('lamp', lx, 5.8, lz, 0.9, 0.9, 0.9); fragile(block(lx, lz, 0.5, 0.5));
          }
        }
        if (!rail && (wet || y > 1)) for (const s of [-1, 1]) for (const n of [-3, -1, 1, 3]) {
          const q = n * len / 8, px = x + sx * s * half + Math.sin(yaw) * q, pz = z + sz * s * half + Math.cos(yaw) * q;
          if (!y && roadAt(px, pz, axis).d < -0.2) continue;
          add('box', px, y + slope * n / 8 + 0.1, pz, 0.4, 1.1, len / 4 + 1.2, 0xb23a2e, yaw, tilt);
          block(px, pz, 2, 2, y < 3.5 ? -1 : y - 1.5, y + 3);
        }
        if ((y > 3 || wet) && t % 24 === 0 && roadAt(x, z, axis).d > 3 && // no pillar through a road below
           (wet || Math.abs(warp(x, z)[1] - railPos(warp(x, z)[1], warp(x, z)[0])) > 14)) {
          add('cyl', x, wet ? -6 : 0, z, 2.2, (wet ? 5.6 : -0.4) + y, 2.2, 0x8a8780);
          block(x, z, 2.2, 2.2, -8, y - 1.5);
        }
        if (!rail && width > 10 && axis === 0 && tunnelAt(x, z)) {
          const reach = half + 1.5;
          for (const s of [-1, 1]) {
            part(s * reach, 0, 1.2, 8.5, 0x8a8780);
            for (const q of [-3, -1, 1, 3]) block(x + sx * s * reach + Math.sin(yaw) * q, z + sz * s * reach + Math.cos(yaw) * q, 2, 2);
          }
          part(0, 8.5, reach * 2 + 1.2, 1, 0x55534f);
          if (t % 16 === 0) add('lamp', x, 8, z, 1, 0.5, 1);
          const ends = [-8, 8].some(q => !tunnelAt(x + Math.sin(yaw) * q, z + Math.cos(yaw) * q));
          if (ends) { part(0, 8.5, reach * 2 + 5, 7, 0x6e675c, 2.5); for (const q of [-1, 1]) part(q * (reach + 1.8), 0, 3, 9, 0x6e675c, 2.5); }
        }
      }
    };
    const roadAtGround = (x, z, axis) => { const r = roadAt(x, z); return r.axis === axis; }; // no pillar in a crossing road
    const [u, v] = warp(ox + 32, oz + 32);
    for (let axis = 0; axis < 3; axis++) {
      const c = axis === 0 ? u : axis === 1 ? v : (u + v) * 0.7071, n = Math.round((c - (axis === 2 ? 300 : 0)) / GAP[axis]);
      for (let i = n - 1; i <= n + 1; i++) run(axis, line(axis, i).pos, line(axis, i).width, false, t => exists(axis, i, t));
    }
    run(1, v, 10, true, () => true);

    // junction design: yellow box, stop lines and zebra crossings on all four arms
    for (let i = Math.round(u / GAP[0]) - 1; i <= Math.round(u / GAP[0]) + 1; i++)
      for (let j = Math.round(v / GAP[1]) - 1; j <= Math.round(v / GAP[1]) + 1; j++) {
        const A = line(0, i), B = line(1, j), [x, z] = point(0, A.pos, B.pos);
        if (!inside(x, z) || airport || !exists(0, i, B.pos) || !exists(1, j, A.pos) || tunnelAt(x, z) || level(i, j)) continue;
        if (rural(x, z)) { A.width = Math.max(18, A.width); B.width = Math.max(18, B.width); }
        const foot = k !== 'country' && k !== 'lake' && !nearWater(x, z);
        const n = point(0, A.pos, B.pos + 4), e = point(1, B.pos, A.pos + 4);
        const arm = (to, half, reach) => {
          const yaw = Math.atan2(to[0] - x, to[1] - z), f = Math.sin(yaw), g = Math.cos(yaw);
          const mark = (side, along, w, l, color, y = 0.2) => add('box', x + g * side + f * along, y, z - f * side + g * along, w, 0.01, l, color, yaw);
          for (const s of [-1, 1]) {
            mark(s * (half - 0.8), 0, 0.25, reach * 2 - 1.6, 0xffd34d);           // yellow box
            for (let q = -half + 1; q <= half - 1; q += 1.6) if (foot) mark(q, s * (reach + 5), 0.8, 2.6, 0xeeeeee, 0.23); // zebra
            mark(-s * half / 2, s * (reach + 7.4), half - 0.6, 0.4, 0xeeeeee);       // stop line
          }
          for (const t of [-1, 1]) add('box', x, 0.2, z, 0.2, 0.01, Math.hypot(half, reach) * 2 - 2.4, 0xffd34d, yaw + t * Math.atan2(half, reach));
        };
        arm(n, A.width / 2, B.width / 2);
        const yaw = Math.atan2(e[0] - x, e[1] - z), f = Math.sin(yaw), g = Math.cos(yaw), half = B.width / 2, reach = A.width / 2;
        for (const s of [-1, 1]) {
          add('box', x + g * s * (half - 0.8), 0.2, z - f * s * (half - 0.8), 0.25, 0.01, reach * 2 - 1.6, 0xffd34d, yaw);
          for (let q = -half + 1; q <= half - 1; q += 1.6) if (foot) add('box', x + g * q + f * s * (reach + 5), 0.23, z - f * q + g * s * (reach + 5), 0.8, 0.01, 2.6, 0xeeeeee, yaw);
          add('box', x - g * s * half / 2 + f * s * (reach + 7.4), 0.2, z + f * s * half / 2 + g * s * (reach + 7.4), half - 0.6, 0.01, 0.4, 0xeeeeee, yaw);
        }
      }

    // signals and zebra crossings where north-south and east-west roads meet
    for (let i = Math.round(u / GAP[0]) - 1; i <= Math.round(u / GAP[0]) + 1; i++)
      for (let j = Math.round(v / GAP[1]) - 1; j <= Math.round(v / GAP[1]) + 1; j++) {
        const A = line(0, i), B = line(1, j), [x, z] = point(0, A.pos, B.pos);
        if (rural(x, z)) { A.width = Math.max(18, A.width); B.width = Math.max(18, B.width); }
        if (!inside(x, z) || airport || level(i, j) || k === 'sea' || k === 'country' || A.width > 20 || !exists(0, i, B.pos) || !exists(1, j, A.pos) || riverDist(x, z) < 1.6 || mountain(x, z) > 10) continue;
        const ax = A.width / 2 + 1, bz = B.width / 2 + 1;
        for (const [s, g] of [[1, 'a'], [-1, 'b']]) {
          const px = x + s * ax, pz = z + s * bz, hx = px - s * 4;
          log = []; add('cyl', px, 0, pz, 0.35, 6.6, 0.35, 0x2b2f36); add('box', px - s * 2, 6.3, pz, 4, 0.2, 0.2, 0x2b2f36); add('box', hx, 5.6, pz, 2.2, 0.7, 0.7, 0x14161a);
          ['R', 'Y', 'G'].forEach((l, n) => add(g + l, hx - 0.65 + n * 0.65, 5.7, pz, 0.5, 0.5, 0.9));
          fragile(block(px, pz, 0.6, 0.6));
        }
      }

    const plane = (x, y, z, yaw, tail) => {
      const f = Math.sin(yaw), g = Math.cos(yaw), at = (d, b, w, h, l, c) => add('box', x + f * d, y + b, z + g * d, w, h, l, c, yaw);
      add('cyl', x, y + 1, z, 3, 20, 3, 0xf4f4f4, yaw, Math.PI / 2);
      add('cyl', x + f * 11, y + 9, z + g * 11, 2.6, 4, 2.6, 0x9fb3c8, yaw, Math.PI / 2);
      at(0, 10.3, 22, 0.4, 4, 0xdddddd); at(-9, 11, 9, 0.3, 2.2, 0xdddddd); at(-9.5, 12, 0.4, 4.5, 2.5, tail);
      for (const s of [-6, 6]) add('cyl', x + g * s, y + 9, z - f * s, 1.3, 4, 1.3, 0x666b73, yaw, Math.PI / 2);
      if (!y) block(x, z, 4, 4);
    };
    if (k === 'runway') {
      add('box', ox + 32, 0, oz + 32, 64, 0.1, 40, 0x2c2e33);
      for (let x = 4; x < 64; x += 16) add('box', ox + x + 3, 0.1, oz + 32, 8, 0.04, 0.9);
      for (let x = 4; x < 64; x += 10) for (const z of [11.5, 52.5]) add('lamp', ox + x, 0, oz + z, 0.7, 0.7, 0.7);
      if (rnd() < 0.3) plane(ox + 30, rnd() < 0.5 ? 0 : 20, oz + 32, Math.PI / 2, 0x2b6cb0);
    } else if (k === 'terminal') {
      add('bld', ox + 32, 0, oz + 50, 52, 10, 14, 0xd5e3ee); block(ox + 32, oz + 50, 52, 14);
      if (zone(cx - 1, cz) !== 'terminal') add('cyl', ox + 58, 0, oz + 20, 4, 28, 4, 0xc7c2b8); if (zone(cx - 1, cz) !== 'terminal') add('bld', ox + 58, 28, oz + 20, 9, 4, 9, 0x8fd0e8); block(ox + 58, oz + 20, 4, 4);
      for (const x of [14, 40]) plane(ox + x, 0, oz + 24, 0, pick([0xd62828, 0x2a9d8f, 0xf4a261]));
    } else if (k !== 'sea' && k !== 'airfield') {
      // railway station: platforms, canopy, hall and a waiting train
      const su = Math.round(u / 1500) * 1500 + 60, [sx, sz] = point(1, railPos(v, su), su);
      const clearOfRoads = () => { const [a, b] = point(1, railPos(v, su + 8), su + 8), h = Math.atan2(a - sx, b - sz);
        return [-20, -10, 0, 10, 20].every(d => [-9, 0, 9, 15, 20].every(s => roadAt(sx + Math.cos(h) * s + Math.sin(h) * d, sz - Math.sin(h) * s + Math.cos(h) * d, 3).d > 1)); };
      if (inside(sx, sz) && clearOfRoads() && [-40, -20, 0, 20, 40].every(d => !nearWater(sx + d, sz)) && riverDist(sx, sz) > 1.8 && mountain(sx, sz) < 2) {
        const b = point(1, railPos(v, su + 8), su + 8), yaw = Math.atan2(b[0] - sx, b[1] - sz);
        const at = (side, d, base, w, h, l, c, type = 'box') => add(type, sx + Math.cos(yaw) * side + Math.sin(yaw) * d, base, sz - Math.sin(yaw) * side + Math.cos(yaw) * d, w, h, l, c, yaw);
        for (const s of [-7, 7]) { at(s, 0, 0, 4, 0.6, 40, 0x99958c); at(s, 0, 4.2, 4.5, 0.3, 30, 0xa9503c); for (const d of [-12, 0, 12]) at(s, d, 0.6, 0.3, 3.6, 0.3, 0x444a55); }
        at(15, 0, 0, 9, 8, 24, 0xe8d5b7, 'bld'); block(sx + Math.cos(yaw) * 15, sz - Math.sin(yaw) * 15, 12, 20);
        for (const d of [-13, 0, 13]) at(2.3, d, 0.4, 3.6, 3.6, 12, d > 0 ? 0xd62828 : 0x2b6cb0, 'bld');
      }
      const style = { downtown: [10, 18, 22, 70], midrise: [9, 15, 8, 20], houses: [7, 10, 4, 5], docks: [9, 14, 4, 5] }[k];
      const placed = [], colors = [0x7fa8c9, 0xc96f53, 0xc7c2b8, 0xd9a441, 0x8a9a86, 0x5e7896, 0xf1ede4];
      const clear = (x, z, r) => roadAt(x, z).d > r && !nearWater(x, z) && !mountain(x, z) && !placed.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r);
      if (style) for (const axis of [0, 1]) {
        const mid = axis ? u : v, n = Math.round((axis ? v : u) / GAP[axis]);
        for (let i = n - 1; i <= n + 1; i++) {
          const l = line(axis, i);
          if (!exists(axis, i, mid)) continue;
          for (let t = Math.floor((mid - 80) / 16) * 16; t < mid + 80;) {
            const len = style[0] + rnd() * (style[1] - style[0]), deep = style[0] + rnd() * 3;
            for (const side of [-1, 1]) for (const row of [0, 1]) {
              const off = l.pos + side * (l.width / 2 + 4 + deep / 2 + row * (style[1] + 1));
              const [x, z] = point(axis, off, t + len / 2), ahead = point(axis, off, t + len / 2 + 2);
              const yaw = Math.atan2(ahead[0] - x, ahead[1] - z), cs = Math.cos(yaw), sn = Math.sin(yaw), r = Math.min(len, deep) / 2;
              const corners = [-1, 1].every(p => [-1, 1].every(q => roadAt(x + cs * p * deep / 2 + sn * q * len / 2, z - sn * p * deep / 2 + cs * q * len / 2).d > 1.5));
              if (!inside(x, z) || !corners || !clear(x, z, r)) continue;
              placed.push([x, z, r]);
              const h = style[2] + rnd() * rnd() * (style[3] - style[2]), color = pick(colors);
              log = []; add('bld', x, 0, z, deep, h, len, color, yaw);
              const solid = block(x, z, Math.abs(cs) * deep + Math.abs(sn) * len, Math.abs(sn) * deep + Math.abs(cs) * len);
              if (k === 'houses') { add('cone', x, h, z, deep * 1.35, 3, len * 1.35, pick([0xa9503c, 0x4a5568]), yaw); }
              else if (h > 40) add('bld', x, h, z, deep * 0.6, h * 0.3, len * 0.6, color, yaw);
            }
            t += len + 0.8;
          }
        }
      }
      const trees = k === 'park' ? 45 : k === 'country' ? 14 : k === 'houses' ? 6 : 0;
      for (let n = 0; n < trees; n++) {
        const x = ox + rnd() * 64, z = oz + rnd() * 64;
        if (!clear(x, z, 3)) continue;
        log = []; add('cyl', x, 0, z, 0.8, 2.5, 0.8, 0x6b4a32); add('tree', x, 2, z, 4, 5, 4, 0x3f7a42); fragile(block(x, z, 1, 1));
      }
    }

    const meshes = Object.entries(list).map(([type, items]) => {
      const lit = /lamp|^[ab][RYG]$/.test(type), m = new THREE.InstancedMesh(...kinds[type], items.length);
      items.forEach(([matrix, color], i) => { m.setMatrixAt(i, matrix); if (!lit) m.setColorAt(i, color); });
      m.castShadow = m.receiveShadow = !lit;
      m.computeBoundingSphere();
      m.userData.type = type;
      return m;
    });
    const byType = Object.fromEntries(meshes.map(m => [m.userData.type, m]));
    for (const s of solids) {
      if (!s.parts) continue;
      const id = Math.round(s.x0) + ',' + Math.round(s.z0);
      const hide = () => { s.dead = true; for (const [t, i] of s.parts) { byType[t].setMatrixAt(i, gone); byType[t].instanceMatrix.needsUpdate = true; } };
      if (broken.has(id)) hide();
      else s.smash = () => { broken.add(id); hide(); return list[s.parts[0][0]][s.parts[0][1]][1]; };
    }
    return { meshes, solids };
  };
  const on = [0xff2a1f, 0xffb000, 0x2bff66], off = [0x3a0b08, 0x3a2a05, 0x07300f];
  const signals = t => lights.forEach((m, i) => {
    const s = (t + (i < 3 ? 0 : 7)) % 14, active = s < 5 ? 2 : s < 7 ? 1 : 0; // green, amber, red
    m.color.setHex(i % 3 === active ? on[i % 3] : off[i % 3]);
  });
  return { spawn, signals };
}
