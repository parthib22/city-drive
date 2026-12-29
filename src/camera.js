import * as THREE from "three";
import { CFG } from "./config.js";
import { heightAt } from './terrain.js';
export class ChaseCamera {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, CFG.VIEW);
    this.views = [[13.5, 5], [22, 13], [0.1, 60]]; // [distance behind, height]
    this.mode = 0;
    this.target = new THREE.Vector3();
    addEventListener('keydown', e => {
      if (e.code === 'KeyC' && !e.repeat) this.mode = (this.mode + 1) % this.views.length;
    });
  }
  update(car, dt) {
    const [back, up] = this.views[this.mode];
    this.target.set(car.x - Math.sin(car.heading) * back, car.y + up, car.z - Math.cos(car.heading) * back);
    this.cam.position.lerp(this.target, 1 - Math.exp(-6 * dt));
    this.cam.position.y = Math.max(this.cam.position.y, heightAt(this.cam.position.x, this.cam.position.z, car.y) + 2);
    (this.aim ??= new THREE.Vector3(car.x, car.y + 2, car.z)).lerp(this.target.set(car.x, car.y + 1.8, car.z), 1 - Math.exp(-14 * dt));
    this.cam.lookAt(this.aim);
    const t = performance.now() / 1000, shake = Math.abs(car.speed) * 0.00006; // hand-held feel
    this.cam.rotateX(Math.sin(t * 13) * shake); this.cam.rotateZ(Math.sin(t * 9) * shake);
  }
}
