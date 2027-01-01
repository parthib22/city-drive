import { isRoad, zone, nearWater, rural, bankDepth } from "./city.js";
import { deckAt } from "./roads.js";
import { point, line } from "./roads.js";
import * as THREE from "three";
import { CFG } from "./config.js";
import { down } from "./input.js";
import { tilt } from "./tilt.js";
import { heightAt } from "./terrain.js";
export class Car {
  constructor(scene) {
    this.mesh = new THREE.Group();
    const part = (geo, color, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4 }));
      m.position.set(x, y, z);
      this.mesh.add(m);
      return m;
    };
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    part(B(2.4, 0.8, 4.6), 0xe63946, 0, 1, 0);
    part(B(2.1, 0.8, 2.2), 0x1d3557, 0, 1.75, -0.3);
    part(B(2.2, 0.15, 1.8), 0xe63946, 0, 2.2, -0.35);
    for (const s of [-0.8, 0.8]) {
      part(B(0.5, 0.25, 0.1), 0xfff3b0, s, 1.1, 2.32);
      part(B(0.5, 0.25, 0.1), 0x8b0000, s, 1.1, -2.32);
    }
    for (const z of [-2.42, 2.42]) part(B(2.6, 0.3, 0.3), 0x9aa0a8, 0, 0.75, z);
    part(B(1, 0.35, 0.1), 0x15171b, 0, 1.05, 2.34); part(B(0.7, 0.25, 0.08), 0xf2f2f2, 0, 0.9, -2.34);
    for (const s of [-1, 1]) {
      part(B(0.35, 0.25, 0.2), 0x9a111c, s * 1.42, 1.65, 0.75); part(B(0.06, 0.55, 0.85), 0x8fb4d8, s * 1.08, 1.82, 0.15);
      part(B(0.06, 0.55, 0.75), 0x8fb4d8, s * 1.08, 1.82, -0.8); part(B(0.08, 0.08, 0.35), 0xd0d4da, s * 1.22, 1.3, -0.1);
      part(B(0.12, 0.1, 1.7), 0x2b2f36, s * 0.85, 2.34, -0.35); part(B(0.2, 0.2, 2.2), 0x2b2f36, s * 1.18, 0.62, 0);
      for (const z of [-1.5, 1.5]) { part(B(0.3, 0.18, 1.5), 0x2b2f36, s * 1.22, 1.3, z); part(B(0.08, 0.5, 0.5), 0xc9ccd1, s * 1.52, 0.6, z); }
    }
    part(B(0.22, 0.22, 0.4), 0x55595f, 0.7, 0.55, -2.5); part(B(1.9, 0.6, 0.06), 0x8fb4d8, 0, 1.82, 0.83);
    const wheel = new THREE.CylinderGeometry(0.6, 0.6, 0.5, 12);
    wheel.rotateZ(Math.PI/2);
    this.wheels = [];
    for (const [x, z] of [[-1.25, 1.5], [1.25, 1.5], [-1.25, -1.5], [1.25, -1.5]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.6, z);
      const w = new THREE.Mesh(wheel, new THREE.MeshLambertMaterial({ color: 0x17171a }));
      pivot.add(w);
      this.mesh.add(pivot);
      this.wheels.push({ pivot, w, front: z > 0 });
    }
    scene.add(this.mesh);
    this.reset();
  }
  reset() {
    [this.x, this.z] = (new URLSearchParams(location.search).get('at') || point(0, line(0, 1).pos, 30).join()).split(',').map(Number); this.vx = 0; this.vz = 0;
    if (location.search.includes('airport')) search: for (let r = 2; r < 60; r++)
      for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++)
        if (zone(i, k) === 'runway' && zone(i - 1, k) !== 'runway') { this.x = i * 64 + 6; this.z = k * 64 + 36; break search; }
    this.heading = location.search.includes('airport') ? Math.PI / 2 : 0; this.speed = 0; this.vy = 0; this.sunk = 0; this.safe = [this.x, this.z, this.heading]; this.y = heightAt(this.x, this.z);
  }
  update(dt, solids) {
    const gas = down('KeyW', 'ArrowUp'), back = down('KeyS', 'ArrowDown');
    const steer = (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0) || tilt.steer;
    const drift = down('Space');
    let fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let fwd = this.vx * fx + this.vz * fz;           // speed along the car
    let lx = this.vx - fx * fwd, lz = this.vz - fz * fwd; // sideways slide
    if (gas) fwd += (fwd < 0 ? CFG.BRAKE : CFG.ACCEL) * dt;
    if (back) fwd -= (fwd > 0 ? CFG.BRAKE : CFG.ACCEL * 0.6) * dt;
    if (!gas && !back) fwd *= Math.exp(-0.6 * dt);
    fwd = Math.max(-14, Math.min(CFG.MAX_SPEED, fwd));
    const grip = Math.exp(-(drift ? 1.2 : 8) * dt);
    lx *= grip; lz *= grip;
    this.vx = fx * fwd + lx; this.vz = fz * fwd + lz;
    this.heading += steer * CFG.TURN * (drift ? 1.3 : 1) * Math.max(-1, Math.min(1, fwd / 12)) * dt;
    const px = this.x, pz = this.z;
    for (let step = 0; step < 4; step++) {
      const ox = this.x, oz = this.z;
    this.x += this.vx * dt / 4; this.z += this.vz * dt / 4;
    const onDeck = this.y > 0.8 && deckAt(ox, oz, this.y) > 0.6;
    // barriers: a car on a bridge or flyover cannot leave it sideways
    if ((onDeck && deckAt(this.x, this.z, this.y) === 0) || (this.y > -0.5 && isRoad(ox, oz) && !isRoad(this.x, this.z) && nearWater(this.x, this.z) && (rural(this.x, this.z) || bankDepth(this.x, this.z) > 1.1))) {
      this.x = ox; this.z = oz; this.vx *= 0.6; this.vz *= 0.6;
    }
        this.collide(solids);
      const over = (x, z) => Math.max(bankDepth(x, z) - 1.1,
        bankDepth(x + fx * 2.4, z + fz * 2.4) - 2.3, bankDepth(x - fx * 2.4, z - fz * 2.4) - 2.3);
      if (this.y < 2.5 && !isRoad(this.x, this.z)) {
        const now = over(this.x, this.z);
        if (now > 0 && now > over(ox, oz)) { this.x = ox; this.z = oz; this.vx *= -0.2; this.vz *= -0.2; }
      }
    }
    this.speed = fwd;

    // ground the car and tilt it to the slope
    fx = Math.sin(this.heading); fz = Math.cos(this.heading);
    const at = (f, s) => heightAt(this.x + fx * f + fz * s, this.z + fz * f - fx * s, this.y);
    const mid = at(0, 0), front = Math.max(at(1.6, 0), mid - 1), rear = Math.max(at(-1.6, 0), mid - 1), left = Math.max(at(0, 1.2), mid - 0.5), right = Math.max(at(0, -1.2), mid - 0.5);
    const ground = (front + rear) / 2;
    if (ground < this.y - 0.8) { this.vy -= 25 * dt; this.y = Math.max(ground, this.y + this.vy * dt); } // falling
    else { this.y = ground; this.vy = 0; }
    if (this.y < CFG.WATER_LEVEL - 1) { // in the water: sink, then recover to the last road
      if (!this.sunk) this.onSplash?.();
      this.sunk += dt; this.vx *= 0.9; this.vz *= 0.9;
      if (this.sunk > 3) { [this.x, this.z, this.heading] = this.safe; this.vx = this.vz = this.sunk = 0; this.y = 0.2; }
    } else if (isRoad(this.x, this.z)) this.safe = [this.x - fx * 8, this.z - fz * 8, this.heading];
    const drag = this.y < CFG.WATER_LEVEL ? 1.5 : 0, slope = Math.max(-0.6, Math.min(0.6, (front - rear) / 3.2));
    const k = Math.exp(-drag * dt);
    this.vx = this.vx * k - fx * slope * 9 * dt; this.vz = this.vz * k - fz * slope * 9 * dt;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.set(-Math.atan(slope), this.heading, Math.atan((left - right) / 2.4));
    for (const { pivot, w, front } of this.wheels) {
      w.rotation.x += fwd * dt / 0.6;
      if (front) pivot.rotation.y = steer * 0.45;
    }
  }
  collide(solids) {
    const R = 1.7;
    for (const s of solids) {
      if (s.dead) continue;
      if (s.y0 !== undefined && (this.y < s.y0 || this.y > s.y1)) continue;
      const dx = this.x - Math.max(s.x0, Math.min(this.x, s.x1)), dz = this.z - Math.max(s.z0, Math.min(this.z, s.z1));
      const d = Math.hypot(dx, dz);
      if (d >= R || d === 0) continue;
      if (s.smash && Math.hypot(this.vx, this.vz) > 12) { this.onSmash(s); this.vx *= 0.75; this.vz *= 0.75; continue; }
      const nx = dx / d, nz = dz / d, into = this.vx * nx + this.vz * nz;
      this.x += nx * (R - d); this.z += nz * (R - d);
      if (into < 0) { this.vx -= 1.3 * into * nx; this.vz -= 1.3 * into * nz; }
    }
  }
}
