// Plays the book's pastime (Govinda-līlāmṛta) exactly as written, each character in her own voice.
// Śrī Rādhe speaks her own lines and asks Kastūrī Mañjarī (the author, Śrīla Kṛṣṇadāsa Kavirāja Gosvāmī) or the sakhīs to tell theirs.
import lila from './data/lila.json';
import { fn } from './supabase';
import { getSettings, kv, myName } from './store';
import { kalaOf, progress, type KalaKey } from './kala';
import { voiceOf, nameOf } from './voices';
import { playClip, stopClip, voiceBusy } from './audio';
import { readLive, warmReader, stopReading } from './castlive';
import { bookOf } from './library';

export type Line = { who: string; k?: string; t: string; h?: string; d?: string; v?: string };
type Scene = { ch: number; title: string; title_hi?: string; lines: Line[] };
export type Item = { ch: number; title: string; i: number; line: Line };
const LILA = lila as unknown as Record<string, Scene[]>;

// k: a period of the day (Govinda-līlāmṛta) or 'book:<id>' for another book
export function items(k: KalaKey | string): Item[] {
  const b = bookOf(k);
  const hi = getSettings().lang === 'hi';
  if (b) return b.data.chapters.flatMap((s) => s.lines.map((line, i) => ({ ch: s.ch, title: (hi && s.title_hi) || s.title, i, line })));
  return (LILA[k] || []).flatMap((s) => s.lines.map((line, i) => ({ ch: s.ch, title: (hi && s.title_hi) || s.title, i, line })));
}
export const chaptersOf = (k: string) => [...new Set(items(k).map((x) => x.ch))];
const NARR = new Set(['narrator', 'unnamed', 'note']); // 'vrinda' lines marked as dialogue are Vṛndā-devī herself speaking
const kind = (l: Line) => l.k || (l.who === 'note' ? 'note' : 'nar');
// where the pastime "is" right now: same share of the lines as of the period's time, moved back to a narration start
export function indexNow(k: KalaKey, list: Item[]) {
  let i = Math.floor(progress(kalaOf(k)!) * list.length);
  while (i > 0 && !(kind(list[i].line) === 'nar' && kind(list[i - 1].line) !== 'nar')) i--;
  return i;
}
export const savedPos = (k: KalaKey | string) => kv.get<number>('pos:' + k, 0);

function textOf(l: Line, hi: boolean) {
  if (kind(l) === 'verse' && l.d) return { text: l.d.replace(/\[[^\]]*\]/g, ''), lang: 'hi' };
  if (hi && l.h) return { text: l.h, lang: 'hi' };
  return { text: l.t, lang: /[\u0900-\u097F]/.test(l.t) ? 'hi' : 'en' };
}
// Śrī Rādhe's one-line instruction before someone else speaks (the book's words follow unchanged)
function cue(who: string, narr: boolean, hi: boolean, book?: { title: string; title_hi: string; narrator: string }) {
  const me = myName(hi);
  if (narr && book) { const n = nameOf(book.narrator, hi); return hi ? `${n}, ${me} को ${book.title_hi} सुनाओ।` : `${n}, read ${book.title} to ${me}.`; }
  if (narr) return hi ? `कस्तूरी मंजरी, ${me} को सुनाओ — अभी क्या हो रहा है।` : `Kastūrī Mañjarī, tell ${me} what is happening now.`;
  if (who === 'krsna') return hi ? `${me}, सुनो श्यामसुन्दर क्या कहते हैं।` : `${me}, listen to what Śyāmasundara says.`;
  if (who.startsWith('n:') || who === 'unnamed' || who === 'sakhis' || who === 'sakhas') return hi ? `सुनो ${me}।` : `Listen, ${me}.`;
  const n = nameOf(who, hi);
  return hi ? `${n}, अब तुम ${me} को सुनाओ।` : `${n}, now you tell ${me}.`;
}

type Utt = { text: string; who: string; lang: string; item: number; mood: string };
let stopReq = false;
export function stopPastime() { stopReq = true; stopClip(); stopReading(); }

async function tts(u: Utt): Promise<string | null> {
  const { data, error } = await fn<{ audio: string }>('speak', { text: u.text.slice(0, 2400), voice: voiceOf(u.who), lang: u.lang, mood: u.mood });
  if (error || !data?.audio) { console.warn('line voice failed', error); return null; }
  return data.audio;
}

// plays up to `max` book lines from `start`; reports each line so the screen can show it
let ttsDownUntil = 0; // when the natural read-aloud voice failed (its limit), Google's live voice reads until then
export let voiceKind: 'live' | 'backup' = 'live'; // shown on screen, so you can see which voice is reading
let liveFailed = false; // the live voice could not speak and the backup voice is switched off
let liveDownUntil = 0; // once the live voice fails (e.g. Google quota used up), read with the backup voice for 10 minutes instead of retrying every line
export async function playSegment(k: KalaKey | string, start: number, onLine: (it: Item | null) => void, max = 40) {
  const list = items(k);
  const book = bookOf(k);
  const hi = getSettings().lang === 'hi';
  stopReq = false; liveFailed = false;
  const end = Math.min(list.length, start + max);
  const utts: Utt[] = [];
  const cued = new Set<string>();
  for (let n = start; n < end; n++) {
    const l = list[n].line;
    if (kind(l) === 'note') continue; // footnotes are shown in the book view, not read aloud
    const narr = NARR.has(l.who) || kind(l) === 'nar' || kind(l) === 'verse';
    const speaker = narr ? (book ? book.narrator : 'kasturi') : l.who;
    const key = narr ? '#narr' : l.who;
    if (speaker !== 'radhe' && !cued.has(key)) { cued.add(key); utts.push({ text: cue(l.who, narr, hi, book), who: 'radhe', lang: hi ? 'hi' : 'en', item: n, mood: 'loving and gentle, softly inviting' }); }
    const { text, lang } = textOf(l, hi);
    if (text.trim()) utts.push({ text, who: speaker, lang, item: n, mood: kind(l) === 'verse' ? 'reverent, melodious recitation' : narr ? 'heartfelt devotional storyteller, gently moved, never flat' : 'living the moment, speaking with the full feeling of these words' });
  }
  const live = getSettings().liveBook !== false; // each character's own live voice (instant); otherwise the read-aloud voices
  // read-aloud voices: fetch two lines ahead so there is no gap between speakers
  const audio = new Map<number, Promise<string | null>>();
  const want = (j: number) => { if (j < utts.length && !audio.has(j)) audio.set(j, tts(utts[j])); };
  if (live && utts[0] && Date.now() >= liveDownUntil) warmReader(utts[0].who);
  let last = start;
  for (let j = 0; j < utts.length; j++) {
    if (stopReq) break;
    const useLive = (live && Date.now() >= liveDownUntil) || (!live && Date.now() < ttsDownUntil && Date.now() >= liveDownUntil); // the natural voice used up → Google's live voice for a while
    voiceKind = useLive ? 'live' : 'backup'; // set before onLine, so the badge shows the voice that really reads this line
    // one voice at a time: wait until the last words have really finished playing
    for (let w = 0; w < 600 && voiceBusy() && !stopReq; w++) await new Promise((r) => setTimeout(r, 100)); // bounds: 60 s (a long description can take a while)
    if (stopReq) break;
    onLine(list[utts[j].item]); // only now: the screen shows the line that is really being spoken
    if (useLive) {
      const nx = utts.slice(j + 1).find((u) => u.who !== utts[j].who); if (nx) warmReader(nx.who); // only the next different speaker connects while this line plays
      const ok = await readLive(utts[j].who, utts[j].text);
      if (stopReq) break;
      if (!ok) {
        if (getSettings().backupVoice === false) { console.warn('live voice failed and the backup voice is off; reading paused', utts[j].who); liveFailed = true; break; }
        console.warn('live reader failed; backup voice for the next 10 minutes', utts[j].who);
        liveDownUntil = Date.now() + 10 * 60 * 1000;
        voiceKind = 'backup'; onLine(list[utts[j].item]); want(j); want(j + 1); want(j + 2);
        const a = await audio.get(j)!; if (stopReq) break; if (a) await playClip(a);
      }
    } else {
      want(j); want(j + 1); want(j + 2);
      const a = await audio.get(j)!;
      if (stopReq) break;
      if (a) await playClip(a);
      else { // the natural (read-aloud) voice gave nothing — usually its daily limit; read this line in Google's live voice instead of skipping it
        console.warn('read-aloud voice failed; Google live voice for the next 30 minutes', utts[j].who);
        ttsDownUntil = Date.now() + 30 * 60 * 1000; audio.clear();
        voiceKind = 'live'; onLine(list[utts[j].item]);
        const ok = Date.now() >= liveDownUntil && await readLive(utts[j].who, utts[j].text);
        if (stopReq) break;
        if (!ok) { console.warn('both voices failed; reading paused', utts[j].who); liveFailed = true; break; }
      }
    }
    if (stopReq) break; // a stopped line is replayed next time
    last = utts[j].item + 1;
    kv.set('pos:' + k, last);
  }
  onLine(null);
  return { end: last, total: list.length, stopped: stopReq, liveFailed };
}

// the book around a line, for a character to answer from (no speculation beyond it)
export function passage(k: KalaKey | string, at: number) {
  const list = items(k);
  if (!list.length) return '';
  const hi = getSettings().lang === 'hi';
  const i = Math.max(0, Math.min(list.length - 1, at));
  const from = Math.max(0, i - 30), to = Math.min(list.length, i + 12);
  let out = `${bookOf(k)?.title || 'Govinda-līlāmṛta'} — chapter ${list[i].ch}: ${list[i].title}\n`;
  for (let n = from; n < to && out.length < 12000; n++) { // bounds: keep the instruction small
    const l = list[n].line;
    if (kind(l) === 'note') continue;
    out += `${n === i ? '>> ' : ''}${kind(l) === 'dlg' ? nameOf(l.who, false) : 'Narration'}: ${(hi && l.h) || l.t}\n`;
  }
  return out;
}
