import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { isRoad, zone, nearWater } from "./city.js";
import { deckAt } from "./roads.js";
import { point, line } from "./roads.js";
import * as THREE from "three";
import { CFG } from "./config.js";
import { down } from "./input.js";
import { heightAt } from "./terrain.js";
export class Car {
  constructor(scene) {
    this.mesh = new THREE.Group();
    const part = (geo, color, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.04 }));
      m.position.set(x, y, z);
      this.mesh.add(m);
      return m;
    };
    const B = (w, h, d) => new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.4);
    part(B(2.4, 0.8, 4.6), 0x9a111c, 0, 1, 0);
    part(B(2.1, 0.8, 2.2), 0x1d3557, 0, 1.75, -0.3);
    part(B(2.2, 0.15, 1.8), 0x9a111c, 0, 2.2, -0.35);
    for (const s of [-0.8, 0.8]) {
      part(B(0.5, 0.25, 0.1), 0xfff3b0, s, 1.1, 2.32);
      part(B(0.5, 0.25, 0.1), 0x8b0000, s, 1.1, -2.32);
    }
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
    // soft contact shade so the car sits on the road
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g2 = cv.getContext('2d'), grad = g2.createRadialGradient(32, 32, 6, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,0.75)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = grad; g2.fillRect(0, 0, 64, 64);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    shade.rotation.x = -Math.PI / 2; shade.position.y = 0.06; this.mesh.add(shade);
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
    const steer = (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0);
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
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    const onDeck = this.y > 0.8 && deckAt(ox, oz) > 0.6;
    // barriers: a car on a bridge or flyover cannot leave it sideways
    if ((onDeck && deckAt(this.x, this.z) === 0) || (this.y > -0.5 && isRoad(ox, oz) && !isRoad(this.x, this.z) && nearWater(ox, oz))) {
      this.x = ox; this.z = oz; this.vx *= 0.6; this.vz *= 0.6;
    }
        this.collide(solids);
    this.speed = fwd;

    // ground the car and tilt it to the slope
    fx = Math.sin(this.heading); fz = Math.cos(this.heading);
    const at = (f, s) => heightAt(this.x + fx * f + fz * s, this.z + fz * f - fx * s, this.y);
    const front = at(1.6, 0), rear = at(-1.6, 0), left = at(0, 1.2), right = at(0, -1.2);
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
