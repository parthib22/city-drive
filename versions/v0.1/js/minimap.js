function makeMinimap(blocks) {
  const g = document.getElementById('map').getContext('2d');
  const S = 0.5; // pixels per world unit
  const base = document.createElement('canvas');
  base.width = base.height = (CFG.HALF * 2 + CFG.ROAD) * S;
  const b = base.getContext('2d'), off = CFG.HALF + CFG.ROAD / 2;
  b.fillStyle = '#45474d';
  b.fillRect(0, 0, base.width, base.height);
  for (const k of blocks) {
    b.fillStyle = k.park ? '#6fa04f' : '#b8b2a7';
    b.fillRect((k.x - k.size/2 + off) * S, (k.z - k.size/2 + off) * S, k.size * S, k.size * S);
  }
  return car => {
    g.clearRect(0, 0, 180, 180);
    g.drawImage(base, 90 - (car.x + off) * S, 90 - (car.z + off) * S);
    g.save();
    g.translate(90, 90);
    g.rotate(-car.heading);
    g.fillStyle = '#e63946';
    g.beginPath(); g.moveTo(0, 9); g.lineTo(-6, -6); g.lineTo(6, -6); g.fill();
    g.restore();
  };
}
