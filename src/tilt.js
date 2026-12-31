// Tilt steering: turn the phone like a steering wheel, in any screen orientation
import { CFG } from './config.js';
const RAD = Math.PI / 180;
// -1 (full right) .. 1 (full left), from how far the screen's right edge is raised
export function tiltSteer(beta, gamma, angle, sensitivity = 1) {
  const x = -Math.cos(beta * RAD) * Math.sin(gamma * RAD), y = Math.sin(beta * RAD);
  const right = x * Math.cos(angle * RAD) - y * Math.sin(angle * RAD);
  const deg = Math.asin(Math.max(-1, Math.min(1, right))) / RAD;
  return Math.sign(deg) * Math.min(1, Math.max(0, Math.abs(deg) - 3) * sensitivity / 25); // 3° dead zone
}
export const tilt = { steer: 0 };
let listening = false, seen = false;
function read(e) {
  if (e.beta === null || e.gamma === null) return;
  seen = true;
  tilt.steer = tiltSteer(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0, CFG.TILT_SENS);
}
// switches between gyro and button steering; resolves to a message if gyro cannot start
export async function setGyro(on) {
  removeEventListener('deviceorientation', read);
  listening = false; tilt.steer = 0;
  document.body.classList.remove('tilting');
  if (!on) return '';
  try { // iPhones ask for permission, and only from a tap
    const ask = window.DeviceOrientationEvent?.requestPermission;
    if (ask && await ask.call(DeviceOrientationEvent) !== 'granted') return 'Motion access was blocked';
  } catch { return 'Tap Gyro to allow motion access'; }
  listening = true; seen = false;
  addEventListener('deviceorientation', read);
  document.body.classList.add('tilting');
  await new Promise(done => setTimeout(done, 1500));
  if (listening && !seen) { await setGyro(false); return 'No gyro sensor found'; }
  return '';
}
