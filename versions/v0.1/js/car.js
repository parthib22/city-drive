class Car {
  constructor(scene) {
    this.mesh = new THREE.Group();
    const part = (geo, color, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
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
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0;
    this.heading = 0; this.speed = 0;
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
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.collide(solids);
    this.speed = fwd;

    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = this.heading;
    for (const { pivot, w, front } of this.wheels) {
      w.rotation.x += fwd * dt / 0.6;
      if (front) pivot.rotation.y = steer * 0.45;
    }
  }
  collide(solids) {
    const R = 1.7;
    for (const s of solids) {
      const dx = this.x - Math.max(s.x0, Math.min(this.x, s.x1));
      const dz = this.z - Math.max(s.z0, Math.min(this.z, s.z1));
      const d = Math.hypot(dx, dz);
      if (d >= R || d === 0) continue;
      const nx = dx / d, nz = dz / d, into = this.vx * nx + this.vz * nz;
      this.x += nx * (R - d); this.z += nz * (R - d);
      if (into < 0) { this.vx -= 1.3 * into * nx; this.vz -= 1.3 * into * nz; }
    }
    const lim = CFG.HALF + 5; // edge of the map
    this.x = Math.max(-lim, Math.min(lim, this.x));
    this.z = Math.max(-lim, Math.min(lim, this.z));
  }
}
