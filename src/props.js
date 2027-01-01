// Everything in a chunk is instanced from a few shared shapes
import * as THREE from 'three';
import { CFG } from './config.js';
import { chunkRng, heightAt } from './terrain.js';
import { zone, riverDist, mountain, nearWater, isAirport, rural, link, connector, keepDry } from './city.js';
import { roadAt, tunnelAt, liftOf, level, line, exists, point, lift, warp, railPos, GAP } from './roads.js';
import { translucent } from './graphics.js';
import { voxels } from './traffic.js';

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
  vec2 g = vec2(u / 4.0, vW.y / 5.0), f = fract(g), id = floor(g);
  float shop = step(vW.y, 5.0) * side;
  float frame = side * step(0.17,f.x) * step(f.x,0.83) * step(0.26,f.y) * step(f.y,0.84);
  float win = side * step(0.22,f.x) * step(f.x,0.78) * step(0.3,f.y) * step(f.y,0.8);
  win = mix(win, step(0.06,f.x) * step(f.x,0.94) * step(vW.y,4.3) * step(0.5,vW.y), shop);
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
  const leafy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const bark = 0x6b4a32, cube = (x, y, z, w, h, color) => [x, y, z, w, h, w, color];
  const kinds = {
    vegA: [voxels([cube(0, 1.6, 0, 0.8, 3.2, bark), cube(0, 4.4, 0, 3.6, 2.6, 0x3f7a42), cube(1.7, 3.8, 0.6, 2, 1.8, 0x4f9150), cube(-1.6, 4, -0.7, 2.2, 2, 0x356b39), cube(0.2, 6.2, -0.2, 2.2, 1.6, 0x5a9c55)]), leafy],
    vegB: [voxels([cube(0, 1, 0, 0.7, 2, bark), ...[4.2, 3.4, 2.6, 1.8, 1].map((w, i) => cube(0, 2.4 + i * 1.2, 0, w, 1.2, i % 2 ? 0x2f5d3a : 0x27512f))]), leafy],
    vegC: [voxels([cube(0, 2.4, 0, 0.45, 4.8, 0xe5e1d6), cube(0, 5.4, 0, 2.2, 1.8, 0x8fae3f), cube(0.5, 6.7, 0.3, 1.4, 1.2, 0xa9bf4a), cube(-0.8, 4.4, 0.4, 1.2, 1, 0x7f9f38)]), leafy],
    vegD: [voxels([cube(0, 0.7, 0, 2, 1.4, 0x47803f), cube(1.2, 0.45, 0.5, 1.2, 0.9, 0x5a9148), cube(-1, 0.5, -0.6, 1.3, 1, 0x3a6d35)]), leafy],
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
        const meets = (off, ignoreOverhead) => !y && [-4, 0, 4].some(q => {
          if (connector(x + sx * off + Math.sin(yaw) * q, z + sz * off + Math.cos(yaw) * q, 1)) return true;
          const r = roadAt(x + sx * off + Math.sin(yaw) * q, z + sz * off + Math.cos(yaw) * q, rail ? 3 : axis);
          if (r.d >= 0.5) return false;
          if (!ignoreOverhead || r.axis > 1) return true;
          const across = r.axis ? r.v : r.u;
          return liftOf(r.axis, line(r.axis, Math.round(across / GAP[r.axis])).pos, r.axis ? r.u : r.v) < 3;
        });
        const crosses = off => meets(off, true);
        const part = (off, base, w, h, color, d = len) => add('box', x + sx * off, y + base, z + sz * off, w, h, d, color, yaw, tilt);
        const half = width / 2, wet = [-8, -4, 0, 4, 8].some(q => nearWater(x + Math.sin(yaw) * q, z + Math.cos(yaw) * q)), urban = k !== 'country' && k !== 'lake';
        for (const e of [-1, 1]) if (!built(t + e * 8)) {
          const field = [[40, 0], [-40, 0], [0, 40], [0, -40]].some(([a, b]) => isAirport(zone(Math.floor((x + a) / S), Math.floor((z + b) / S))));
          if (field && !rail) continue; // the road ends: barrier and dead end sign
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
            
            for (const e of [-0.8, 0.8]) part(s + e, 0.28, 0.28, 0.24, 0x1b1d22);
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
          part(0, -0.35, width, 0.5 + (width === 39 ? 0.03 : width === 27 ? 0.018 : 0.006) + axis * 0.003, 0x4c4c4a);
          for (let lane = -half + 7.5; lane <= half - 7.5; lane += 6) if (!crosses(lane)) part(lane, 0.19, 0.12, 0.01, lane === 0 ? 0xffd34d : 0xeeeeee);
          if (!urban && !wet && y < 0.3) for (const s of [-1, 1]) if (!crosses(s * (half - 0.3))) {
            const off = s * (half - 0.3);
            part(off, 0.6, 0.2, 0.35, 0xc9ccd1); part(off, 0.15, 0.25, 0.45, 0x666b73, 0.4);
            for (const n of [-3, -1, 1, 3]) block(x + sx * off + Math.sin(yaw) * n * len / 8, z + sz * off + Math.cos(yaw) * n * len / 8, 1.2, 1.2, y - 1, y + 3);
          }
          if (urban && !wet && y < 0.3) for (const s of [-1, 1]) if (!crosses(s * (half + 1.6))) part(s * (half + 1.6), -0.3, 3, 0.55, 0x99958c);
          if (width < 39 && urban && y < 0.3 && Math.abs(t % 32) < 8 && !wet && !meets(half + 2.8)) {
            const lx = x + sx * (half + 2.8), lz = z + sz * (half + 2.8);
            log = []; add('cyl', lx, 0, lz, 0.3, 6, 0.3, 0x555b66); add('lamp', lx, 5.8, lz, 0.9, 0.9, 0.9); fragile(block(lx, lz, 0.5, 0.5));
          }
        }
        if (!rail && (wet || y > 1)) for (const s of [-1, 1]) for (const n of [-3, -1, 1, 3]) {
          const q = n * len / 8, px = x + sx * s * half + Math.sin(yaw) * q, pz = z + sz * s * half + Math.cos(yaw) * q;
          if (!y && (roadAt(px, pz, axis).d < -0.2 || connector(px, pz, 1))) continue;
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
        if (!inside(x, z) || airport || level(i, j) || k === 'sea' || k === 'country' || A.width > 30 || !exists(0, i, B.pos) || !exists(1, j, A.pos) || riverDist(x, z) < 1.6 || mountain(x, z) > 10) continue;
        const ax = A.width / 2 + 1, bz = B.width / 2 + 1;
        for (const [sa, sb, g] of [[1, 1, 'a'], [-1, -1, 'a'], [1, -1, 'b'], [-1, 1, 'b']]) {
          const px = x + sa * ax, pz = z + sb * bz, dx = g === 'a' ? -sa : 0, dz = g === 'b' ? -sb : 0, hx = px + dx * 5, hz = pz + dz * 5;
          log = []; add('cyl', px, 0, pz, 0.45, 8, 0.45, 0x2b2f36); add('box', px + dx * 2.5, 7.7, pz + dz * 2.5, dx ? 5 : 0.25, 0.25, dz ? 5 : 0.25, 0x2b2f36);
          add('box', hx, 6.8, hz, dx ? 2.4 : 0.8, 0.8, dz ? 2.4 : 0.8, 0x14161a);
          ['R', 'Y', 'G'].forEach((l, n) => add(g + l, hx + (dx ? (n - 1) * 0.7 : 0), 6.9, hz + (dz ? (n - 1) * 0.7 : 0), dx ? 0.55 : 1, 0.55, dz ? 0.55 : 1));
          fragile(block(px, pz, 0.7, 0.7));
        }
      }

    if (k === 'runway') {
      add('box', ox + 32, 0, oz + 32, 64, 0.1, 40, 0x2c2e33);
      for (let x = 4; x < 64; x += 16) add('box', ox + x + 3, 0.1, oz + 32, 8, 0.04, 0.9);
      for (let x = 4; x < 64; x += 10) for (const z of [11.5, 52.5]) add('lamp', ox + x, 0, oz + z, 0.7, 0.7, 0.7);
      
    } else if (k === 'terminal') {
      add('bld', ox + 32, 0, oz + 50, 52, 10, 14, 0xd5e3ee); block(ox + 32, oz + 50, 52, 14);
      add('box', ox + 32, 10, oz + 49, 58, 0.8, 18, 0xe9edf0); add('box', ox + 32, 0, oz + 50, 53, 0.8, 15, 0x333437);
      for (let x = 7; x <= 57; x += 6.25) { add('box', ox + x, 0, oz + 41.5, 0.6, 10, 0.6, 0xdfe3e8); add('box', ox + x, 10.8, oz + 50, 3, 1, 5, 0x8a8f98); }
      for (const x of [14, 40]) { add('box', ox + x, 3.4, oz + 37, 3, 2.6, 12, 0xb8bec6); add('cyl', ox + x, 0, oz + 32, 1, 3.4, 1, 0x555b66); }
      if (zone(cx - 1, cz) !== 'terminal') add('cyl', ox + 58, 0, oz + 20, 4, 28, 4, 0xc7c2b8); if (zone(cx - 1, cz) !== 'terminal') add('bld', ox + 58, 28, oz + 20, 9, 4, 9, 0x8fd0e8); block(ox + 58, oz + 20, 4, 4);
      block(ox + 32, oz + 20, 5, 22); // the parked airliner drawn by traffic.js
    } else if (k !== 'sea' && k !== 'airfield') {
      // railway station: platforms, canopy, hall and a waiting train
      const su = Math.round(u / 1500) * 1500 + 60, [sx, sz] = point(1, railPos(v, su), su);
      const clearOfRoads = () => { const [a, b] = point(1, railPos(v, su + 8), su + 8), h = Math.atan2(a - sx, b - sz);
        return [-20, -10, 0, 10, 20].every(d => [-9, 0, 9, 15, 20].every(s => roadAt(sx + Math.cos(h) * s + Math.sin(h) * d, sz - Math.sin(h) * s + Math.cos(h) * d, 3).d > 1)); };
      if (inside(sx, sz) && clearOfRoads() && [-40, -20, 0, 20, 40].every(d => !nearWater(sx + d, sz)) && riverDist(sx, sz) > 1.8 && mountain(sx, sz) < 2) {
        const b = point(1, railPos(v, su + 8), su + 8), yaw = Math.atan2(b[0] - sx, b[1] - sz);
        const at = (side, d, base, w, h, l, c, type = 'box') => add(type, sx + Math.cos(yaw) * side + Math.sin(yaw) * d, base, sz - Math.sin(yaw) * side + Math.cos(yaw) * d, w, h, l, c, yaw);
        for (const s of [-7, 7]) { at(s, 0, 0, 4, 0.6, 40, 0x99958c); at(s, 0, 4.2, 4.5, 0.3, 30, 0xa9503c); for (const d of [-12, 0, 12]) at(s, d, 0.6, 0.3, 3.6, 0.3, 0x444a55); }
        at(15, 0, 0, 9, 10, 24, 0x8c3b2e, 'bld'); at(15, 0, 10, 10.5, 0.8, 25.5, 0x3a3f47); at(15, 0, 10.8, 4, 8, 4, 0xcdbfa3); at(15, 0, 18.8, 5, 3, 5, 0x3a3f47, 'cone');
        at(12.9, 0, 15, 0.2, 2, 2, 0xf5f2e8); at(10, 0, 4.6, 2.5, 0.35, 24, 0x2f4f3f);
        for (let d = -11; d <= 11; d += 5.5) { at(9, d, 0, 0.4, 4.6, 0.4, 0xe4e0d6); at(7, d, 0.6, 0.9, 0.7, 2.4, 0x6e4a3a); }
        for (const s of [-9.5, 9]) at(s, 17, 0, 0.8, 9, 0.8, 0x555b66); at(0, 17, 9, 20, 0.6, 3, 0x555b66); at(0, 17, 9.6, 20, 1.2, 0.2, 0x8a8f98); block(sx + Math.cos(yaw) * 15, sz - Math.sin(yaw) * 15, 12, 20);
        
      }
      const style = { downtown: [14, 22, 40, 110], midrise: [12, 19, 15, 35], houses: [8, 11, 5, 5], docks: [11, 16, 10, 10] }[k];
      const placed = [], colors = [0x8c3b2e, 0x6e4a3a, 0xa65a40, 0xcdbfa3, 0xb9b3a6, 0x5f7f8f, 0x3f5566, 0xe4e0d6];
      const clear = (x, z, r) => roadAt(x, z).d > r && !connector(x, z, r) && !nearWater(x, z) && !mountain(x, z) && !placed.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r);
      if (style) for (const axis of [0, 1]) {
        const mid = axis ? u : v, n = Math.round((axis ? v : u) / GAP[axis]);
        for (let i = n - 1; i <= n + 1; i++) {
          const l = line(axis, i);
          if (!exists(axis, i, mid)) continue;
          for (let t = Math.floor((mid - 80) / 16) * 16; t < mid + 80;) {
            const len = style[0] + rnd() * (style[1] - style[0]), deep = style[0] + rnd() * 3;
            for (const side of [-1, 1]) for (const row of k === 'houses' ? [0] : [0, 1]) {
              const off = l.pos + side * (l.width / 2 + (k === 'houses' ? 14 : 5) + deep / 2 + row * (style[1] + 1));
              const [x, z] = point(axis, off, t + len / 2), ahead = point(axis, off, t + len / 2 + 2);
              const yaw = Math.atan2(ahead[0] - x, ahead[1] - z), cs = Math.cos(yaw), sn = Math.sin(yaw), r = Math.min(len, deep) / 2;
              const corners = [-1, 1].every(p => [-1, 1].every(q => roadAt(x + cs * p * deep / 2 + sn * q * len / 2, z - sn * p * deep / 2 + cs * q * len / 2).d > 3));
              if (!inside(x, z) || !corners || !clear(x, z, r)) continue;
              placed.push([x, z, r]);
              const h = 5 * Math.round((style[2] + rnd() * rnd() * (style[3] - style[2])) / 5), color = pick(colors), kind = rnd();
              // a voxel at (across, base, along) in the building's own frame
              const vox = (a, y, b, w, t, d, col, type = 'box') => add(type, x + cs * a + sn * b, y, z - sn * a + cs * b, w, t, d, col, yaw);
              const front = -side * deep / 2;
              log = []; add('bld', x, 0, z, deep, h, len, color, yaw);
              const solid = block(x, z, Math.abs(cs) * deep + Math.abs(sn) * len, Math.abs(sn) * deep + Math.abs(cs) * len);
              if (k === 'houses') { add('cone', x, h, z, deep * 1.35, 4, len * 1.35, pick([0xa9503c, 0x4a5568]), yaw); }
              if (k !== 'houses') {
                vox(0, 0, 0, deep + 0.8, 0.7, len + 0.4, 0x333437);
                const out = front - side * 1.5;
                add('box', x + cs * out, 0.12, z - sn * out, 2.4, 0.2, len, 0x404145, yaw, 0, side * 0.2);
              }
              if (k === 'houses') { // house with lawn, driveway and path
                vox(0, 0, 0, deep + 12, 0.1, len + 10, 0x5d8a3c); vox(front - side * 4, 0.04, len * 0.4, 9, 0.12, 3.2, 0x55565a); vox(front - side * 4, 0.05, 0, 9, 0.12, 1.3, 0xc9c4b8);
                vox(front, 0, 0, 0.3, 3, 1.6, 0x5a3a28); vox(front * 1.15, 0, 0, 1.2, 0.3, 3, 0x8a8780); vox(deep * 0.2, h, len * 0.25, 1, 3.6, 1, 0x7a4a3a);
              } else if (kind < 0.02) { // church with steeple
                vox(0, h, -len * 0.3, 4, 10, 4, 0xd8d2c4); vox(0, h + 10, -len * 0.3, 5, 6, 5, 0x4a5568, 'cone'); vox(0, h + 16, -len * 0.3, 0.3, 3, 0.3, 0xd9a441); vox(0, h + 17.6, -len * 0.3, 0.3, 0.3, 1.8, 0xd9a441);
              } else if (kind < 0.4) { // flats with balconies and a roof tank
                for (let y = 5; y < h; y += 5) for (const b of [-len * 0.28, len * 0.28]) { vox(front * 1.12, y, b, 1.4, 0.25, len * 0.34, 0xcfcac0); vox(front * 1.25, y + 0.25, b, 0.15, 1.2, len * 0.34, 0x444a55); }
                for (const a of [-1, 1]) vox(a, h, 2, 0.4, 2, 0.4, 0x555555); vox(0, h + 2, 2, 4, 3, 4, 0x2f3640, 'cyl');
              } else if (kind < 0.65) { // shop with striped awning and sign
                for (let i = 0; i < 6; i++) vox(front * 1.15, 4, (i - 2.5) * len / 6.5, 2, 0.3, len / 6.5, i % 2 ? 0xf1ede4 : 0xc0392b);
                vox(front * 1.04, 5, 0, 0.4, 1.6, len * 0.7, pick(colors)); vox(0, h, 0, deep * 0.5, 1.5, len * 0.4, 0x8a8780);
              } else { // office: setback crown, ledges, plant and mast
                for (let y = 15; y < h; y += 20) vox(0, y, 0, deep + 0.8, 0.5, len + 0.8, 0xbdb8ad);
                vox(0, h, 0, deep * 0.65, 10, len * 0.65, color, 'bld'); vox(deep * 0.15, h + 10, 0, 2, 1.5, 3, 0x777c85); vox(0, h + 10, -len * 0.15, 0.3, 8, 0.3, 0x999999);
              }
              if (k !== 'houses') for (const a of [-1, 1]) vox(a * (deep / 2 - 0.2), h, 0, 0.4, 1, len, 0x66605a);
            }
            t += len + (k === 'houses' ? 14 : 0.8);
          }
        }
      }
      const trees = k === 'park' ? 80 : k === 'country' || k === 'lake' ? 45 : k === 'houses' ? 14 : 0;
      for (let n = 0; n < trees; n++) {
        const x = ox + rnd() * 64, z = oz + rnd() * 64;
        if (!clear(x, z, 3)) continue;
        log = []; const size = 0.7 + rnd() * 0.8; add('veg' + 'ABCD'[(rnd() * 4) | 0], x, heightAt(x, z) - size / 2 - 0.1, z, size, size, size); fragile(block(x, z, 1, 1));
      }
    }

    const way = link(Math.floor(ox / 1536), Math.floor(oz / 1536));
    const crossing = way && way.z >= oz && way.z < oz + S;
    if (crossing && ox + S > way.x0 && ox < way.x1) {
      const a = Math.max(ox, way.x0), b = Math.min(ox + S, way.x1);
      add('box', (a + b) / 2, -0.3, way.z, b - a, 0.52, 24, 0x4c4c4a);
      for (const dz of [-6, 0, 6]) add('box', (a + b) / 2, 0.23, way.z + dz, b - a, 0.01, 0.2, dz ? 0xeeeeee : 0xffd34d);
    }
    if (!rural(ox + 32, oz + 32) && !isAirport(k) && k !== 'sea') {
      const edge = (x, z) => keepDry(x, z) ? 0.6 : Math.min(2, riverDist(x, z) - 1.2), grid = [];
      for (let i = 0; i <= 16; i++) { grid[i] = []; for (let j = 0; j <= 16; j++) grid[i][j] = edge(ox + i * 4, oz + j * 4); }
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
        const v = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
        const at = [[0, 0], [4, 0], [4, 4], [0, 4]], cuts = [];
        for (let e = 0; e < 4; e++) {
          const f = (e + 1) % 4;
          if ((v[e] < 0) === (v[f] < 0)) continue;
          const t = v[e] / (v[e] - v[f]);
          cuts.push([ox + i * 4 + at[e][0] + (at[f][0] - at[e][0]) * t, oz + j * 4 + at[e][1] + (at[f][1] - at[e][1]) * t]);
        }
        const gx = v[1] + v[2] - v[0] - v[3], gz = v[2] + v[3] - v[0] - v[1], g = Math.hypot(gx, gz) || 1;
        const nx = -gx / g, nz = -gz / g; // towards the water
        for (let n = 0; n + 1 < cuts.length; n += 2) {
          const [x0, z0] = cuts[n], [x1, z1] = cuts[n + 1], L = Math.hypot(x1 - x0, z1 - z0), m = Math.ceil(L / 1.5) || 1;
          const yaw = Math.atan2(x1 - x0, z1 - z0), len = L / m + 0.9;
          for (let q = 0; q < m; q++) {
            const x = x0 + (x1 - x0) * (q + 0.5) / m, z = z0 + (z1 - z0) * (q + 0.5) / m;
            // stop right at a road barrier, never through it
            if ([-3, 0, 3].some(d => roadAt(x + nx * d, z + nz * d).d < 0.8 || connector(x + nx * d, z + nz * d, 1))) continue;
            add('box', x, -7, z, 6.4, 7.2, len, 0x77767a, yaw);
            if (riverDist(x + nx * 7, z + nz * 7) < 1.2) add('box', x + nx * 2.8, 0.2, z + nz * 2.8, 0.8, 0.9, len, 0x9a979b, yaw);
          }
        }
      }
    }
    if (isAirport(k)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // boundary wall
      if (isAirport(zone(cx + dx, cz + dz))) continue;
      const x = ox + 32 + dx * 31.5, z = oz + 32 + dz * 31.5, w = dx ? 1 : 64, d = dx ? 64 : 1;
      const wall = (z, d) => { add('box', x, 0, z, w, 4, d, 0xb9b4a8); add('box', x, 4, z, w + 0.4, 0.5, d + 0.4, 0x6e675c); block(x, z, w, d); };
      if (dx && crossing) { // gate where the service road passes
        const lo = way.z - 13, hi = way.z + 13;
        wall((oz + lo) / 2, lo - oz); wall((hi + oz + S) / 2, oz + S - hi);
        for (const gz of [lo, hi]) { add('box', x, 0, gz, 2.4, 7, 2.4, 0x333437); block(x, gz, 2.4, 2.4); }
        add('box', x, 7, way.z, 1, 1, 28, 0xc62828);
      } else wall(z, d);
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
