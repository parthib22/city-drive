const CFG = {
  CELL: 60,      // size of one city block including road
  ROAD: 14,      // road width
  N: 12,         // blocks per side
  MAX_SPEED: 45, // units per second
  ACCEL: 22,
  BRAKE: 40,
  TURN: 2.1,
  VIEW: 340      // fog / draw distance
};
CFG.HALF = CFG.CELL * CFG.N / 2;
