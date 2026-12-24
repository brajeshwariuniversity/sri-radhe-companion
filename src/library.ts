// More books: every .json file in src/books becomes a book the app can show and read aloud.
// File format: see BOOKS.md. The file name (without .json) is the book's id.
import { CAST } from './voices';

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
  return BOOKS.find((b) => plain(b.id) === q) || BOOKS.find((b) => [b.title, b.title_hi, b.id].some((t) => { const p = plain(t); return p.includes(q) || q.includes(p); }));
}

// Looks up associates, family, servants, pets, places and belongings in the books (index first, then passages).
// For Śrī Rādhā-Kṛṣṇa-gaṇoddeśa-dīpikā and any book with an "index". Answers come only from what is found.
type IndexEntry = { name: string; ref: string; desc: string };
const CONTEXT = new Set(['shri', 'sri', 'krsna', 'krishna', 'kṛṣṇa', 'radha', 'radhe', 'radhika', 'rādhā']);
const SKIP = new Set(['the', 'and', 'who', 'what', 'whose', 'name', 'names', 'tell', 'about', 'are', 'her', 'his', 'their', 'with', 'from', 'does', 'did', 'have', 'has', 'any', 'all', 'some']);
const plainText = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stem = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w); // cows → cow
const wordsOf = (s: string) => plainText(s).split(/[^a-z0-9]+/).filter(Boolean).map(stem);
const countIn = (text: string, want: string[]) => {
  const t = wordsOf(text);
  return want.reduce((n, w) => n + (t.some((x) => x === w || (w.length > 3 && x.startsWith(w))) ? 1 : 0), 0);
};
export function lookUp(query: string, hi: boolean): string {
  const all = wordsOf(query || '').filter((w) => w.length > 2 && !SKIP.has(w));
  let want = all.filter((w) => !CONTEXT.has(w));
  let ctx = all.filter((w) => CONTEXT.has(w));
  if (!want.length) { want = ctx; ctx = []; } // "Rādhā" alone
  if (!want.length) return 'Ask with a name or a word in English letters (e.g. "Lalitā", "Kṛṣṇa cows", "Rādhā father").';
  const out: string[] = [];
  for (const b of BOOKS) {
    const idx = (b.data as any).index as IndexEntry[] | undefined;
    if (Array.isArray(idx)) {
      const best = idx
        .map((e) => { const n = countIn(e.name, want) * 3 + countIn(e.desc, want); return { e, s: n ? n + countIn(e.desc, ctx) * 0.5 : 0 }; })
        .filter((x) => x.s > 0).sort((a, c) => c.s - a.s).slice(0, 18);
      if (best.length) out.push(`From ${b.title} (index of names):\n` + best.map((x) => `- ${x.e.name}: ${x.e.desc}`).join('\n'));
    }
    const lines: { s: number; text: string }[] = [];
    for (const c of b.data.chapters) for (const l of c.lines) {
      if (l.k === 'verse' || l.k === 'note') continue;
      const n = countIn(l.t, want);
      if (n >= Math.min(2, want.length)) lines.push({ s: n + countIn(l.t, ctx) * 0.5, text: `[${b.title}, ${(hi && c.title_hi) || c.title}] ${(hi && l.h) || l.t}` });
    }
    lines.sort((a, c) => c.s - a.s);
    if (lines.length) out.push(lines.slice(0, 6).map((x) => x.text.slice(0, 900)).join('\n'));
  }
  const text = out.join('\n\n').slice(0, 8000); // bounds: keep the tool answer small for the voice model
  if (!text) console.info('look_up: nothing for', query);
  const say = hi ? 'Facts from the books (some lines are in English). Say them to her ONLY in Hindi — हिन्दी में ही बताओ:\n' : '';
  return text ? say + text : hi ? 'किताबों में यह नहीं मिला। (Not found — tell her so in Hindi.)' : 'Not found in the books.';
}
