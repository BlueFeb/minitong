// sound.js — tiny WebAudio sounds. play('pop' | 'coin' | 'tada').
// No-op when settings.sound is false, when AudioContext is missing, or on any error.
// Owned by the shell agent.

import { store } from '../core/store.js';

let ctx = null;

function audio() {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { ctx = new AC(); } catch { ctx = null; }
  return ctx;
}

function soundOn() {
  try { return store.getSettings().sound !== false; } catch { return false; }
}

function tone(ac, { freq, start = 0, dur = 0.12, type = 'sine', gain = 0.08, slideTo = null }) {
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  pop: (ac) => tone(ac, { freq: 520, slideTo: 880, dur: 0.09, gain: 0.07 }),
  coin: (ac) => {
    tone(ac, { freq: 988, dur: 0.09, type: 'triangle', gain: 0.07 });
    tone(ac, { freq: 1319, start: 0.08, dur: 0.22, type: 'triangle', gain: 0.07 });
  },
  tada: (ac) => {
    [523.25, 659.25, 783.99].forEach((f, i) => tone(ac, { freq: f, start: i * 0.09, dur: 0.16, type: 'triangle', gain: 0.06 }));
    tone(ac, { freq: 1046.5, start: 0.27, dur: 0.42, type: 'triangle', gain: 0.07 });
  },
};

/** Play a short sound. Never throws. */
export function play(name) {
  try {
    if (!soundOn()) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    const ac = audio();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    fn(ac);
  } catch {
    /* sound is optional */
  }
}
