// Builds the city. Repeated objects use InstancedMesh to keep draw calls low.
function buildWorld(scene) {
  const { CELL, ROAD, N, HALF } = CFG;
  const solids = [], blocks = [];   // collision boxes and minimap data
  const items = { walk: [], house: [], trunk: [], leaf: [], line: [] };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const add = (type, x, y, z, sx, sy, sz, color) => items[type].push({ x, y, z, sx, sy, sz, color });
  const solid = (x, z, w, d) => solids.push({ x0: x - w/2, x1: x + w/2, z0: z - d/2, z1: z + d/2 });
  const colors = [0xe8d5b7, 0xc96f53, 0x6f8fa6, 0xd9a441, 0x8a9a86, 0xf1ede4];
  const inner = CELL - ROAD;

  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = -HALF + i * CELL + CELL/2, cz = -HALF + j * CELL + CELL/2;
    const park = rnd() < 0.2;
    blocks.push({ x: cx, z: cz, size: inner, park });
    add('walk', cx, 0.1, cz, inner, 0.2, inner, park ? 0x6fa04f : 0xb8b2a7);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      if (park) {
        const x = cx + a * (6 + rnd() * 12), z = cz + b * (6 + rnd() * 12);
        add('trunk', x, 1.5, z, 1, 3, 1, 0x6b4a32);
        add('leaf', x, 5, z, 3, 5, 3, 0x3f7a42);
        solid(x, z, 1.2, 1.2);
      } else {
        const x = cx + a * 11, z = cz + b * 11;
        const w = 13 + rnd() * 6, d = 13 + rnd() * 6, h = 8 + rnd() * rnd() * 45;
        add('house', x, h/2, z, w, h, d, colors[(rnd() * colors.length) | 0]);
        solid(x, z, w, d);
      }
    }
  }
  // dashed centre lines
  for (let i = 0; i <= N; i++) {
    const p = -HALF + i * CELL;
    for (let q = -HALF + 6; q < HALF; q += 12) {
      add('line', p, 0.02, q, 0.4, 0.04, 5, 0xffe08a);
      add('line', q, 0.02, p, 5, 0.04, 0.4, 0xffe08a);
    }
  }

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF*2 + ROAD, HALF*2 + ROAD),
    new THREE.MeshLambertMaterial({ color: 0x45474d }));
  ground.rotation.x = -Math.PI/2;
  scene.add(ground);

  const box = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(1, 1, 7);
  const mat = new THREE.MeshLambertMaterial();
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const [type, list] of Object.entries(items)) {
    const mesh = new THREE.InstancedMesh(type === 'leaf' ? cone : box, mat, list.length);
    list.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.scale.set(it.sx, it.sy, it.sz);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setHex(it.color));
    });
    mesh.frustumCulled = false; // r128 culls instances by the base shape only
    scene.add(mesh);
  }
  return { solids, blocks };
}
