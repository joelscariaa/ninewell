// Everything heard in the village is made here from noise and simple tones, so there are no sound files.
let ctx = null, out, sea, rain, on = localStorage.getItem('sound') !== 'off', bell = null, next = 0;
export const wantSound = () => on;
export function setSound(v) { on = v; localStorage.setItem('sound', v ? 'on' : 'off'); if (v) wake(); else ctx?.suspend(); }

function wake() { // browsers allow sound only after a tap or a key
  if (!on || document.hidden) return;
  if (!ctx) try {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
    sea = hiss('lowpass', 420); rain = hiss('bandpass', 2600);
  } catch { ctx = null; return; }
  ctx.resume();
}
for (const e of ['pointerup', 'keydown']) addEventListener(e, wake);
document.addEventListener('visibilitychange', () => document.hidden ? ctx?.suspend() : ctx && wake()); // nothing plays, and nothing is spent, behind a closed screen

function noise(seconds) { const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function hiss(type, freq) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
  s.buffer = noise(3); s.loop = true; f.type = type; f.frequency.value = freq; v.gain.value = 0;
  s.connect(f).connect(v).connect(out); s.start(); return v.gain;
}
function tone(freq, length, loud, type = 'sine', slide = freq, delay = 0) {
  const o = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(slide, t + length);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + length);
  o.connect(v).connect(out); o.start(t); o.stop(t + length);
}
function knock(freq, length, loud) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), t = ctx.currentTime;
  s.buffer = noise(length); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2; v.gain.setValueAtTime(loud, t); v.gain.exponentialRampToValueAtTime(.0001, t + length);
  s.connect(f).connect(v).connect(out); s.start();
}
const AT_WORK = { build: [900, .09, .5], repair: [900, .09, .5], wood: [420, .12, .6], stone: [2400, .06, .35], clay: [240, .1, .3], experiment: [1500, .05, .2] };

export function soundscape({ c, sky, x, people, fire }) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, hour = Math.floor(c.hour);
  if (bell !== null && bell !== hour && [6, 12, 18].includes(hour)) for (let i = 0; i < 3; i++) for (const [m, v] of [[1, .22], [2.4, .08], [3.9, .04]]) tone(392 * m, 3, v, 'sine', 392 * m, i * 1.6);
  bell = hour;
  if (t < next) return;
  next = t + .4 + Math.random() * .5;
  sea.setTargetAtTime((.05 + .3 * Math.max(0, Math.min(1, (x - 24) / 24))) * (.7 + .3 * Math.sin(t / 2.2)), t, .8);
  rain.setTargetAtTime({ rain: .1, storm: .24 }[sky] || 0, t, 1);
  if (sky === 'storm' && Math.random() < .03) knock(70, 2.2, 1.6);
  const p = people[Math.floor(Math.random() * people.length)], job = p && AT_WORK[p.act];
  if (job && Math.random() < .7) knock(...job);
  if (fire < 9 && Math.random() < .7) knock(1800 + Math.random() * 1500, .03, .25);
  if (sky === 'sun' && !c.night && c.hour < 19 && Math.random() < .12) { const f = 2100 + Math.random() * 1400; for (let i = 0; i < 3; i++) tone(f, .09, .035, 'sine', f * 1.25, i * .13); }
  if (c.night && sky === 'sun' && Math.random() < .35) for (let i = 0; i < 3; i++) tone(4300, .03, .012, 'square', 4300, i * .06);
}
