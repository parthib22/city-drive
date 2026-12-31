import { isWater, isRoad } from './city.js';
export function makeMinimap(world) {
  const canvas = document.getElementById('map'), g = canvas.getContext('2d');
  canvas.width = canvas.height = 360; // twice the pixels, same size on screen
  g.scale(2, 2);
  let frame = 0;
  return car => {
    if (frame++ % 6) return; // the finer map costs more, so redraw it less often
    for (let x = 0; x < 180; x += 3) for (let z = 0; z < 180; z += 3) {
      const wx = car.x + x - 88.5, wz = car.z + z - 88.5;
      g.fillStyle = isRoad(wx, wz) ? '#555a63' : isWater(wx, wz) ? '#3d7ea6' : '#8fa374';
      g.fillRect(x, z, 3, 3);
    }
    g.fillStyle = '#eee';
    for (const s of world.solidsNear(car.x, car.z)) if (!s.dead) g.fillRect(90 + s.x0 - car.x, 90 + s.z0 - car.z, s.x1 - s.x0, s.z1 - s.z0);
    g.save(); g.translate(90, 90); g.rotate(-car.heading);
    g.fillStyle = '#e63946';
    g.beginPath(); g.moveTo(0, 9); g.lineTo(-6, -6); g.lineTo(6, -6); g.fill();
    g.restore();
  };
}
