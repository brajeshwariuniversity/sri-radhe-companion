// More books: every .json file in src/books becomes a book the app can show and read aloud.
// File format: see BOOKS.md. The file name (without .json) is the book's id.
import { CAST } from './voices';
import LILA_DATA from './data/lila.json';

export type BookLine = { who: string; k?: string; t: string; h?: string; d?: string; v?: string };
export type BookFile = {
  title: string; title_hi?: string; author?: string;
  narrator?: string; // who reads the narration (a cast key); default Vṛndā
  cast?: Record<string, { en: string; hi: string; g?: string }>;
  chapters: { ch: number; title: string; title_hi?: string; lines: BookLine[] }[];
};
export type BookInfo = { id: string; key: string; title: string; title_hi: string; narrator: string; data: BookFile };

const files = import.meta.glob('./books/*.json', { eager: true, import: 'default' }) as Record<string, BookFile>;
export const BOOKS: BookInfo[] = [];
for (const [path, data] of Object.entries(files)) {
  const id = path.replace(/^.*\//, '').replace(/\.json$/, '');
  if (!data || !Array.isArray(data.chapters) || !data.chapters.length) { console.warn('book skipped: no chapters', id); continue; }
  for (const [k, v] of Object.entries(data.cast || {})) if (!CAST[k]) (CAST as any)[k] = v; // the book's own people, with names and voices
  BOOKS.push({ id, key: 'book:' + id, title: data.title || id, title_hi: data.title_hi || data.title || id, narrator: data.narrator || 'vrinda', data });
}
BOOKS.sort((a, b) => a.title.localeCompare(b.title));
export const bookOf = (key: string) => BOOKS.find((b) => b.key === key);
export const isBookKey = (k: string) => k.startsWith('book:');

// which book she means: id or (part of) its English or Hindi title, in any spelling
export function findBook(x: string): BookInfo | undefined {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '');
  const q = plain(x || '');
  if (!q) return undefined;
  const exact = BOOKS.find((b) => plain(b.id) === q);
  if (exact) return exact;
  // closest title wins (e.g. "Gaṇoddeśa-dīpikā" vs "Gaura-gaṇoddeśa-dīpikā")
  let best: BookInfo | undefined; let gap = Infinity;
  for (const b of BOOKS) for (const t of [b.title, b.title_hi, b.id]) {
    const p = plain(t); if (!p || !(p.includes(q) || q.includes(p))) continue;
    const g = Math.abs(p.length - q.length); if (g < gap) { gap = g; best = b; }
  }
  return best;
}

// Looks up associates, family, servants, pets, places and belongings in the books (index first, then passages).
// For Śrī Rādhā-Kṛṣṇa-gaṇoddeśa-dīpikā and any book with an "index". Answers come only from what is found.
type IndexEntry = { name: string; ref: string; desc: string };
const CONTEXT = new Set(['shri', 'sri', 'krsna', 'krishna', 'kṛṣṇa', 'radha', 'radhe', 'radhika', 'rādhā']);
const GAURA = new Set(['gaura', 'gaur', 'gauranga', 'gaurang', 'gauranga', 'mahaprabhu', 'caitanya', 'chaitanya', 'caitany', 'chaitany', 'nimai', 'navadvipa', 'navadwip', 'nabadwip', 'nadiya', 'nadia', 'gaurlila', 'gauralila', 'gosvami', 'goswami', 'gosai', 'gosain', 'pandit', 'pandita', 'thakur', 'thakura', 'acarya', 'acharya', 'prabhu']);
const LILA_W = new Set(['lila', 'leela', 'lil', 'avatar', 'avatara', 'appear', 'appeared', 'became', 'form', 'roop', 'rup']);
const SKIP = new Set(['the', 'and', 'who', 'what', 'whose', 'name', 'names', 'tell', 'about', 'are', 'her', 'his', 'their', 'with', 'from', 'does', 'did', 'have', 'has', 'any', 'all', 'some',
  // Hindi words that carry no name (a Hindi question comes in as Latin letters)
  'kya', 'kaun', 'kon', 'hai', 'hain', 'bare', 'baare', 'mein', 'men', 'aur', 'unki', 'unke', 'unka', 'uski', 'uske', 'uska', 'apni', 'apne', 'batao', 'bataiye', 'bataen', 'tumhari', 'tumhare', 'tumhara', 'meri', 'mere', 'mera', 'kaise', 'kaisi', 'kahan', 'nam', 'naam', 'koi', 'sab', 'sabhi', 'sri', 'shri', 'hote', 'hoti', 'hota', 'hai', 'there', 'which', 'kaun', 'kaunsi', 'konsi', 'batao']);
// Devanagari → plain Latin letters, so a Hindi name or question ("ललिता", "कन्हैया की गायें") can be looked up too
const DV_C: Record<string, string> = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 's', 'ष': 's', 'स': 's', 'ह': 'h', 'ळ': 'l' };
const DV_V: Record<string, string> = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'r', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' };
const DV_M: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'r', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' };
export function toLatin(s: string): string {
  let out = '';
  const ch = [...(s || '')];
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i], n = ch[i + 1] === '़' ? ch[i + 2] : ch[i + 1];
    if (DV_C[c]) { out += DV_C[c]; if (n === '्') { i += ch[i + 1] === '़' ? 2 : 1; } else if (n && DV_M[n]) { out += DV_M[n]; i += ch[i + 1] === '़' ? 2 : 1; } else out += 'a'; }
    else if (DV_V[c]) out += DV_V[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ः') out += 'h';
    else if (c === '़' || c === '्') continue;
    else out += c;
  }
  return out;
}
const plainText = (s: string) => toLatin(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// a person named in a book's index (for talking with anyone of the pastimes, not only the main cast)
export function personInIndex(name: string): { name: string; desc: string } | null {
  const q = plainText(name).replace(/[^a-z]/g, '');
  if (q.length < 3) return null;
  for (const b of BOOKS) {
    const idx = (b.data as any).index as IndexEntry[] | undefined;
    if (!Array.isArray(idx)) continue;
    const hit = idx.find((e) => plainText(e.name).replace(/[^a-z]/g, '') === q) || idx.find((e) => plainText(e.name).replace(/[^a-z]/g, '').startsWith(q));
    if (hit) return { name: hit.name, desc: hit.desc };
  }
  return null;
}
// words a question may use (Hindi or Sanskrit) → the words the English books use
const SYN: Record<string, string[]> = {
  nayika: ['heroine'], nayikaen: ['heroine'], nayikayen: ['heroine'], nayak: ['hero'], nayaka: ['hero'],
  prakar: ['type'], prakaar: ['type'], prakara: ['type'], bhed: ['type'], bheda: ['type'], kind: ['type'], variety: ['type'], varietie: ['type'], form: ['type'],
  yutheshvari: ['group', 'leader'], yuthesvari: ['group', 'leader'], yutha: ['group'], duti: ['messenger'], dooti: ['messenger'], dutika: ['messenger'],
  sahayak: ['assistant'], sahayika: ['assistant'], sakha: ['friend'], premi: ['lover'], premika: ['beloved'], preyasi: ['beloved'],
  kasturi: ['kasturi', 'kausturi'], kausturi: ['kasturi', 'kausturi'],
  parent: ['father', 'mother'], mata: ['mother'], pita: ['father'], pati: ['husband'], sas: ['mother'], seva: ['seva', 'service'], umar: ['age'], ayu: ['age'], rang: ['complexion'], varna: ['complexion'], vastra: ['dress'], kapde: ['dress'], kunj: ['kunja'],
  ekadas: ['ekadasa'], ekadash: ['ekadasa'], ekadasha: ['ekadasa'], ekadasa: ['ekadasa'], gyarah: ['ekadasa'], eleven: ['ekadasa'], bhav: ['bhava'], bhaav: ['bhava'], siddh: ['siddha'], swaroop: ['svarupa'], swarup: ['svarupa'],
  stara: ['stage'], star: ['stage'], level: ['stage'], seedhi: ['stage'], kram: ['stage'], krama: ['stage'],
  uddipan: ['uddipana'], anubhav: ['anubhava'], sattvik: ['sattvika'], vyabhichari: ['vyabhicari'], sthayi: ['sthayi'], viyog: ['vipralambha', 'separation'], milan: ['sambhoga', 'union'],
};
const COUNT_Q = new Set(['how', 'many', 'kitne', 'kitni', 'kitna', 'number', 'total', 'count', 'sankhya']);
const COUNT_LINE = /\b(total|hundred|twenty|twelve|fifteen|sixteen|eighteen|ninety|sixty|seventy|eighty|forty|fifty|thirty)\b/;
const stem = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w); // cows → cow
const wordsOf = (s: string) => plainText(s).split(/[^a-z0-9]+/).filter(Boolean).map(stem);
const countIn = (text: string, want: string[]) => {
  const t = wordsOf(text);
  return want.reduce((n, w) => n + (t.some((x) => x === w || (w.length > 3 && x.startsWith(w))) ? 1 : 0), 0);
};
export function lookUp(query: string, hi: boolean): string {
  const raw = wordsOf(query || '');
  const countQ = raw.some((w) => COUNT_Q.has(w)) || raw.some((w) => w === 'type' || (SYN[w] || []).includes('type')); // "how many types…": the line that gives the total comes first
  const all = [...new Set(raw.filter((w) => w.length > 2 && !SKIP.has(w) && !COUNT_Q.has(w)).flatMap((w) => SYN[w] || [w]))];
  // "who is X in Gaura-līlā": the Gaura words only point to Gaura-gaṇoddeśa-dīpikā; the name is what is searched
  const gauraQ = all.some((w) => GAURA.has(w));
  const isCtx = (w: string) => CONTEXT.has(w) || (gauraQ && (GAURA.has(w) || LILA_W.has(w)));
  let want = all.filter((w) => !isCtx(w));
  let ctx = all.filter((w) => isCtx(w));
  if (!want.length) { want = ctx; ctx = []; } // "Rādhā" alone
  if (!want.length) return 'Ask with a name or a word in English letters (e.g. "Lalitā", "Kṛṣṇa cows", "Rādhā father").';
  const GEN_T = new Set(['type', 'bhava']); // too common in chapter titles to pick a chapter alone
  const wantTopic = want.some((w) => !GEN_T.has(w)) ? want.filter((w) => !GEN_T.has(w)) : want;
  // a mañjarī's own details (kuñja, age, complexion, dress, sevā, parents, mantra, Gaura-līlā form) come from Smaraṇa-paddhati first
  const manjariQ = all.some((w) => w.startsWith('manjar') || w === 'tulasi' || w === 'tulsi');
  if (manjariQ && all.some((w) => w === 'tulasi' || w === 'tulsi') && !want.includes('rati')) want.push('rati');
  const out: string[] = [];
  const found: { s: number; text: string }[] = [];
  for (const b of BOOKS) {
    const idx = (b.data as any).index as IndexEntry[] | undefined;
    if (Array.isArray(idx)) {
      const best = idx
        .map((e) => { const m = countIn(e.name + ' ' + e.desc, want), n = countIn(e.name, want) * 3 + countIn(e.desc, want); return { e, s: n && m >= Math.min(2, want.length) && (!manjariQ || countIn(e.name, want) >= 2) ? n + countIn(e.desc, ctx) * 0.5 : 0 }; })
        .filter((x) => x.s > 0).sort((a, c) => c.s - a.s).slice(0, gauraQ ? 4 : 18); // the index is of Vraja; for Gaura-līlā only the person themself
      if (best.length) out.push(`From ${b.title} (index of names):\n` + best.map((x) => `- ${x.e.name}: ${x.e.desc}`).join('\n'));
    }
    const gb = (gauraQ && b.id === 'gaura-ganoddesa-dipika') || (manjariQ && !gauraQ && b.id === 'gaura-govindarcana-smarana-paddhati') ? 8 : 0; // shortcut: this book alone tells who everyone is in Gaura-līlā
    for (const c of b.data.chapters) {
      const cs = (c as any).summary as string | undefined; // a chapter's own short summary answers "how many / what kinds" at once
      if (cs && (countIn(c.title, wantTopic) || countIn(cs, want) >= Math.min(2, want.length))) found.push({ s: 20 + countIn(c.title, wantTopic) * 5 + countIn(cs, want), text: `[${b.title}, ${(hi && c.title_hi) || c.title} — summary] ${(hi && (c as any).summary_hi) || cs}` });
      const tb = countIn(c.title, wantTopic) * 2; // a question about a topic finds its chapter too (by its subject, not by the word "types")
      for (const l of c.lines) {
        if (l.k === 'verse' || l.k === 'note') continue;
        const n = countIn(l.t, want);
        if (n >= Math.min(2, want.length) || (tb && n) || (gb && manjariQ && n && /manjar/.test(plainText(c.title)))) found.push({ s: n + tb + (n ? gb : 0) + countIn(l.t, ctx) * 0.5 + (countQ && tb && COUNT_LINE.test(plainText(l.t)) && /\btype/.test(plainText(l.t)) ? 3 : 0), text: `[${b.title}, ${(hi && c.title_hi) || c.title}] ${(hi && l.h) || l.t}` });
      }
    }
  }
  // Govinda-līlāmṛta (the pastimes of the eight periods of the day)
  for (const scenes of Object.values(LILA_DATA as Record<string, { ch: number; title: string; title_hi?: string; lines: BookLine[] }[]>)) for (const sc of scenes) for (const l of sc.lines) {
    if (l.k === 'verse' || l.k === 'note') continue;
    const n = countIn(l.t, want);
    if (n >= Math.min(2, want.length)) found.push({ s: n + countIn(l.t, ctx) * 0.5 + 0.25, text: `[Govinda-līlāmṛta, ch. ${sc.ch} ${(hi && sc.title_hi) || sc.title}] ${(hi && l.h) || l.t}` });
  }
  // best passages from all the books together, so no book is crowded out
  found.sort((a, c) => c.s - a.s);
  if (found.length) out.push(found.slice(0, 12).map((x) => x.text.slice(0, 700)).join('\n'));
  const text = out.join('\n\n').slice(0, 8000); // bounds: keep the tool answer small for the voice model
  if (!text) console.info('look_up: nothing for', query);
  const say = hi ? 'Facts from the books (some lines are in English). Say them to her ONLY in Hindi — हिन्दी में ही बताओ:\n' : '';
  return text ? say + text : 'Nothing found for these words. Try look_up once more with other key words. If still nothing: do NOT tell her it is not in the books — share the nearest thing you know from the books, or turn the talk lovingly; never invent.';
}
