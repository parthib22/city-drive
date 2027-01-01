import { load } from './prefs.js';
export const CFG = {
  FLIGHTS: 5, AIRPORT_GAP: 30, TRAINS: 1, TRAIN_SPEED: 30, GYRO: false, TILT_SENS: 1, FOV: 54, CLOUD_DENSITY: 0.6, CLOUD_HEIGHT: 130, WIND: 8,
  VOLUME: 0.8, ENGINE_VOLUME: 0.7, EFFECTS_VOLUME: 0.8, AMBIENCE_VOLUME: 0.7,
  CHUNK_SIZE: 64, SEGMENTS: 32, RENDER_DISTANCE: 3, CHUNKS_PER_FRAME: 2,
  WATER_LEVEL: -1.5,
  WORLD_SEED: Number(new URLSearchParams(location.search).get('seed')) || 1 + Math.floor(Math.random() * 1e6), // new world each visit
  MAX_SPEED: 45, ACCEL: 22, BRAKE: 40, TURN: 2.1, VIEW: 1100
};
load(CFG);
