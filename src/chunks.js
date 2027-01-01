import * as THREE from 'three';
import { CFG } from './config.js';
import { vertexHeight, zone } from './city.js';
import { makeProps } from './props.js';
import { pbrSet } from './textures.js';
import { makeWater } from './graphics.js';

const concrete = new THREE.Color(0x55565a);
const { CHUNK_SIZE: S, SEGMENTS: N } = CFG;
const sand = new THREE.Color(0xc2a875), grass = new THREE.Color(0x4b5a2e), rock = new THREE.Color(0x6e675c);

export class WorldManager {
  chunks = new Map(); queue = []; key = '';
  constructor(scene) {
    this.scene = scene;
    Object.assign(this, makeProps());
    this.material = new THREE.MeshStandardMaterial({ ...pbrSet(null, 1, 1), vertexColors: true });
    this.material.color.setScalar(2.6); // compensates for the grey detail texture
    // displacement roughens slopes; slope and height masks blend rock and snow
    this.material.onBeforeCompile = s => {
      s.vertexShader = 'varying float vSlope; varying vec3 vPos;\n' + s.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         vPos = (modelMatrix * vec4(position,1.0)).xyz; vSlope = 1.0 - normal.y;
         transformed.y += smoothstep(0.03,0.2,vSlope) * 0.0 * abs(sin(vPos.x*0.9)*sin(vPos.z*1.1) + sin(vPos.x*0.37+vPos.z*0.53)) * 0.8;`);
      s.fragmentShader = 'varying float vSlope; varying vec3 vPos;\n' + s.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
         float lum = dot(diffuseColor.rgb, vec3(0.333));
         diffuseColor.rgb = mix(diffuseColor.rgb, lum * vec3(1.15,1.0,0.82), smoothstep(0.05,0.2,vSlope));
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * 3.5), smoothstep(20.0,30.0,vPos.y) * (1.0 - smoothstep(0.25,0.45,vSlope)));`);
    };
    this.water = makeWater(S * 11);
    this.water.rotation.x = -Math.PI / 2;
    scene.add(this.water);
  }
  build(cx, cz) {
    const pos = [], nor = [], col = [], uv = [], idx = [], step = S / N, c = new THREE.Color();
    const n = new THREE.Vector3();
    for (let k = 0; k <= N; k++) for (let i = 0; i <= N; i++) {
      const x = cx * S + i * step, z = cz * S + k * step, h = vertexHeight(x, z);
      // normals come from the global height function, so chunk edges match exactly
      n.set(vertexHeight(x - step, z) - vertexHeight(x + step, z), 2 * step,
        vertexHeight(x, z - step) - vertexHeight(x, z + step)).normalize();
      const kind = zone(cx, cz);
      c.copy(h < -1 ? sand : ['downtown', 'midrise', 'docks'].includes(kind) ? concrete : ['park', 'country', 'houses', 'lake', 'runway', 'airfield'].includes(kind) ? grass : rock);
      pos.push(i * step, h, k * step); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b);
      uv.push(i * step / 8, k * step / 8);
    }
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const a = k * (N + 1) + i, b = a + N + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]])
      g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    g.setIndex(idx);
    const ground = new THREE.Mesh(g, this.material);
    ground.position.set(cx * S, 0, cz * S);
    ground.receiveShadow = ground.castShadow = true;
    const props = this.spawn(cx, cz);
    this.scene.add(ground, ...props.meshes);
    this.chunks.set(`${cx},${cz}`, { cx, cz, ground, ...props });
  }
  unload(key) {
    const c = this.chunks.get(key);
    this.scene.remove(c.ground, ...c.meshes);
    c.ground.geometry.dispose();
    c.meshes.forEach(m => m.dispose()); // instance buffers only; geometry is shared
    this.chunks.delete(key);
  }
  update(x, z, budget = CFG.CHUNKS_PER_FRAME) {
    const px = Math.floor(x / S), pz = Math.floor(z / S), R = CFG.RENDER_DISTANCE;
    this.water.position.set(x, CFG.WATER_LEVEL, z);
    if (`${px},${pz},${R}` !== this.key) {
      this.key = `${px},${pz},${R}`;
      for (const [key, c] of this.chunks) if (Math.abs(c.cx - px) > R || Math.abs(c.cz - pz) > R) this.unload(key);
      this.queue = [];
      for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++)
        if (!this.chunks.has(`${px + i},${pz + k}`)) this.queue.push([px + i, pz + k, i * i + k * k]);
      this.queue.sort((a, b) => a[2] - b[2]);
    }
    while (budget-- > 0 && this.queue.length) this.build(...this.queue.shift());
  }
  near = [];
  solidsNear(x, z) {
    const px = Math.floor(x / S), pz = Math.floor(z / S);
    this.near.length = 0;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++)
      for (const s of this.chunks.get(`${px + i},${pz + k}`)?.solids ?? []) this.near.push(s);
    return this.near;
  }
  dispose() { for (const key of [...this.chunks.keys()]) this.unload(key); }
}
