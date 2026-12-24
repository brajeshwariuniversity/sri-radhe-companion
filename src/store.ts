import { useSyncExternalStore } from 'react';

export type Settings = {
  lang: 'hi' | 'en';
  voices: Record<string, string>;
  meals: { breakfast: string; lunch: string; dinner: string };
  quiet: { from: string; to: string };
  careHours: number;      // she checks on you after this many hours of silence
  pastimeEveryMin: number; // she brings the pastime "happening now" this often (0 = only at period starts)
  proactive: boolean;     // she starts conversations on this device
  sensitivity: number;    // microphone loudness that wakes her (lower = more sensitive)
  liveBook: boolean;
  waitMs: number;         // how long a pause in your speech must be before she answers      // book lines in each character's live voice (instant) instead of the read-aloud voices
};
const isElectron = typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent);
const DEF: Settings = {
  lang: 'hi', voices: {},
  meals: { breakfast: '08:30', lunch: '13:30', dinner: '20:30' },
  quiet: { from: '23:00', to: '05:00' },
  careHours: 2.5, pastimeEveryMin: 90, proactive: isElectron, sensitivity: 0.02, liveBook: true, waitMs: 1800,
};
const KEY = 'sri-radhe-settings';
let cur: Settings = load();
const subs = new Set<() => void>();
function load(): Settings {
  try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...DEF, ...j, meals: { ...DEF.meals, ...j.meals }, quiet: { ...DEF.quiet, ...j.quiet } }; }
  catch (e: any) { console.warn('settings unreadable, using defaults', e?.message); return DEF; }
}
export const getSettings = () => cur;
export function setSettings(f: (s: Settings) => Settings) {
  cur = f(cur);
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e: any) { console.warn('settings not saved', e?.message); }
  subs.forEach((s) => s());
}
export const useSettings = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => cur);
export { isElectron };

// small persistent key/value helpers (pastime position, fired events, recent talk)
export const kv = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('sr:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('sr:' + k, JSON.stringify(v)); } catch (e: any) { console.warn('kv save failed', k, e?.message); } },
};
