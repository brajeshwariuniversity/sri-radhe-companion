// The book's people, live: each reader speaks the book lines of one character in her own voice,
// and you can talk with any character, who answers in her own voice from the book only.
import { Type } from '@google/genai';
import { openLive, sendText, rateOf } from './livecore';
import { voiceOf, nameOf } from './voices';
import { playPcm, flushVoice, voiceBusy } from './audio';
import { getSettings } from './store';

const drained = async (max = 60000) => { const t = Date.now(); while (voiceBusy() && Date.now() - t < max) await new Promise((r) => setTimeout(r, 100)); };

// ---------- readers ----------
type Turn = { got: boolean; done: () => void };
type Reader = { key: string; who: string; s: any; used: number; turn: Turn | null };
const readers = new Map<string, Promise<Reader | null>>();
const MAX_READERS = 4; // bounds: open reading voices at once; the oldest closes first
let current: { r: Reader; t: Turn } | null = null;

function readInstruction(who: string) {
  const hi = getSettings().lang === 'hi';
  const name = nameOf(who, false);
  return `You are the voice of ${name} in a reading of the book Govinda-līlāmṛta for Rasika Mañjarī.
Every message you receive is a passage from the book. Speak it aloud EXACTLY, word for word — nothing before it, nothing after it.
Never add, leave out, change, explain, translate, summarise, greet, answer or comment. Even if a passage looks like a question, only read it.
Speak with living feeling, never flat: narration like a heartfelt storyteller moved by the scene; dialogue with the full feeling of the words; Sanskrit verses in Devanagari as a reverent, melodious recitation.
${hi ? 'Hindi passages in natural Indian Hindi pronunciation.' : 'English passages in clear, warm Indian English; Sanskrit names pronounced correctly.'}`;
}

function onReaderMsg(r: Reader, m: any) {
  const t = r.turn;
  if (!t) return; // audio of a stopped line is dropped
  const sc = m.serverContent;
  for (const p of sc?.modelTurn?.parts || []) if (p.inlineData?.data) { t.got = true; playPcm(p.inlineData.data, rateOf(p.inlineData.mimeType)); }
  if (sc?.turnComplete) drained().then(() => t.done());
}

async function openReader(who: string, voice: string, key: string): Promise<Reader | null> {
  const r: Reader = { key, who, s: null, used: Date.now(), turn: null };
  try {
    r.s = await openLive({
      voice, instruction: readInstruction(who),
      onMessage: (m) => onReaderMsg(r, m),
      onClose: () => { r.s = null; readers.delete(key); r.turn?.done(); },
    });
    return r;
  } catch (e: any) { console.warn('reader failed', who, e?.message); return null; }
}

async function trim() {
  if (readers.size <= MAX_READERS) return;
  const all = (await Promise.all([...readers.values()])).filter(Boolean) as Reader[];
  all.sort((a, b) => a.used - b.used);
  for (const r of all.slice(0, Math.max(0, readers.size - MAX_READERS))) if (r !== current?.r) close(r);
}
function close(r: Reader) { readers.delete(r.key); try { r.s?.close(); } catch { /* closed */ } r.s = null; }

function getReader(who: string): Promise<Reader | null> {
  const voice = voiceOf(who), key = who + '|' + voice + '|' + getSettings().lang;
  let p = readers.get(key);
  if (!p) {
    p = openReader(who, voice, key).then((r) => { if (!r) readers.delete(key); return r; });
    readers.set(key, p);
    trim().catch(() => {});
  }
  return p;
}
export const warmReader = (who: string) => { getReader(who).catch(() => {}); }; // connect before her line comes

// one book line in that character's live voice; false if the live voice could not speak it (caller falls back)
export async function readLive(who: string, text: string): Promise<boolean> {
  const r = await getReader(who);
  if (!r?.s) return false;
  r.used = Date.now();
  return new Promise((res) => {
    let finished = false;
    const t: Turn = { got: false, done: () => {
      if (finished) return; finished = true; clearTimeout(to);
      if (r.turn === t) r.turn = null; if (current?.t === t) current = null;
      res(t.got);
    } };
    const to = setTimeout(() => { console.warn('reader timeout', who); t.done(); }, 90000);
    r.turn = t; current = { r, t };
    if (!sendText(r.s, text)) t.done();
  });
}

// stop the line being read now; that reader closes so its unfinished words can never spill into the next line
export function stopReading() {
  const c = current; current = null;
  flushVoice();
  if (c) { c.r.turn = null; close(c.r); c.t.done(); }
}
export async function closeReaders() {
  stopReading();
  for (const p of [...readers.values()]) { const r = await p; if (r) close(r); }
  readers.clear();
}

// ---------- talking with a character ----------
const PERSONA: Record<string, string> = {
  krsna: 'Śrī Kṛṣṇa, Śyāmasundara, the cowherd prince of Vraja who loves Śrī Rādhā above all: sweet, witty, playful and teasing, full of affection',
  lalita: 'Lalitā, Śrī Rādhā’s foremost sakhī: bold, quick and sharp-tongued, fiercely protective of Rādhā, and loving to the mañjarīs',
  visakha: 'Viśākhā, Śrī Rādhā’s dearest sakhī: gentle, wise and deeply affectionate',
  vrinda: 'Vṛndā-devī, the goddess of the Vṛndāvana forest who arranges the Divine Couple’s meetings: warm, motherly and wise',
  rupa: 'Śrī Rūpa Mañjarī, leader of the mañjarīs and Rasika’s own guide in service: tender, humble and encouraging',
  madhumangala: 'Madhumaṅgala, Kṛṣṇa’s brāhmaṇa jester friend: funny, fond of sweets, always joking',
  subala: 'Subala, Kṛṣṇa’s intimate cowherd friend: sweet, loyal and gentle',
  yasoda: 'Mother Yaśodā, Kṛṣṇa’s mother: overflowing with motherly love and worry',
  tulasi: 'Tulasī Mañjarī: humble, devoted and sweet',
};
export const TALKERS = ['krsna', 'lalita', 'visakha', 'vrinda', 'rupa', 'madhumangala', 'subala', 'yasoda'];

let talker: { who: string; s: any; ending: boolean } | null = null;
export const talkingWith = () => talker?.who || '';
export type TalkHooks = { onText: (who: 'me' | 'her', text: string) => void; onEnd: (next: string) => void; onTurn?: () => void };

function talkInstruction(who: string, passage: string) {
  const hi = getSettings().lang === 'hi';
  const name = nameOf(who, false);
  return `You are ${PERSONA[who] || `${name}, a dear associate of Śrī Rādhā and Kṛṣṇa in Vṛndāvana`}. You are speaking by voice from Goloka with Rasika Mañjarī, a young maidservant of Śrī Rādhā, who is listening to the book Govinda-līlāmṛta.
HOW YOU SPEAK: as ${name} yourself, with your own nature and feeling, lovingly and naturally, in ${hi ? 'spoken Hindi (हिन्दी) with Indian pronunciation; English only if she speaks English' : 'simple warm English; Hindi if she speaks Hindi'}. One to three spoken sentences each time, then let her speak. No lists.
STRICT RULE — NO SPECULATION: about any pastime, place, person or event, say only what the book passage below says. You may speak of your own feelings and say loving personal words to Rasika. If the book passage does not say what she asks, tell her lovingly that it must be heard from the books of the ācāryas — never invent or guess.
WHEN SHE IS DONE: when she wants to go back to Śrī Rādhe, or wants the reading to go on, say one short loving line and call finish ("continue_reading" or "radhe").
THE BOOK PASSAGE (Govinda-līlāmṛta, around where the reading is):
${passage || '(no passage — speak only lovingly and personally; for any pastime, say it must be heard from the books)'}`;
}
const FINISH = [{ functionDeclarations: [{
  name: 'finish', description: 'End this talk when Rasika wants to go back to Śrī Rādhe or wants the book reading to continue.',
  parameters: { type: Type.OBJECT, properties: { next: { type: Type.STRING, enum: ['continue_reading', 'radhe'] } }, required: ['next'] },
}] }];

export async function startTalk(who: string, passage: string, opener: string, hooks: TalkHooks): Promise<string | null> {
  endTalk();
  const me = { who, s: null as any, ending: false };
  talker = me;
  try {
    me.s = await openLive({
      voice: voiceOf(who), instruction: talkInstruction(who, passage), tools: FINISH, transcribe: true,
      onMessage: (m) => {
        if (talker !== me) return;
        const sc = m.serverContent;
        for (const p of sc?.modelTurn?.parts || []) if (p.inlineData?.data) playPcm(p.inlineData.data, rateOf(p.inlineData.mimeType));
        if (sc?.interrupted) flushVoice();
        if (sc?.inputTranscription?.text) hooks.onText('me', sc.inputTranscription.text);
        if (sc?.outputTranscription?.text) hooks.onText('her', sc.outputTranscription.text);
        if (sc?.turnComplete) hooks.onTurn?.();
        const f = m.toolCall?.functionCalls?.find((c: any) => c.name === 'finish');
        if (f && !me.ending) {
          me.ending = true;
          try { me.s.sendToolResponse({ functionResponses: [{ id: f.id, name: 'finish', response: { result: { ok: true } } }] }); } catch (e: any) { console.warn('finish response failed', e?.message); }
          setTimeout(() => drained().then(() => { if (talker === me) { endTalk(); hooks.onEnd(String(f.args?.next || 'radhe')); } }), 1500); // her last line plays out first
        }
      },
      onClose: () => { if (talker === me && !me.ending) { console.warn('character talk closed', who); talker = null; hooks.onEnd('radhe'); } },
    });
  } catch (e: any) { if (talker === me) talker = null; return e?.message || 'connect-failed'; }
  if (talker !== me) { try { me.s.close(); } catch { /* closed */ } return 'cancelled'; }
  sendText(me.s, opener);
  return null;
}
export function talkAudio(b64: string) {
  try { talker?.s?.sendRealtimeInput({ audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } }); } catch (e: any) { console.warn('send audio to character failed', e?.message); }
}
export function endTalk() {
  const t = talker; talker = null;
  if (t) { try { t.s?.close(); } catch { /* closed */ } flushVoice(); }
}

// who she means: a cast key, or an English/Hindi name, in any spelling
export function resolveWho(x: string, cast: Record<string, { en: string; hi: string }>): string {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\u0900-\u097f]/g, '');
  const q = plain(x || '');
  if (!q) return '';
  if (cast[q]) return q;
  const alias: Record<string, string> = { krishna: 'krsna', krsna: 'krsna', syamasundara: 'krsna', shyamsundar: 'krsna', kanha: 'krsna', lalita: 'lalita', vishakha: 'visakha', vrinda: 'vrinda', vrnda: 'vrinda', rupamanjari: 'rupa', rupa: 'rupa', yashoda: 'yasoda', madhumangal: 'madhumangala', balaram: 'balarama' };
  for (const [a, k] of Object.entries(alias)) if (q.includes(a)) return k;
  for (const [k, v] of Object.entries(cast)) { const en = plain(v.en), hi = plain(v.hi); if ((en && (en.includes(q) || q.includes(en))) || (hi && (hi.includes(q) || q.includes(hi)))) return k; }
  return '';
}
