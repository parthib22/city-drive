import * as THREE from 'three';

// Object pooling: 60 smoke puffs allocated once and recycled, drawn in one call
export function makeSmoke(scene) {
  const MAX = 60, o = new THREE.Object3D(), life = new Float32Array(MAX), at = [];
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.45, depthWrite: false }), MAX);
  mesh.frustumCulled = false;
  scene.add(mesh);
  for (let i = 0; i < MAX; i++) at.push({ x: 0, z: 0 });
  let next = 0, wait = 0;
  return (dt, car, drifting) => {
    wait -= dt;
    if (drifting && wait <= 0) {
      wait = 0.03;
      at[next].x = car.x - Math.sin(car.heading) * 2.2;
      at[next].z = car.z - Math.cos(car.heading) * 2.2;
      at[next].y = car.y; life[next] = 1; next = (next + 1) % MAX;
    }
    for (let i = 0; i < MAX; i++) {
      life[i] = Math.max(0, life[i] - dt);
      o.position.set(at[i].x, (at[i].y || 0) + 0.6 + (1 - life[i]) * 1.5, at[i].z);
      o.scale.setScalar(life[i] ? 1.4 - life[i] : 0);
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

