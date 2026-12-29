import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QUALITY_CONFIG as Q } from './quality.js';

export const SUN = new THREE.Vector3(0.75, 0.32, 0.58).normalize();
const sunView = { value: new THREE.Vector3() }, clock = { value: 0 };
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

// Subsurface approximation: foliage glows when the sun is behind it
export function translucent(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.sunView = sunView;
    s.fragmentShader = 'uniform vec3 sunView;\n' + s.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight += diffuseColor.rgb * vec3(2.2,1.5,0.5) * pow(max(dot(-normalize(vViewPosition), sunView),0.0),3.0);
       #include <opaque_fragment>`);
  };
  return mat;
}

export function makeWater(size) {
  if (!Q.reflections) return new THREE.Mesh(new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: 0x1d4a5c, roughness: 0.08, metalness: 0.6 }));
  const water = new Reflector(new THREE.PlaneGeometry(size, size), {
    textureWidth: Q.reflectionSize, textureHeight: Q.reflectionSize,
    shader: {
      name: 'Water',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 w; varying float d;
        void main(){ vUv = textureMatrix * vec4(position,1.0); w = (modelMatrix * vec4(position,1.0)).xyz;
          d = distance(w, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(w,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec4 vUv; varying vec3 w; varying float d;
        void main(){ vec4 p = vUv;
          p.xy += vec2(sin(w.z*1.3+time*1.6)+sin(w.x*2.1-time), cos(w.x*1.1+time*1.2)) * 0.006 * p.w;
          vec3 r = texture2DProj(tDiffuse, p).rgb, deep = vec3(0.01,0.06,0.09);
          gl_FragColor = vec4(mix(deep, r, mix(0.75, 0.25, smoothstep(40.0, 200.0, d))), 1.0); }`
    }
  });
  water.material.uniforms.time = clock;
  return water;
}

export class GraphicsManager {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = Q.exposure;
    renderer.shadowMap.enabled = Q.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Procedural HDR sky, also used for reflections and ambient light
    const sky = this.sky = new Sky(); sky.scale.setScalar(1000);
    const u = sky.material.uniforms;
    u.turbidity.value = 6; u.rayleigh.value = 2; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.85;
    u.sunPosition.value.copy(SUN);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene(); env.add(sky);
    this.envTarget = pmrem.fromScene(env); pmrem.dispose();
    scene.environment = this.envTarget.texture;
    scene.add(sky);
    scene.fog = new THREE.FogExp2(0xd9b48f, Q.fogDensity);

    const sun = this.sun = new THREE.DirectionalLight(0xffc58a, 4);
    sun.castShadow = Q.shadows;
    sun.shadow.mapSize.setScalar(Q.shadowMapSize);
    Object.assign(sun.shadow.camera, { left: -Q.shadowRange, right: Q.shadowRange, top: Q.shadowRange, bottom: -Q.shadowRange, near: 1, far: 400 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.15;
    scene.add(sun, sun.target);

    this.makeDust();
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.msaa });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    // god rays + speed blur, in HDR
    this.fx = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, sunPos: { value: new THREE.Vector2() }, rays: { value: 0 }, blur: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sunPos; uniform float rays, blur; varying vec2 vUv;
        void main(){ vec3 col = vec3(0.0), ray = vec3(0.0);
          vec2 edge = vUv - 0.5, m = edge * blur * dot(edge,edge);
          for(int i=0;i<8;i++) col += texture2D(tDiffuse, vUv - m * float(i)/8.0).rgb;
          vec2 p = vUv, step = (sunPos - vUv) / 32.0;
          for(int i=0;i<32;i++){ p += step; ray += clamp(texture2D(tDiffuse,p).rgb - 2.0, 0.0, 4.0) * (1.0 - float(i)/32.0); }
          gl_FragColor = vec4(col/8.0 + ray * rays / 32.0, 1.0); }`
    });
    
    // contrast, vibrance, warm highlights, cool shadows, vignette
    const grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null } }, vertexShader: VERT,
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
          c = (c - 0.5) * 1.08 + 0.5;
          float l = dot(c, vec3(0.2126,0.7152,0.0722)), sat = max(c.r,max(c.g,c.b)) - min(c.r,min(c.g,c.b));
          c = mix(vec3(l), c, 0.86 + 0.1 * (1.0 - sat));
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - 0.5) * 0.035; // film grain
          c += mix(vec3(-0.02,0.0,0.035), vec3(0.03,0.012,-0.025), smoothstep(0.15,0.8,l));
          c *= 1.0 - 0.45 * dot(vUv-0.5, vUv-0.5);
          gl_FragColor = vec4(c,1.0); }`
    });
    this.grade = grade;
    this.composer.addPass(this.fx); this.composer.addPass(new OutputPass()); this.composer.addPass(grade);
    this.v = new THREE.Vector3();
    this.resize(renderer.getPixelRatio());
  }
  // GPU particles that wrap around the camera, so they never run out
  makeDust() {
    const pos = new Float32Array(Q.particles * 3).map(() => Math.random() * 60);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { time: clock }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float time;
        void main(){ vec3 p = position + vec3(time*0.8, sin(time*0.5+position.x)*0.6, time*0.4);
          p = mod(p - cameraPosition, 60.0) - 30.0 + cameraPosition;
          vec4 mv = viewMatrix * vec4(p,1.0); gl_PointSize = clamp(60.0 / -mv.z, 1.0, 5.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `void main(){ float a = 1.0 - length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(1.0,0.8,0.5, max(a,0.0) * 0.5); }`
    }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }
  resize(ratio) {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(innerWidth, innerHeight);
  }
  render(dt, car) {
    clock.value += dt;
    this.renderer.toneMappingExposure = Q.exposure; this.scene.fog.density = Q.fogDensity;
    this.dust.visible = Q.dust; this.grade.enabled = Q.colorGrade;
    // shadow box follows the car, snapped to whole texels to stop shimmering
    const texel = Q.shadowRange * 2 / Q.shadowMapSize;
    const t = this.sun.target.position.set(Math.round(car.x / texel) * texel, car.y, Math.round(car.z / texel) * texel);
    this.sun.position.copy(SUN).multiplyScalar(180).add(t);
    this.sky.position.copy(this.camera.position); // keeps the sky around you
    this.camera.updateMatrixWorld();
    sunView.value.copy(SUN).transformDirection(this.camera.matrixWorldInverse);
    const p = this.v.copy(SUN).multiplyScalar(300).add(this.camera.position).project(this.camera);
    const u = this.fx.uniforms;
    u.sunPos.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    u.rays.value = Q.godRays && sunView.value.z < 0 ? 0.25 : 0;
    const speed = Q.motionBlur ? Math.abs(car.speed) / 45 : 0;
    u.blur.value += (speed * speed * 0.12 - u.blur.value) * Math.min(1, dt * 5);
    this.composer.render(dt);
  }
  dispose() {
    this.scene.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) {
        for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
        m.dispose();
      }
      if (o.isReflector) o.dispose();
    });
    this.composer.passes.forEach(p => p.dispose?.());
    this.composer.dispose(); this.envTarget.dispose(); this.sun.shadow.dispose(); this.renderer.dispose();
  }
}
