import { CFG } from './config.js';
import { QUALITY_CONFIG as Q } from './quality.js';
import { save, reset } from './prefs.js';
import { keys } from './input.js';
import { setGyro } from './tilt.js';
import { install } from './install.js';
// steering choices are only for phones: a touch screen whose short side is small
const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) <= 600;
// [object, key, label, min, max, step] ; no range = on/off ; * = needs reload
const GROUPS = {
  Controls: [[CFG,'TILT_SENS','Gyro sensitivity',0.5,2.5,0.1]],
  Driving: [[CFG,'MAX_SPEED','Top speed',15,90,1], [CFG,'ACCEL','Acceleration',8,60,1], [CFG,'BRAKE','Braking',10,90,1], [CFG,'TURN','Steering',0.8,3.5,0.1], [CFG,'FOV','Field of view',45,100,1]],
  Graphics: [[Q,'exposure','Brightness',0.2,1.2,0.05], [Q,'fogDensity','Fog',0,0.012,0.0004], [Q,'pixelRatio','Max resolution',0.6,2,0.1], [CFG,'RENDER_DISTANCE','Render distance',1,5,1], [Q,'godRays','God rays'], [Q,'motionBlur','Motion blur'], [Q,'colorGrade','Color grading'], [Q,'dust','Dust particles'], [Q,'reflections','Water reflections *'], [Q,'shadows','Shadows *']],
  Sky: [[CFG,'CLOUD_DENSITY','Cloud density',0,1,0.05], [CFG,'CLOUD_HEIGHT','Cloud altitude',80,400,10], [CFG,'WIND','Wind speed',0,40,1]],
  'Flights and trains': [[CFG,'FLIGHTS','Flights in the sky',0,16,1], [CFG,'AIRPORT_GAP','Seconds between runway flights',5,120,5], [CFG,'TRAINS','Trains per station gap',0,3,1], [CFG,'TRAIN_SPEED','Train speed',10,80,5]],
  Audio: [[CFG,'VOLUME','Master',0,1,0.05], [CFG,'ENGINE_VOLUME','Engine',0,1,0.05], [CFG,'EFFECTS_VOLUME','Effects',0,1,0.05], [CFG,'AMBIENCE_VOLUME','Ambience',0,1,0.05]]
};
export function makeMenu(onPause, onResetCar) {
  const el = document.createElement('div'); el.id = 'menu'; el.hidden = true;
  const box = document.createElement('div'); el.append(box); document.body.append(el);
  const add = (tag, text, parent = box) => { const n = document.createElement(tag); n.textContent = text; parent.append(n); return n; };
  const button = (text, fn) => add('button', text).onclick = fn;
  const menu = { paused: false };
  const toggle = () => {
    el.hidden = !(menu.paused = !menu.paused);
    for (const k in keys) keys[k] = false;
    onPause(menu.paused);
  };
  add('h2', '').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2l2.9 2.9M16.9 16.9l2.9 2.9M19.8 4.2l-2.9 2.9M7.1 16.9l-2.9 2.9"/></svg>Settings'; button('Resume', toggle); button('Reset car', () => { onResetCar(); toggle(); });
  for (const [title, items] of Object.entries(GROUPS)) {
    if (title === 'Controls' && !phone) continue;
    add('h3', title);
    if (title === 'Controls') {
      const row = add('div', ''), note = add('p', '');
      row.className = 'choice';
      const picks = [['Buttons', false], ['Gyro', true]].map(([text, gyro]) => {
        const b = add('button', text, row);
        b.onclick = () => choose(gyro);
        return [b, gyro];
      });
      const mark = () => picks.forEach(([b, gyro]) => b.classList.toggle('on', gyro === CFG.GYRO));
      const choose = async gyro => {
        CFG.GYRO = gyro; save('GYRO', gyro); mark(); note.textContent = '';
        const problem = await setGyro(gyro);
        if (problem) { note.textContent = problem; CFG.GYRO = false; save('GYRO', false); mark(); }
      };
      mark();
      // a saved gyro choice restarts on the first tap, which iPhones require
      if (CFG.GYRO) addEventListener('click', () => { if (CFG.GYRO) choose(true); }, { once: true });
    }
    for (const [obj, key, label, min, max, step] of items) {
      const row = add('label', label), input = add('input', '', row), out = add('output', '', row);
      if (min === undefined) { input.type = 'checkbox'; input.checked = obj[key]; }
      else { Object.assign(input, { type: 'range', min, max, step, value: obj[key] }); out.textContent = obj[key]; }
      input.oninput = () => {
        obj[key] = min === undefined ? input.checked : Number(input.value);
        if (min !== undefined) out.textContent = obj[key];
        save(key, obj[key]);
      };
    }
  }
  add('h3', 'App');
  button('Install app', async () => { appNote.textContent = await install(); });
  const appNote = add('p', '');
  appNote.className = 'info';
  add('h3', 'World');
  const seed = add('input', '', add('label', 'Seed')); seed.type = 'number'; seed.value = CFG.WORLD_SEED;
  button('Load this seed', () => location.search = '?seed=' + seed.value);
  button('New random world', () => location.search = '?seed=' + (1 + Math.floor(Math.random() * 1e6)));
  button('Apply * changes (reload)', () => location.search = '?seed=' + CFG.WORLD_SEED);
  button('Restore defaults', reset);
  addEventListener('keydown', e => { if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) toggle(); });
  document.getElementById('pause').onclick = toggle;
  return menu;
}
