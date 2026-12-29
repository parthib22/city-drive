// Saved menu settings, shared by config.js, quality.js and menu.js
let saved = {};
try { saved = JSON.parse(localStorage.getItem('drive.settings')) || {}; } catch {}
export const prefs = saved;
export function save(key, value) {
  prefs[key] = value;
  try { localStorage.setItem('drive.settings', JSON.stringify(prefs)); } catch {}
}
export function load(target) { for (const k in target) if (k in prefs) target[k] = prefs[k]; }
export function reset() { try { localStorage.removeItem('drive.settings'); } catch {} location.reload(); }
