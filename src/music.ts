// Soft background music from real recordings (bansuri, sitar…) that you put in public/music/.
// One file per time of day: the reading of Govinda-līlāmṛta uses the period of the pastime; talking and the other
// books use the time now (or talk.mp3 if you add one). A missing file simply means no music for that time.
import { voiceBusy, PHONE } from './audio';
import { ui, subscribe, isSuspended } from './live';
import { getSettings } from './store';
import { kalaAt } from './kala';
import { isBookKey } from './library';

export const MUSIC_FILES = ['nisanta', 'pratah', 'purvahna', 'madhyahna', 'aparahna', 'sayam', 'pradosa', 'ratri', 'talk'];
const missing = new Set<string>(); // files that are not there; not asked for again this run (bounds: 9)

let el: HTMLAudioElement | null = null;   // the track playing now
let name: string | null = null;
let timer: number | null = null;

function fadeOutAndStop(a: HTMLAudioElement) {
  // detach first: clearing the source fires an 'error' event, which must not mark the file as missing
  a.onerror = null; a.ontimeupdate = null; a.onended = null;
  const step = () => { a.volume = Math.max(0, a.volume - 0.05); if (a.volume > 0.001) setTimeout(step, 80); else { a.pause(); a.removeAttribute('src'); a.load(); } };
  step();
}

// a short clip loops smoothly: 3 s before it ends the same clip starts again softly underneath (cross-fade)
const XF = 3;
function crossLoop(a: HTMLAudioElement, n: string) {
  if (el !== a || name !== n || !a.duration || a.duration < XF * 2 || a.duration - a.currentTime > XF) return;
  a.ontimeupdate = null;
  const b = new Audio(a.src);
  b.loop = false; b.volume = 0; b.ontimeupdate = () => crossLoop(b, n);
  b.onerror = () => { console.warn('music loop could not load', n); if (el === b) { el = null; name = null; } };
  b.play().catch((e) => console.warn('music loop failed', n, e?.message));
  el = b; // tick() raises b to the right volume
  fadeOutAndStop(a);
}
function switchTo(next: string | null) {
  if (next === name) return;
  if (el) { fadeOutAndStop(el); el = null; }
  name = next;
  if (!next || missing.has(next)) return;
  const a = new Audio(`./music/${next}.mp3`);
  a.loop = false; a.volume = 0; a.preload = 'auto';
  a.ontimeupdate = () => crossLoop(a, next);
  a.onerror = () => { if (a.error?.code !== 4 && a.error?.code !== 2) { console.warn('music error', next, a.error?.code); } else { console.info('no music file for', next, '— add public/music/' + next + '.mp3'); missing.add(next); } if (el === a) { el = null; name = null; } };
  a.play().catch((e) => console.warn('music could not play', next, e?.message));
  a.onended = () => { if (el === a) { a.currentTime = 0; a.play().catch(() => {}); } }; // a clip shorter than 6 s just repeats
  el = a;
}

function tick() {
  const s = getSettings();
  const off = s.musicOn === false || isSuspended() || ui.paused || ui.state === 'off';
  const reading = ui.state === 'pastime';
  const talking = !reading;
  const want = off ? null
    : reading && !isBookKey(ui.period) ? ui.period                 // the pastime's own time of day
    : talking && !missing.has('talk') ? 'talk'                      // your own calm track for conversations, if added
    : kalaAt().k;                                                   // otherwise the time now
  switchTo(want);
  if (!el) return;
  // the voices stay clear: music goes down while anyone speaks; on phones, lower still while she listens to you
  const base = Math.max(0, Math.min(1, s.musicVol ?? 0.35)); // the slider is the real volume (0–100 %)
  const target = base * (voiceBusy() ? 0.35 : 1) * (PHONE && talking ? 0.5 : 1);
  el.volume += Math.max(-0.04, Math.min(0.04, target - el.volume)); // gentle fades
}

export function startMusic() {
  if (timer !== null) return;
  timer = window.setInterval(tick, 150);
  subscribe(tick);
}
