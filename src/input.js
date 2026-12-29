export const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
export const down = (...c) => c.some(k => keys[k]);
for (const el of document.querySelectorAll('[data-k]')) {
  const set = v => e => { e.preventDefault(); keys[el.dataset.k] = v; };
  el.addEventListener('pointerdown', set(true));
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, set(false));
}
