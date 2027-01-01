import * as THREE from 'three';
import { CFG } from './config.js';
import { down } from './input.js';
import { GraphicsManager } from './graphics.js';
import { QUALITY_CONFIG as Q } from './quality.js';
import { WorldManager } from './chunks.js';
import { Car } from './car.js';
import { ChaseCamera } from './camera.js';
import { makeMinimap } from './minimap.js';
import { makeSmoke } from './fx.js';
import { makeAudio } from './audio.js';
import { makeClouds } from './clouds.js';
import { makeMenu } from './menu.js';
import { makeTraffic } from './traffic.js';
import { makeDebris } from './destruction.js';
import { makeSkyline } from './skyline.js';
import { isRoad, zone } from './city.js';

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, Q.pixelRatio);
renderer.setPixelRatio(ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene(), chase = new ChaseCamera();
const graphics = new GraphicsManager(renderer, scene, chase.cam);
const world = new WorldManager(scene);
const car = new Car(scene), skyline = makeSkyline(scene);
world.update(car.x, car.z, Infinity);
car.mesh.traverse(o => o.castShadow = true);
const drawMap = makeMinimap(world), smoke = makeSmoke(scene), audio = makeAudio(), clouds = makeClouds(scene);
const debris = makeDebris(scene), traffic = makeTraffic(scene);
car.onSmash = s => {
  const vx = car.vx, vz = car.vz, color = s.smash();
  debris.burst((s.x0 + s.x1) / 2, car.y, (s.z0 + s.z1) / 2, 4, color, vx, vz);
  if (s.parts.some(part => part[0].startsWith('veg'))) audio.crash();
};
car.onSplash = () => { debris.burst(car.x, -1.5, car.z, 2, new THREE.Color(0x9fd4ee), car.vx, car.vz); audio.crash(); };
const menu = makeMenu(on => audio.pause(on), () => car.reset());
const kmh = document.getElementById('kmh'), stats = document.getElementById('stats');
chase.cam.position.set(0, 6, -12);

let pending = 0, frames = 0, time = 0, last = performance.now();
const onKey = e => { if (e.code === 'KeyR' && !menu.paused) car.reset(); };
const onResize = () => {
  chase.cam.aspect = innerWidth / innerHeight;
  chase.cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  graphics.resize(ratio);
};
addEventListener('keydown', onKey);
addEventListener('resize', onResize);
addEventListener('pagehide', e => {
  if (e.persisted) return;
  renderer.setAnimationLoop(null);
  removeEventListener('keydown', onKey); removeEventListener('resize', onResize);
  audio.dispose(); world.dispose(); graphics.dispose();
});

window.debugStats = () => ({ ...renderer.info.render, ...renderer.info.memory, chunks: world.chunks.size, queued: world.queue.length });

renderer.setAnimationLoop(now => {
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.05);
  last = now;
  renderer.info.reset();
  const fov = CFG.FOV + Math.min(1, Math.abs(car.speed) / 45) * 9; // speed widens the lens
  if (Math.abs(chase.cam.fov - fov) > 0.05) { chase.cam.fov += (fov - chase.cam.fov) * 0.1; chase.cam.updateProjectionMatrix(); }
  if (ratio > Q.pixelRatio) { renderer.setPixelRatio(ratio = Q.pixelRatio); graphics.resize(ratio); }
  clouds(menu.paused ? 0 : dt);
  const step = menu.paused ? 0 : dt;
  debris.update(step); audio.traffic(traffic(step, car));
  if (menu.paused) { // keep drawing so settings preview live
    world.update(car.x, car.z); skyline(car.x, car.z); graphics.render(0, car);
    return;
  }
  world.update(car.x, car.z);
  world.signals(now / 1000);
  skyline(car.x, car.z);
  car.update(dt, world.solidsNear(car.x, car.z));
  chase.update(car, dt);
  const drifting = down('Space') && Math.abs(car.speed) > 8;
  smoke(dt, car, drifting);
  const kind = zone(Math.floor(car.x / CFG.CHUNK_SIZE), Math.floor(car.z / CFG.CHUNK_SIZE));
  audio.update(dt, car, drifting, isRoad(car.x, car.z) ? 'road' : car.y < -0.3 ? 'sand' : kind === 'park' || kind === 'country' || kind === 'houses' ? 'grass' : 'road');
  drawMap(car);
  kmh.textContent = Math.round(Math.abs(car.speed) * 3.6);
  if (pending) { renderer.setPixelRatio(ratio = pending); graphics.resize(ratio); pending = 0; }
  graphics.render(dt, car);
  frames++; time += raw;
  if (time >= 1) {
    const fps = Math.round(frames / time);
    stats.textContent = `${fps} fps, ${renderer.info.render.calls} draw calls, ${world.chunks.size} chunks, seed ${CFG.WORLD_SEED}`;
    const next = fps < 45 ? Math.max(0.6, ratio - 0.2) : fps > 57 ? Math.min(devicePixelRatio, Q.pixelRatio, ratio + 0.1) : ratio;
    if (next !== ratio) pending = next;
    frames = time = 0;
  }
});
