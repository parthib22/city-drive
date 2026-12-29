import { CFG } from './config.js';
import { QUALITY_CONFIG as Q } from './quality.js';
import { save, reset } from './prefs.js';
import { keys } from './input.js';
// [object, key, label, min, max, step] ; no range = on/off ; * = needs reload
const GROUPS = {
  Driving: [[CFG,'MAX_SPEED','Top speed',15,90,1], [CFG,'ACCEL','Acceleration',8,60,1], [CFG,'BRAKE','Braking',10,90,1], [CFG,'TURN','Steering',0.8,3.5,0.1], [CFG,'FOV','Field of view',45,100,1]],
  Graphics: [[Q,'exposure','Brightness',0.2,1.2,0.05], [Q,'fogDensity','Fog',0,0.012,0.0004], [Q,'pixelRatio','Max resolution',0.6,2,0.1], [CFG,'RENDER_DISTANCE','Render distance',1,5,1], [Q,'godRays','God rays'], [Q,'motionBlur','Motion blur'], [Q,'colorGrade','Color grading'], [Q,'dust','Dust particles'], [Q,'reflections','Water reflections *'], [Q,'shadows','Shadows *']],
  Sky: [[CFG,'CLOUD_DENSITY','Cloud density',0,1,0.05], [CFG,'CLOUD_HEIGHT','Cloud altitude',80,400,10], [CFG,'WIND','Wind speed',0,40,1]],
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
  add('h2', 'Paused'); button('Resume', toggle); button('Reset car', () => { onResetCar(); toggle(); });
  for (const [title, items] of Object.entries(GROUPS)) {
    add('h3', title);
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
