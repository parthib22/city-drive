// All sound is synthesised. Sources -> buses -> compressor -> speakers, with a shared reverb
import { CFG } from './config.js';
export function makeAudio() {
  let ac, noise, master, wet, bus = {}, loop = {}, travelled = 0, wait = 3, paused = false, muted = false;
  const rand = (a, b) => a + Math.random() * (b - a);
  const node = (type, props = {}) => {
    const n = ac['create' + type]();
    for (const k in props) n[k] && n[k].value !== undefined ? (n[k].value = props[k]) : (n[k] = props[k]);
    return n;
  };
  const chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
  const start = () => {
    if (ac) { if (!paused) ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = node('Gain');
    chain(master, node('DynamicsCompressor', { threshold: -18, ratio: 4, attack: 0.005, release: 0.25 }), ac.destination);
    const impulse = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);
    for (let c = 0; c < 2; c++) impulse.getChannelData(c).forEach((_, i, d) => d[i] = rand(-1, 1) * (1 - i / d.length) ** 3);
    wet = node('Convolver', { buffer: impulse });
    chain(wet, node('Gain', { gain: 0.5 }), master);
    for (const k of ['engine', 'effects', 'ambience']) (bus[k] = node('Gain')).connect(master);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    noise.getChannelData(0).forEach((_, i, d) => d[i] = rand(-1, 1));
    const layer = (name, source, type, freq, out) => {
      const f = node('BiquadFilter', { type, frequency: freq }), g = node('Gain', { gain: 0 });
      chain(source, f, g, bus[out]); source.start();
      loop[name] = { f: f.frequency, g: g.gain, s: source };
    };
    const hiss = () => node('BufferSource', { buffer: noise, loop: true, playbackRate: rand(0.9, 1.1) });
    layer('engine', node('Oscillator', { type: 'sawtooth' }), 'lowpass', 500, 'engine');
    layer('sub', node('Oscillator', { type: 'square' }), 'lowpass', 180, 'engine');
    layer('skid', hiss(), 'bandpass', 1800, 'effects');
    layer('roll', hiss(), 'bandpass', 400, 'effects');
    layer('wind', hiss(), 'lowpass', 300, 'ambience');
    layer('city', hiss(), 'lowpass', 140, 'ambience');
    layer('rumble', hiss(), 'lowpass', 110, 'effects'); layer('jet', hiss(), 'bandpass', 700, 'effects');
    layer('whine', node('Oscillator', { type: 'sawtooth', frequency: 950 }), 'bandpass', 1900, 'effects');
  };
  // one-shot sound; farther ones are quieter, duller and more reverberant
  const hit = (freq, length, gain, out, far = 0, tone = false) => {
    const t = ac.currentTime, src = tone ? node('Oscillator', { type: 'triangle', frequency: freq }) : node('BufferSource', { buffer: noise });
    const low = node('BiquadFilter', { type: 'lowpass', frequency: tone ? 9000 - far * 8000 : freq }), g = node('Gain', { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * (1 - far * 0.7), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const pan = node('StereoPanner', { pan: far ? rand(-0.8, 0.8) : rand(-0.15, 0.15) });
    chain(src, low, g, pan, bus[out]);
    chain(pan, node('Gain', { gain: 0.1 + far }), wet);
    src.start(t, tone ? undefined : rand(0, 2)); src.stop(t + length + 0.05);
  };
  const to = (p, v, k = 0.12) => p.setTargetAtTime(v, ac.currentTime, k);
  const SURFACE = { road: [420, 0.05, 900], grass: [230, 0.12, 500], sand: [950, 0.14, 1700] };
  const onKey = e => { start(); if (e.code === 'KeyM') muted = !muted; };
  addEventListener('keydown', onKey); addEventListener('pointerdown', start);
  return {
    update(dt, car, drifting, surface) {
      if (!ac) return;
      const v = Math.abs(car.speed), [tone, level, click] = SURFACE[surface];
      to(master.gain, muted ? 0 : CFG.VOLUME);
      to(bus.engine.gain, CFG.ENGINE_VOLUME); to(bus.effects.gain, CFG.EFFECTS_VOLUME); to(bus.ambience.gain, CFG.AMBIENCE_VOLUME);
      const rev = 45 + (v % 15) * 5 + v * 1.5;
      to(loop.engine.s.frequency, rev, 0.05); to(loop.sub.s.frequency, rev / 2, 0.05);
      to(loop.engine.g, 0.06 + v * 0.001); to(loop.sub.g, 0.05);
      to(loop.roll.f, tone); to(loop.roll.g, Math.min(v / 45, 1) * level);
      to(loop.skid.g, drifting ? rand(0.06, 0.1) : 0, 0.05); to(loop.skid.f, rand(1500, 2100));
      to(loop.wind.g, 0.04 + v * 0.003 + Math.max(0, car.y) * 0.006, 0.4); to(loop.wind.f, 250 + v * 14, 0.4);
      to(loop.city.g, surface === 'road' ? 0.12 : 0.03, 1);
      travelled += v * dt;
      if (travelled > rand(3, 5)) { travelled = 0; hit(click * rand(0.7, 1.4), rand(0.05, 0.12), Math.min(v / 30, 1) * rand(0.12, 0.28), 'effects'); }
      if ((wait -= dt) < 0) { // distant life: birds over grass, horns in town
        wait = rand(2, 7);
        const bird = surface === 'grass';
        hit(bird ? rand(2200, 3800) : rand(280, 440), bird ? 0.18 : 0.5, 0.08, 'ambience', rand(0.3, 0.9), true);
      }
    },
    crash() { if (ac) { hit(700, 0.45, 0.7, 'effects'); hit(2600, 0.2, 0.3, 'effects'); } },
    // louder as a train or a landing or departing aircraft comes closer
    traffic(near) {
      if (!ac) return;
      const train = Math.max(0, 1 - near.train / 140) ** 2, jet = Math.max(0, 1 - near.plane / 500) ** 2;
      to(loop.rumble.g, train * 0.9); to(loop.jet.g, jet * 0.8); to(loop.jet.f, 350 + jet * 1100); to(loop.whine.g, jet * 0.05);
      if (train > 0.05 && ac.currentTime % 0.55 < 0.02) { hit(900, 0.06, train * 0.5, 'effects'); hit(600, 0.08, train * 0.4, 'effects'); }
    },
    pause(on) { paused = on; if (ac) on ? ac.suspend() : ac.resume(); },
    dispose() { removeEventListener('keydown', onKey); removeEventListener('pointerdown', start); ac?.close(); ac = null; }
  };
}
