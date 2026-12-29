// One instanced draw call. Clouds wrap around the camera, so the sky never runs out
import * as THREE from 'three';
import { CFG } from './config.js';
import { rng } from './terrain.js';
const SPAN = 2000;
export function makeClouds(scene) {
  const rnd = rng(CFG.WORLD_SEED + 99), centre = [], puff = [];
  for (let c = 0; c < 90; c++) {
    const x = rnd() * SPAN, z = rnd() * SPAN, id = rnd(), size = 30 + rnd() * rnd() * 70, lift = rnd() * 60;
    for (let p = 4 + (rnd() * 8 | 0); p > 0; p--) {
      centre.push(x, lift, z, id);
      puff.push((rnd() - 0.5) * size * 2.6, rnd() * size * 0.35, (rnd() - 0.5) * size, size * (0.5 + rnd() * 0.6));
    }
  }
  const plane = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = plane.index; g.attributes.position = plane.attributes.position;
  g.setAttribute('centre', new THREE.InstancedBufferAttribute(new Float32Array(centre), 4));
  g.setAttribute('puff', new THREE.InstancedBufferAttribute(new Float32Array(puff), 4));
  g.instanceCount = centre.length / 4;
  const uniforms = { wind: { value: new THREE.Vector2() }, density: { value: 0 }, altitude: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 centre, puff; uniform vec2 wind; uniform float density, altitude; varying vec2 p; varying float fade, seed, high;
      void main(){
        vec2 c = mod(centre.xz + wind - cameraPosition.xz, ${SPAN}.0) - ${SPAN / 2}.0;
        vec3 w = vec3(c.x + cameraPosition.x, altitude + centre.y, c.y + cameraPosition.z) + puff.xyz;
        fade = (1.0 - smoothstep(700.0, ${SPAN / 2 - 50}.0, length(c))) * step(centre.w, density);
        p = position.xy * 2.0; seed = puff.x; high = position.y + 0.5;
        vec4 mv = viewMatrix * vec4(w,1.0); mv.xy += position.xy * vec2(puff.w * 1.7, puff.w);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 p; varying float fade, seed, high;
      void main(){
        float n = sin(p.x*5.0+seed) * sin(p.y*6.0+seed*1.7) * 0.18 + sin((p.x+p.y)*11.0+seed) * 0.07;
        float a = smoothstep(1.0, 0.2, length(p) + n) * fade * 0.75;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.75,0.62,0.68), vec3(1.7,1.35,1.1), high);
        gl_FragColor = vec4(mix(vec3(0.85,0.6,0.42), col, fade), a); }`
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return dt => {
    uniforms.wind.value.x = (uniforms.wind.value.x + CFG.WIND * dt) % SPAN;
    uniforms.wind.value.y = (uniforms.wind.value.y + CFG.WIND * 0.35 * dt) % SPAN;
    uniforms.density.value = CFG.CLOUD_DENSITY; uniforms.altitude.value = CFG.CLOUD_HEIGHT;
  };
}
