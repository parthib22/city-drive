const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf2b88a);
scene.fog = new THREE.Fog(0xf2b88a, 100, CFG.VIEW);
scene.add(new THREE.HemisphereLight(0xfff1dd, 0x445566, 0.8));
const sun = new THREE.DirectionalLight(0xffd2a0, 0.6);
sun.position.set(1, 1.5, 0.5);
scene.add(sun);

const { solids, blocks } = buildWorld(scene);
const car = new Car(scene);
const chase = new ChaseCamera();
const drawMap = makeMinimap(blocks);
const kmh = document.getElementById('kmh');
chase.cam.position.set(0, 6, -12);

addEventListener('keydown', e => { if (e.code === 'KeyR') car.reset(); });
addEventListener('resize', () => {
  chase.cam.aspect = innerWidth / innerHeight;
  chase.cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const clock = new THREE.Clock();
(function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  car.update(dt, solids);
  chase.update(car, dt);
  drawMap(car);
  kmh.textContent = Math.round(Math.abs(car.speed) * 3.6);
  renderer.render(scene, chase.cam);
})();
