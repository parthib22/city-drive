class ChaseCamera {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, CFG.VIEW);
    this.views = [[12, 6], [20, 13], [0.1, 60]]; // [distance behind, height]
    this.mode = 0;
    this.target = new THREE.Vector3();
    addEventListener('keydown', e => {
      if (e.code === 'KeyC' && !e.repeat) this.mode = (this.mode + 1) % this.views.length;
    });
  }
  update(car, dt) {
    const [back, up] = this.views[this.mode];
    this.target.set(car.x - Math.sin(car.heading) * back, up, car.z - Math.cos(car.heading) * back);
    this.cam.position.lerp(this.target, 1 - Math.exp(-6 * dt));
    this.cam.lookAt(car.x, 2, car.z);
  }
}
