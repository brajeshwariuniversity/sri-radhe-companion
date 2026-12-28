// What Rasika said today about eating: a fast (and until when), meals already taken. Kept by the app, so Śrī Rādhe never asks again.
import { getSettings, kv } from './store';
import { mins, toMin, hm } from './kala';

type Meal = 'breakfast' | 'lunch' | 'dinner';
type Day = { d: string; fast: boolean; until: number; ate: Meal[] }; // until: minutes from midnight, -1 = whole day
const today = () => new Date().toDateString();
const load = (): Day => { const v = kv.get<Day>('care', { d: '', fast: false, until: -1, ate: [] }); return v.d === today() ? v : { d: today(), fast: false, until: -1, ate: [] }; };

const FAST = /(व्रत|उपवास|उपवासी|एकादशी|निर्जल|फलाहार|\bfast(ing|ed)?\b|\bvrat(a)?\b|\bupvas\b|\bekadashi\b)/i;
const ATE = /(खा लिया|खा ली|खा चुकी|खा चुका|कर लिया|ले लिया|प्रसाद पा लिया|पा लिया|\b(i\s+)?(ate|had|have had|took)\b)/i;
const MEAL_WORD: [Meal, RegExp][] = [
  ['breakfast', /(सुबह का प्रसाद|morning prasad|नाश्ता|नाश्ते|ब्रेकफ़ास्ट|ब्रेकफास्ट|\bbreakfast\b)/i],
  ['lunch', /(दोपहर का प्रसाद|midday prasad|noon prasad|दोपहर का खाना|लंच|\blunch\b)/i],
  ['dinner', /(रात का प्रसाद|शाम का प्रसाद|evening prasad|night prasad|रात का खाना|डिनर|\bdinner\b|\bsupper\b)/i],
];

// "12 बजे", "12 pm", "दोपहर 1", "शाम 6:30" → minutes; -1 if no time
function timeIn(t: string): number {
  const m = /(\d{1,2})(?:[:.](\d{2}))?\s*(am|a\.m\.?|pm|p\.m\.?|बजे)?/i.exec(t);
  if (!m) return -1;
  let h = +m[1]; const min = m[2] ? Math.min(59, +m[2]) : 0;
  if (h > 23) return -1; // bounds
  const pm = /pm|p\.m/i.test(m[3] || '') || /(दोपहर|शाम|रात|evening|afternoon|night)/i.test(t);
  const am = /am|a\.m/i.test(m[3] || '') || /(सुबह|morning)/i.test(t);
  if (pm && h < 12) h += 12;
  else if (!am && h >= 1 && h <= 6) h += 12; // shortcut: "till 4" with no am/pm means afternoon
  return h * 60 + min;
}

export const mealNow = (): Meal => {
  const s = getSettings(); const m = mins();
  const lunch = toMin(s.meals.lunch), dinner = toMin(s.meals.dinner);
  return m < lunch - 90 ? 'breakfast' : m < dinner - 90 ? 'lunch' : 'dinner';
};

// call with each thing Rasika said; returns true if it changed what is known today
export function noteSaid(text: string): boolean {
  if (!text || text.length > 600) return false; // bounds
  const d = load(); let changed = false;
  if (FAST.test(text) && !/(नहीं|\bnot\b|\bno\b|तोड़|खोल|\bbroke|\bbreak my\b)/i.test(text)) {
    d.fast = true; const u = timeIn(text); if (u >= 0) d.until = u; changed = true;
  } else if (FAST.test(text) && /(तोड़|खोल|\bbroke|\bbreak my\b)/i.test(text)) { d.until = mins(); changed = true; }
  if (ATE.test(text)) {
    const named = MEAL_WORD.filter(([, r]) => r.test(text)).map(([k]) => k);
    for (const k of named.length ? named : [mealNow()]) if (!d.ate.includes(k)) { d.ate.push(k); changed = true; }
  }
  if (changed) { kv.set('care', d); console.info('care noted', d); }
  return changed;
}

export const fastingNow = () => { const d = load(); return d.fast && (d.until < 0 || mins() < d.until); };
export const ateToday = (k: Meal) => load().ate.includes(k);

// one line for Śrī Rādhe: what she may and may not ask about food right now
export function careNote(): string {
  const d = load(); const meal = mealNow();
  const en = { breakfast: 'morning prasādam (सुबह का प्रसाद)', lunch: 'midday prasādam (दोपहर का प्रसाद)', dinner: 'evening prasādam (रात का प्रसाद)' }[meal];
  if (fastingNow()) return `TODAY SHE IS FASTING${d.until >= 0 ? ` until ${hm(d.until)}` : ''}. Do NOT ask whether she has eaten, had breakfast, lunch or anything; do not offer food. Encourage her fast lovingly${d.until >= 0 ? `; after ${hm(d.until)} you may ask whether she has broken her fast with prasādam` : ''}.`;
  const after = d.fast && d.until >= 0 ? `She fasted today until ${hm(d.until)}; that time has passed. ` : '';
  const done = d.ate.length ? `She already told you today she had: ${d.ate.join(', ')} — never ask about these again. ` : '';
  return `${after}${done}MEALS BY TIME: it is now ${meal} time — if you ask about food at all, ask only about ${en}${d.ate.includes(meal) ? ' — but she already had it, so do not ask' : ''}. Never ask about breakfast after the morning, nor about dinner before evening.`;
}

// her vows: never ask about, suggest, joke about or answer questions on these
export const VOWS = `HER VOWS — STRICT: she and her family never take tea, coffee, Pepsi, Coca-Cola, Thums Up or any cola or soft drink with caffeine, meat, fish, eggs, onion or garlic, and never touch intoxication of any kind (alcohol, tobacco, pān, drugs), gambling or illicit sex. Never ask about these, never suggest or mention them (no "चाय", "कॉफ़ी", "कोल्ड ड्रिंक", "पेप्सी", "कोला", "थम्स अप", "अंडा", "प्याज़-लहसुन"), never joke about them. If she or anyone asks a question about them, do not answer it: lovingly turn the talk to Kṛṣṇa, the holy name or prasādam in one sentence. Food you speak of is only pure vegetarian prasādam offered to Kṛṣṇa.
PRASĀDAM: she eats only food first offered to the Lord. So never say खाना, भोजन, नाश्ता, लंच, डिनर, "eat", "food", "breakfast", "lunch" or "dinner" — always say प्रसाद / prasādam: "सुबह का प्रसाद", "दोपहर का प्रसाद", "रात का प्रसाद", "प्रसाद पाया?" (never "खाना खाया?"), "have you honoured prasādam?".`;
