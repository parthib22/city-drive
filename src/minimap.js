import { isWater, isRoad } from './city.js';
export function makeMinimap(world) {
  const g = document.getElementById('map').getContext('2d');
  return car => {
    for (let x = 0; x < 180; x += 6) for (let z = 0; z < 180; z += 6) {
      const wx = car.x + x - 87, wz = car.z + z - 87;
      g.fillStyle = isRoad(wx, wz) ? '#555a63' : isWater(wx, wz) ? '#3d7ea6' : '#8fa374';
      g.fillRect(x, z, 6, 6);
    }
    g.fillStyle = '#eee';
    for (const s of world.solidsNear(car.x, car.z)) g.fillRect(90 + s.x0 - car.x, 90 + s.z0 - car.z, s.x1 - s.x0, s.z1 - s.z0);
    g.save(); g.translate(90, 90); g.rotate(-car.heading);
    g.fillStyle = '#e63946';
    g.beginPath(); g.moveTo(0, 9); g.lineTo(-6, -6); g.lineTo(6, -6); g.fill();
    g.restore();
  };
}
