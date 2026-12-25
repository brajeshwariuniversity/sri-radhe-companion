// Soft background music, made live in the browser (no music files, nothing to download).
// A tanpura drone always; over it a bansuri or sitar plays slow phrases in the rāga of that time of the day.
// It follows what you hear: the period of the pastime being read, or the time now while Śrī Rādhe or a character talks.
import { outCtx, voiceBusy, PHONE } from './audio';
import { ui, subscribe, isSuspended } from './live';
import { getSettings } from './store';
import { kalaAt } from './kala';
import { isBookKey } from './library';

type Mood = { raga: number[]; lead: 'bansuri' | 'sitar' | 'both'; pace: number };
// rāga notes as semitones above Sa; pace = average seconds between notes
const MOODS: Record<string, Mood> = {
  nisanta: { raga: [0, 1, 4, 5, 6, 9, 11], lead: 'bansuri', pace: 2.6 },   // Lalit — before dawn
  pratah: { raga: [0, 1, 4, 5, 7, 8, 11], lead: 'sitar', pace: 2.0 },      // Bhairav — morning
  purvahna: { raga: [0, 2, 4, 5, 7, 9, 11], lead: 'both', pace: 1.8 },     // Bilāval — forenoon
  madhyahna: { raga: [0, 2, 5, 7, 10], lead: 'bansuri', pace: 2.0 },       // Sāraṅg — midday
  aparahna: { raga: [0, 1, 3, 6, 7, 8, 11], lead: 'sitar', pace: 2.2 },    // Multānī — afternoon
  sayam: { raga: [0, 2, 4, 6, 7, 9, 11], lead: 'both', pace: 2.2 },        // Yaman — evening
  pradosa: { raga: [0, 2, 3, 5, 9, 10], lead: 'bansuri', pace: 2.4 },      // Bāgeśrī — early night
  ratri: { raga: [0, 2, 4, 5, 7, 9, 10], lead: 'both', pace: 2.0 },        // Khamāj — night, the rāsa
};
const SA = 146.83; // D3
const hz = (semi: number) => SA * Math.pow(2, semi / 12);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let mood: string | null = null;
let soft = false;            // while someone talks: drone and only a few notes
let timer: number | null = null;
let nextDrone = 0, nextNote = 0, step = 0, lastIdx = 0;
const plucks = new Map<string, AudioBuffer>();

// Karplus-Strong pluck, made once per pitch and kept; bounds: at most 64 kept
function pluck(f: number, secs: number, bright: number): AudioBuffer {
  const key = `${f.toFixed(1)}|${secs}|${bright}`;
  const got = plucks.get(key); if (got) return got;
  const c = ctx!, n = Math.floor(c.sampleRate * secs), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  const p = Math.max(2, Math.round(c.sampleRate / f)), ring = new Float32Array(p);
  for (let i = 0; i < p; i++) ring[i] = Math.random() * 2 - 1;
  const decay = 0.4985 + 0.0013 * (1 - bright);
  for (let i = 0, j = 0; i < n; i++, j = (j + 1) % p) {
    const a = ring[j], b = ring[(j + 1) % p];
    ring[j] = (a + b) * decay + (Math.random() - 0.5) * 0.002 * bright; // the small buzz of a jawārī bridge
    d[i] = a;
  }
  if (plucks.size > 64) plucks.delete(plucks.keys().next().value as string);
  plucks.set(key, buf);
  return buf;
}
function playPluck(f: number, t: number, vol: number, secs: number, bright: number) {
  const src = ctx!.createBufferSource(); src.buffer = pluck(f, secs, bright);
  const g = ctx!.createGain(); g.gain.value = vol;
  src.connect(g).connect(master!); src.start(t);
}
// bansuri: soft sine with a little breath and a slow vibrato
function playFlute(f: number, t: number, dur: number, vol: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
  const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
  const lfo = c.createOscillator(); lfo.frequency.value = 4.8; const depth = c.createGain(); depth.gain.value = f * 0.006;
  lfo.connect(depth).connect(o.frequency); lfo.connect(depth).connect(o2.frequency);
  const g = c.createGain(); const g2 = c.createGain(); g2.gain.value = 0.12;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.25); g.gain.setValueAtTime(vol, t + dur - 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
  const nb = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * 0.05;
  const breath = c.createBufferSource(); breath.buffer = nb;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2;
  o.connect(g); o2.connect(g2).connect(g); breath.connect(bp).connect(g); g.connect(master!);
  [o, o2, lfo, breath].forEach((x) => { x.start(t); x.stop(t + dur + 0.05); });
}

function schedule() {
  if (!ctx || !master || !mood) return;
  const m = MOODS[mood] || MOODS.ratri, now = ctx.currentTime, ahead = now + 0.6;
  // tanpura: Pa, Sa', Sa', Sa — one string every 1.1 s
  while (nextDrone < ahead) {
    const t = Math.max(nextDrone, now + 0.02);
    const semi = [-5, 12, 12, 0][step % 4];
    playPluck(hz(semi - 12), t, 0.35, 3.2, 1);
    step++; nextDrone = t + 1.1;
  }
  // the lead: a slow walk on the rāga, resting on Sa or Pa; fewer notes while someone talks
  while (nextNote < ahead) {
    const t = Math.max(nextNote, now + 0.05);
    const gap = m.pace * (soft ? 2.5 : 1) * (0.6 + Math.random() * 0.9);
    if (Math.random() < (soft ? 0.55 : 0.2)) { nextNote = t + gap; continue; } // silence is part of the music
    const len = m.raga.length;
    lastIdx = Math.max(-len, Math.min(len * 2 - 1, lastIdx + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    if (Math.random() < 0.15) lastIdx = Math.random() < 0.5 ? 0 : len; // home to Sa
    const oct = Math.floor(lastIdx / len), semi = m.raga[((lastIdx % len) + len) % len] + 12 * oct + 12;
    const useFlute = m.lead === 'bansuri' || (m.lead === 'both' && Math.random() < 0.55);
    if (useFlute) playFlute(hz(semi), t, Math.min(gap * 0.95, 1.2 + Math.random() * 1.8), 0.16);
    else playPluck(hz(semi), t, 0.3, 2.2, 0.6);
    nextNote = t + gap;
  }
}

function tick() {
  const s = getSettings();
  const want = !s.musicOn || isSuspended() || ui.paused || ui.state === 'off' ? null
    : ui.state === 'pastime' && !isBookKey(ui.period) && MOODS[ui.period] ? ui.period
    : kalaAt().k; // books, and Śrī Rādhe or a character talking: the rāga of the time now
  const talking = ui.state === 'live' || ui.state === 'char' || ui.state === 'connecting' || ui.state === 'sleep';
  if (want !== mood) set(want);
  soft = talking;
  if (!ctx || !master || !mood) return;
  // her voice stays clear: music goes lower while anyone speaks; on phones, lower still so the microphone hears you, not the music
  const base = Math.max(0, Math.min(1, s.musicVol ?? 0.35)) * 0.5;
  const target = base * (voiceBusy() ? 0.45 : 1) * (PHONE && talking ? 0.5 : 1);
  master.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  try { schedule(); } catch (e: any) { console.warn('music schedule failed', e?.message); }
}

function set(next: string | null) {
  mood = next;
  if (!next) { if (master && ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.3); return; }
  try {
    ctx = outCtx();
    if (!master) { master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); }
    nextDrone = nextNote = ctx.currentTime + 0.3; lastIdx = 0;
  } catch (e: any) { console.warn('music could not start', e?.message); mood = null; }
}

export function startMusic() {
  if (timer !== null) return;
  timer = window.setInterval(tick, 250);
  subscribe(tick);
}
