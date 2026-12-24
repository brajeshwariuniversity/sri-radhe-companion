// The eight periods of the day (aṣṭa-kālīya-līlā). Minutes from midnight, as given in Govinda-līlāmṛta (night ends 3:36 a.m.).
export type KalaKey = 'nisanta' | 'pratah' | 'purvahna' | 'madhyahna' | 'aparahna' | 'sayam' | 'pradosa' | 'ratri';
export type Kala = { k: KalaKey; en: string; hi: string; from: number; to: number };
export const KALAS: Kala[] = [
  { k: 'nisanta', en: 'Niśānta', hi: 'निशान्त', from: 216, to: 360 },
  { k: 'pratah', en: 'Prātaḥ', hi: 'प्रातः', from: 360, to: 504 },
  { k: 'purvahna', en: 'Pūrvāhna', hi: 'पूर्वाह्न', from: 504, to: 648 },
  { k: 'madhyahna', en: 'Madhyāhna', hi: 'मध्याह्न', from: 648, to: 936 },
  { k: 'aparahna', en: 'Aparāhna', hi: 'अपराह्न', from: 936, to: 1080 },
  { k: 'sayam', en: 'Sāyaṃ', hi: 'सायं', from: 1080, to: 1224 },
  { k: 'pradosa', en: 'Pradoṣa', hi: 'प्रदोष', from: 1224, to: 1368 },
  { k: 'ratri', en: 'Rātri', hi: 'रात्रि', from: 1368, to: 216 },
];
export const KEYS = KALAS.map((x) => x.k);
export const mins = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export const hm = (m: number) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`;
export const toMin = (s: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : -1; };
export const inRange = (m: number, a: number, b: number) => (a <= b ? m >= a && m < b : m >= a || m < b);
export const kalaAt = (d = new Date()) => KALAS.find((x) => inRange(mins(d), x.from, x.to)) || KALAS[0];
export const kalaOf = (k: string) => KALAS.find((x) => x.k === k);
// how far (0..1) we are into a period now
export function progress(k: Kala, d = new Date()) {
  const len = (k.to - k.from + 1440) % 1440;
  const done = (mins(d) - k.from + 1440) % 1440;
  return Math.min(0.999, Math.max(0, done / len));
}
