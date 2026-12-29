// GPU particles: the CPU writes each fragment once, the vertex shader animates it
import * as THREE from 'three';
const MAX = 600;
export function makeDebris(scene) {
  const box = new THREE.BoxGeometry(0.5, 0.5, 0.5), g = new THREE.InstancedBufferGeometry();
  g.index = box.index; g.attributes.position = box.attributes.position; g.attributes.normal = box.attributes.normal;
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); g.setAttribute(name, a); return a; };
  const start = attr('start', 4), vel = attr('vel', 3), tint = attr('tint', 3);
  for (let i = 0; i < MAX; i++) start.setW(i, -100);
  const time = { value: 0 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: `attribute vec4 start; attribute vec3 vel, tint; uniform float time; varying vec3 c;
      void main(){
        float age = time - start.w, a = age * length(vel) * 0.5;
        mat3 spin = mat3(1,0,0, 0,cos(a),sin(a), 0,-sin(a),cos(a));
        vec3 p = start.xyz + vel * age + vec3(0.0, -12.0 * age * age, 0.0);
        p.y = max(p.y, 0.4);
        c = tint * (0.6 + 0.6 * max((spin * normal).y, 0.0));
        gl_Position = age > 3.0 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix * viewMatrix * vec4(p + spin * position, 1.0); }`,
    fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }'
  }));
  mesh.frustumCulled = false; scene.add(mesh);
  let next = 0;
  return {
    update: dt => { time.value += dt; },
    burst(x, y, z, height, color, vx, vz) {
      for (let n = 0; n < 40; n++, next = (next + 1) % MAX) {
        start.setXYZW(next, x + Math.random() - 0.5, y + Math.random() * height, z + Math.random() - 0.5, time.value);
        vel.setXYZ(next, vx * 0.6 + (Math.random() - 0.5) * 12, 3 + Math.random() * 10, vz * 0.6 + (Math.random() - 0.5) * 12);
        tint.setXYZ(next, color.r, color.g, color.b);
      }
      start.needsUpdate = vel.needsUpdate = tint.needsUpdate = true;
    }
  };
}
