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
  waitMs: number;
  userName: string;       // what Śrī Rādhe and everyone call you (empty = Rasika / रसिका)
  userGender: 'f' | 'm';
  naturalTalk: boolean;   // Śrī Rādhe's and the characters' conversations in the natural read-aloud voice (slower) instead of the live voice
  backupVoice: boolean;   // when Google's live voice fails: read on with the backup voice (true) or pause (false)
  calPlace: 'mayapur' | 'vrindavan'; // where the day's tithi is reckoned (sunrise there)
  musicOn: boolean;       // soft rāga music under the voices
  musicVol: number;       // 0–1         // how long a pause in your speech must be before she answers      // book lines in each character's live voice (instant) instead of the read-aloud voices
};
const isElectron = typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent);
const DEF: Settings = {
  lang: 'en', voices: {},
  meals: { breakfast: '08:30', lunch: '13:30', dinner: '20:30' },
  quiet: { from: '23:00', to: '05:00' },
  careHours: 2.5, pastimeEveryMin: 90, proactive: isElectron, sensitivity: 0.02, liveBook: true, waitMs: 1800, userName: '', userGender: 'f', backupVoice: false, naturalTalk: false, calPlace: 'vrindavan', musicOn: true, musicVol: 0.35,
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

// the name everyone calls you; bounds: 40 characters, no quotes or brackets that could break an instruction
export const cleanName = (s: string) => (s || '').replace(/[\[\]{}<>"`\\\n\r]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
export const myName = (hi = cur.lang === 'hi') => cleanName(cur.userName) || (hi ? 'रसिका' : 'Rasika');
// one line for every voice: whom they speak to, and how
export function whoIsShe(): string {
  const n = myName(), he = cur.userGender === 'm';
  return `THE PERSON YOU SPEAK WITH: always call ${he ? 'him' : 'her'} "${n}" — that is ${he ? 'his' : 'her'} name. In messages from the app ${he ? 'he' : 'she'} is called "Rasika"; never say "Rasika" aloud${cleanName(cur.userName) ? '' : ' unless it is the name above'}. ${he ? 'He is a man: wherever these instructions say "she/her" about Rasika, it means him; speak to him as a man (in Hindi with masculine forms, e.g. "तुम आए", "कैसे हो").' : 'She is a woman (in Hindi use feminine forms, e.g. "तुम आई", "कैसी हो").'}`;
}

// small persistent key/value helpers (pastime position, fired events, recent talk)
export const kv = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('sr:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('sr:' + k, JSON.stringify(v)); } catch (e: any) { console.warn('kv save failed', k, e?.message); } },
};
