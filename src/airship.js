// Raymarched signed-distance airship: no triangles beyond the box that bounds it
import * as THREE from 'three';
import { SUN } from './graphics.js';
export function makeAirship(scene) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(44, 18, 18), new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN } },
    vertexShader: `varying vec3 p, eye;
      void main(){ p = position; eye = (inverse(modelMatrix) * vec4(cameraPosition,1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 sun; varying vec3 p, eye;
      float box(vec3 q, vec3 b){ return length(max(abs(q)-b,0.0)); }
      float hull(vec3 q){ vec3 r = vec3(20.0,6.0,6.0); float k = length(q/r); return k*(k-1.0)/length(q/(r*r)); }
      float map(vec3 q){
        float fins = min(box(q-vec3(-17,0,0), vec3(2.5,7.5,0.2)), box(q-vec3(-17,0,0), vec3(2.5,0.2,7.5)));
        return min(min(hull(q), fins), box(q-vec3(2,-6.6,0), vec3(4,1,1.6)) - 0.4); }
      void main(){
        vec3 d = normalize(p - eye); float t = max(length(p - eye) - 50.0, 0.0);
        for (int i=0;i<64;i++){
          vec3 q = eye + d*t; float h = map(q);
          if (h < 0.05) { vec2 e = vec2(0.05,0.0);
            vec3 n = normalize(vec3(map(q+e.xyy)-map(q-e.xyy), map(q+e.yxy)-map(q-e.yxy), map(q+e.yyx)-map(q-e.yyx)));
            vec3 base = abs(q.y) < 1.0 ? vec3(0.7,0.08,0.06) : vec3(0.75);
            gl_FragColor = vec4(base * (0.35 + 1.4*max(dot(n,sun),0.0)), 1.0); return; }
          t += h; }
        discard; }`
  }));
  scene.add(mesh);
  let a = 0;
  return (dt, car) => { // circles slowly around the player
    a += dt * 0.04;
    mesh.visible = a % 24 < 4; // a rare sight
    mesh.position.set(car.x + Math.sin(a) * 220, 55, car.z + Math.cos(a) * 220);
    mesh.rotation.y = a;
  };
}
