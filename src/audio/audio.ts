// All sounds are made in code with the Web Audio API (no sound files).
import type { AppSettings } from '../settings/settings';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let fxGain: GainNode | null = null;
let musicTimer: number | null = null;
let settings: AppSettings['sound'] | null = null;

function ac(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.connect(master);
    fxGain = ctx.createGain();
    fxGain.connect(master);
    applyVolumes();
  } catch {
    ctx = null;
  }
  return ctx;
}

function applyVolumes() {
  if (!ctx || !master || !settings) return;
  master.gain.value = settings.mute ? 0 : settings.master;
  if (musicGain) musicGain.gain.value = settings.music * 0.35;
  if (fxGain) fxGain.gain.value = settings.effects;
}

export function setSoundSettings(s: AppSettings['sound']) {
  settings = s;
  applyVolumes();
  if (ctx) {
    if (s.music > 0 && !s.mute) startMusic();
    else stopMusic();
  }
}

/** Call from a click so the browser allows sound. */
export function unlockAudio() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
  if (settings && settings.music > 0 && !settings.mute) startMusic();
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, when = 0, dest?: AudioNode) {
  const c = ac();
  if (!c || !fxGain) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest ?? fxGain);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function knock(when = 0, pitch = 1, vol = 0.5) {
  const c = ac();
  if (!c || !fxGain) return;
  const t = c.currentTime + when;
  const len = Math.floor(c.sampleRate * 0.06);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900 * pitch;
  bp.Q.value = 3;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(bp);
  bp.connect(g);
  g.connect(fxGain);
  src.start(t);
  tone(320 * pitch, 0.08, 'triangle', vol * 0.25, when);
}

export type SoundName = 'click' | 'place' | 'clack' | 'success' | 'error' | 'score' | 'bingo' | 'win' | 'shuffle' | 'turn' | 'achievement';

export function play(name: SoundName) {
  if (!settings || settings.mute) return;
  const c = ac();
  if (!c) return;
  switch (name) {
    case 'click':
      tone(660, 0.05, 'triangle', 0.12);
      break;
    case 'place':
      if (settings.letters) knock(0, 1.1, 0.5);
      break;
    case 'clack':
      if (settings.letters) { knock(0, 1, 0.4); knock(0.07, 1.25, 0.3); }
      break;
    case 'shuffle':
      if (settings.letters) for (let i = 0; i < 5; i++) knock(i * 0.045, 0.9 + Math.random() * 0.5, 0.25);
      break;
    case 'success':
      [523, 659, 784].forEach((f, i) => tone(f, 0.25, 'sine', 0.18, i * 0.07));
      break;
    case 'score':
      if (settings.score) { tone(880, 0.15, 'sine', 0.15); tone(1320, 0.2, 'sine', 0.1, 0.06); }
      break;
    case 'error':
      tone(220, 0.18, 'triangle', 0.18);
      tone(196, 0.22, 'triangle', 0.15, 0.1);
      break;
    case 'bingo':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.16, i * 0.08));
      break;
    case 'win':
      [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'sine', 0.16, i * 0.13));
      break;
    case 'turn':
      tone(587, 0.12, 'sine', 0.08);
      break;
    case 'achievement':
      [784, 988, 1175].forEach((f, i) => tone(f, 0.3, 'sine', 0.14, i * 0.09));
      break;
  }
}

// ---- gentle background music: slow chords and a soft melody, made in code ----
const CHORDS = [
  [261.6, 329.6, 392.0],
  [220.0, 261.6, 329.6],
  [174.6, 220.0, 261.6],
  [196.0, 246.9, 293.7],
];
let bar = 0;
function musicStep() {
  const c = ac();
  if (!c || !musicGain) return;
  const chord = CHORDS[bar % CHORDS.length];
  chord.forEach((f, i) => tone(f / 2, 3.6, 'sine', 0.05, i * 0.02, musicGain!));
  const notes = [chord[2], chord[1] * 2, chord[2] * 2, chord[0] * 2];
  for (let i = 0; i < 4; i++) if (Math.random() < 0.6) tone(notes[(i + bar) % 4], 0.9, 'triangle', 0.03, i * 0.9, musicGain!);
  bar++;
}
function startMusic() {
  if (musicTimer != null) return;
  if (!ac()) return;
  musicStep();
  musicTimer = window.setInterval(musicStep, 3600);
}
function stopMusic() {
  if (musicTimer != null) window.clearInterval(musicTimer);
  musicTimer = null;
}

// ---- speech ----
export function speak(word: string, accent: 'en-US' | 'en-GB', enabled = true) {
  if (!enabled || !settings || settings.mute || !settings.voice) return false;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return false;
    const u = new SpeechSynthesisUtterance(word.toLowerCase());
    u.lang = accent;
    const voices = synth.getVoices();
    const v = voices.find((x) => x.lang === accent) ?? voices.find((x) => x.lang.startsWith('en'));
    if (v) u.voice = v;
    u.rate = 0.85;
    u.volume = Math.min(1, settings.master + 0.2);
    synth.cancel();
    synth.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
