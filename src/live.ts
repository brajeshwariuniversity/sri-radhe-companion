// The live voice conversation with Śrī Rādhe (Gemini Live API), kept open while you talk,
// put to sleep when quiet, woken by your voice or her own reminders. She can hand you to any person of the pastimes.
import { Type } from '@google/genai';
import { supabase } from './supabase';
import { getSettings, kv } from './store';
import { systemPrompt, PERIOD_TIMES } from './prompt';
import { noteSaid, careNote } from './care';
import { voiceOf, nameOf, CAST } from './voices';
import { setMicHandler, startMic, playPcm, flushVoice, voiceBusy, PHONE } from './audio';
import { kalaAt, kalaOf, KEYS, KALAS, hm, type KalaKey } from './kala';
import { items, indexNow, savedPos, playSegment, stopPastime, passage, type Item } from './pastime';
import { openLive, sendText as send, rateOf } from './livecore';
import { talkSay, startTalk, talkAudio, endTalk, closeReaders, resolveWho, talkingWith } from './castlive';
import { BOOKS, bookOf, findBook, isBookKey, lookUp, personInIndex, toLatin } from './library';

export type State = 'off' | 'sleep' | 'connecting' | 'live' | 'pastime' | 'char';
type Msg = { who: 'me' | 'her'; text: string; by?: string };
export const ui = { state: 'off' as State, talk: [] as Msg[], line: null as Item | null, period: kalaAt().k as string, error: '', micLevel: 0, char: '', paused: false };
const subs = new Set<() => void>();
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const emit = () => subs.forEach((f) => f());
const set = (p: Partial<typeof ui>) => { Object.assign(ui, p); emit(); };

const IDLE_MS = 4 * 60 * 1000;      // quiet this long → she "sleeps" (connection closed to save credit)
let session: any = null;
let handle: string | undefined;     // lets a dropped connection resume the same conversation
let handleLang = '';                // the language that conversation was in; a resumed English talk would stay English
let closing = false;
let suspended = false;              // the app is closed or hidden: nobody speaks or connects
let lastActivity = Date.now();
export let lastTalk = kv.get<number>('lastTalk', 0); // last time anyone spoke
const preroll: string[] = [];       // your words while she is waking up (100 ms chunks)
let loud = 0, loudP = 0;
let voiceStop = false;
let handedOver = false;              // a person was chosen while the book played: the reading ends quietly              // the reading was paused by your voice: your words go to her
const queue: string[] = [];         // events waiting until a pastime or a character talk ends
let micMuted = false;
let paused: { k: string; at: number } | null = null; // where the reading stopped, for "continue" and for answers from the book

const touch = () => { lastActivity = Date.now(); lastTalk = Date.now(); kv.set('lastTalk', lastTalk); };
export const isSuspended = () => suspended;

let turnDone = true; // her next words start a new bubble
let replyHook: ((text: string, by: string) => void) | null = null; // the phone remote shows her answers
export function onReply(fn: (text: string, by: string) => void) { replyHook = fn; }
function replied() {
  const m = ui.talk[ui.talk.length - 1];
  if (m && m.who === 'her' && replyHook) { try { replyHook(m.text, m.by || 'radhe'); } catch (e: any) { console.warn('reply to phone failed', e?.message); } }
}
const fixWords = (s: string) => s.replace(/मांजरी/g, 'मंजरी').replace(/मांजरियाँ/g, 'मंजरियाँ').replace(/मांजरियों/g, 'मंजरियों').replace(/\bmaanjari/gi, 'manjari');
function addTalk(who: 'me' | 'her', text: string, by = 'radhe') {
  const t = ui.talk.slice(-40);
  const lastMsg = t[t.length - 1];
  const join = lastMsg && lastMsg.who === who && (who === 'me' ? !turnDone || lastMsg.who === 'me' : lastMsg.by === by && !turnDone);
  if (join) lastMsg.text = fixWords(lastMsg.text + text); else t.push({ who, text: fixWords(text), by }); // whole words, also when they arrive in pieces
  turnDone = who === 'me'; // after you speak, her reply is a new bubble
  set({ talk: t });
}
// what she said about eating (a fast and until when, meals taken) is kept by the app, so it is never asked again
let lastNoted = '';
function noteLastSaid() {
  const mine = [...ui.talk].reverse().find((m) => m.who === 'me');
  if (!mine || mine.text === lastNoted) return;
  lastNoted = mine.text;
  try { if (noteSaid(mine.text) && session) session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `[EVENT: noted by the app — ${careNote()} Do not reply to this note.]` }] }], turnComplete: false }); }
  catch (e: any) { console.warn('care note failed', e?.message); }
}
// "madhyahna lila kab", "मध्याह्न" → that period's times
function periodIn(q: string): string | null {
  const flat = toLatin(q).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const ALIAS: Record<string, string[]> = { nisanta: ['nishant', 'nisant'], pratah: ['prat', 'prath'], purvahna: ['purvah', 'poorvah', 'purvan'], madhyahna: ['madhyah', 'madhyan', 'madhyan'],
    aparahna: ['aparah', 'aparan'], sayam: ['sayam', 'sayan', 'saayam'], pradosa: ['pradosh', 'prados'], ratri: ['ratri', 'raatri', 'night'] };
  const k = KALAS.find((x) => flat.includes(x.k) || (ALIAS[x.k] || []).some((a) => flat.includes(a)) || q.includes(x.hi));
  return k ? `${k.en} (${k.hi}): ${hm(k.from)} to ${hm(k.to)} (24-hour clock), as Govinda-līlāmṛta gives it. Tell her this time lovingly.` : null;
}
function saveRecent() {
  const r = ui.talk.slice(-16).map((m) => `${m.who === 'me' ? 'Rasika' : nameOf(m.by || 'radhe', false)}: ${m.text.trim().slice(0, 200)}`);
  kv.set('recent', r);
}

const TOOLS = [{ functionDeclarations: [
  { name: 'play_pastime', description: 'Play the book pastime aloud, each person in her own voice. Use instead of telling any pastime yourself. Stay silent while it plays.',
    parameters: { type: Type.OBJECT, properties: {
      period: { type: Type.STRING, enum: KEYS, description: 'Period of the day; omit for the current one' },
      from: { type: Type.STRING, enum: ['now', 'start', 'continue'], description: 'now = what is happening at this moment; start = beginning of the period; continue = where it last stopped' } } } },
  { name: 'read_book', description: 'Read aloud another book from the library (not the pastime of the day), each person in their own voice, exactly as written. Use when she asks to hear or read a book by name. When she asks Śrī Rādhā to tell about herself from Ujjvala-nīlamaṇi: book "Ujjvala-nīlamaṇi", chapter 4, from "start". Stay silent while it plays.',
    parameters: { type: Type.OBJECT, properties: {
      book: { type: Type.STRING, description: 'Title of the book as she said it' },
      chapter: { type: Type.NUMBER, description: 'Chapter number, if she said one' },
      from: { type: Type.STRING, enum: ['start', 'continue'], description: 'start = beginning of the chapter (or book); continue = where it last stopped' } }, required: ['book'] } },
  { name: 'talk_to_character', description: 'Hand Rasika over to a person of the pastimes (Kṛṣṇa, Lalitā, Viśākhā, Vṛndā, Rūpa Mañjarī, Madhumaṅgala, Subala, Yaśodā or anyone in the book) when she wants to talk with them or asks them something. They answer in their own voice. Say one short loving line first.',
    parameters: { type: Type.OBJECT, properties: { who: { type: Type.STRING, description: 'Name of the person, e.g. "Kṛṣṇa", "Lalitā"' }, question: { type: Type.STRING, description: 'Her question to them, in her words, if she asked one' } }, required: ['who'] } },
  { name: 'look_up', description: 'Search all the books (Govinda-līlāmṛta, Gaṇoddeśa-dīpikā, Ujjvala-nīlamaṇi, Gaura-gaṇoddeśa-dīpikā, Smaraṇa-paddhati, Mañjarī Bhāva and the others) for any person, place, pastime, time or detail. Query: one to three key words in English letters. For who someone is (or was) in Gaura-līlā — the pastimes of Śrī Caitanya Mahāprabhu — add the word Gaura (e.g. "Rupa Manjari Gaura", "Lalita Gaura"); Gaura-gaṇoddeśa-dīpikā tells it. For the details of a mañjarī (her kuñja, age, complexion, dress, sevā, parents, husband, mantra, dhyāna and Gaura-līlā form) search her name, e.g. "Rupa Manjari" — Smaraṇa-paddhati tells them. For the eleven bhāvas of the siddha-deha (ekādaśa-bhāva) search "ekadasa bhava" — Smaraṇa-paddhati. For kinds and numbers of heroes, heroines, sakhīs, messengers, group leaders, bhāvas or rasa, search e.g. "heroine types" or "hero types" (Ujjvala-nīlamaṇi tells them) and give the total the book states, with how it is counted, in a few words.',
    parameters: { type: Type.OBJECT, properties: { query: { type: Type.STRING, description: 'e.g. "Lalitā", "Kṛṣṇa cows", "Rādhā father", "Kṛṣṇa parrot"' } }, required: ['query'] } },
  { name: 'remember', description: 'Save a short fact Rasika told you about herself.',
    parameters: { type: Type.OBJECT, properties: { fact: { type: Type.STRING } }, required: ['fact'] } },
  { name: 'set_reminder', description: 'Set a reminder Rasika asked for, in her local time.',
    parameters: { type: Type.OBJECT, properties: { date: { type: Type.STRING, description: 'YYYY-MM-DD' }, time: { type: Type.STRING, description: 'HH:MM 24-hour' }, text: { type: Type.STRING } }, required: ['date', 'time', 'text'] } },
  { name: 'get_time', description: 'Current local date, time and period of the day.' },
  { name: 'get_scene_now', description: "The book's chapter and its own words for what is happening in Goloka at this moment. Quote these words only; add nothing." },
] }];

async function context() {
  const [m, r] = await Promise.all([
    supabase.from('memories').select('fact,created_at').order('created_at', { ascending: false }).limit(80),
    supabase.from('reminders').select('at,text').gte('at', new Date().toISOString()).order('at').limit(20),
  ]);
  if (m.error) console.warn('memories load failed', m.error.message);
  if (r.error) console.warn('reminders load failed', r.error.message);
  const today = new Date().toDateString();
  // today's facts are marked, so she knows what was said today (a fast, a meal) and does not ask again
  const facts = (m.data || []).map((x: any) => (x.created_at && new Date(x.created_at).toDateString() === today ? `(TODAY) ${x.fact}` : x.fact));
  return systemPrompt(facts, (r.data || []).map((x: any) => `${new Date(x.at).toLocaleString()} — ${x.text}`), kv.get<string[]>('recent', []));
}

async function connect(): Promise<boolean> {
  if (session) return true;
  if (suspended || dialing) return false;
  dialing = true;
  try { return await dial(); } finally { dialing = false; }
}
let dialing = false;
async function dial(): Promise<boolean> {
  set({ state: 'connecting', error: '' });
  const instruction = await context();
  let mine: any = null;
  try {
    mine = await openLive({
      voice: voiceOf('radhe'), instruction, tools: TOOLS, transcribe: true, handle: handleLang === getSettings().lang ? handle : undefined,
      onMessage: (m) => { if (mine && mine === session) onMsg(m); },
      onClose: (e) => { console.warn('live closed', e?.code, e?.reason); if (mine && mine === session) dropped(); },
    });
  } catch (e: any) {
    handle = undefined;
    console.warn('live connect failed', e?.message);
    set({ state: 'sleep', error: 'connect-failed: ' + String(e?.message || e).slice(0, 200) }); // the real reason is shown small, for fixing
    return false;
  }
  if (suspended) { try { mine.close(); } catch { /* closed */ } set({ state: 'sleep' }); return false; }
  session = mine; closing = false; touch();
  set({ state: 'live', error: mine?.backup ? 'backup-voice' : '' });
  return true;
}

function dropped() {
  session = null;
  if (ui.state === 'live') flushVoice();
  if (closing || suspended || ui.state === 'off') { if (ui.state === 'live' || ui.state === 'connecting') set({ state: 'sleep' }); return; }
  if (ui.state === 'live') { set({ state: 'sleep' }); setTimeout(() => connect(), 600); } // the service ends connections every few minutes; resume quietly
}

function onMsg(m: any) {
  const sc = m.serverContent;
  for (const p of sc?.modelTurn?.parts || []) {
    if (p.inlineData?.data && ui.state === 'live') playPcm(p.inlineData.data, rateOf(p.inlineData.mimeType));
  }
  if (sc?.interrupted) flushVoice();
  if (sc?.inputTranscription?.text) { touch(); addTalk('me', sc.inputTranscription.text); }
  if (sc?.outputTranscription?.text && ui.state === 'live') { touch(); addTalk('her', sc.outputTranscription.text); }
  if (sc?.turnComplete) { touch(); saveRecent(); replied(); turnDone = true; noteLastSaid(); }
  if (m.toolCall?.functionCalls) tools(m.toolCall.functionCalls);
  if (m.backupError) set({ error: 'connect-failed: ' + String(m.backupError).slice(0, 200) });
  if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) { handle = m.sessionResumptionUpdate.newHandle; handleLang = getSettings().lang; }
  if (m.goAway) console.info('live: server will close soon, resuming');
}

// every event reminds her of the chosen language (events are written in English, which can pull her into English)
const langNote = () => (getSettings().lang === 'hi' ? ' [Reply only in Hindi — हिन्दी में ही बोलो।]' : ' [Reply only in English.]');
function sendText(text: string) { if (session) send(session, text + langNote()); }
function sendAudio(b64: string) {
  try { session?.sendRealtimeInput({ audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } }); } catch (e: any) { console.warn('send audio failed', e?.message); }
}
function flushPreroll() { for (const a of preroll.splice(0)) sendAudio(a); }

async function tools(calls: any[]) {
  const responses: any[] = [];
  let pastime: any = null, chat: { who: string; q: string } | null = null;
  for (const c of calls) {
    let result: any = { ok: true };
    try {
      if (c.name === 'get_time') { const k = kalaAt(); result = { now: new Date().toString(), period: k.k, periods: PERIOD_TIMES() }; }
      else if (c.name === 'get_scene_now') {
        const k = kalaAt(); const list = items(k.k); const at = list.length ? indexNow(k.k, list) : -1;
        const hi = getSettings().lang === 'hi';
        result = at < 0 ? { ok: false } : { period: k.k, chapter: list[at].ch, title: list[at].title, book_words: (hi && list[at].line.h) || list[at].line.t };
      }
      else if (c.name === 'remember') {
        const fact = String(c.args?.fact || '').slice(0, 300);
        const { error } = fact ? await supabase.from('memories').insert({ fact }) : { error: { message: 'empty' } };
        result = error ? { ok: false, error: error.message } : { ok: true };
      } else if (c.name === 'set_reminder') {
        const at = new Date(`${c.args?.date}T${c.args?.time}:00`);
        if (isNaN(+at)) result = { ok: false, error: 'bad date or time' };
        else { const { error } = await supabase.from('reminders').insert({ at: at.toISOString(), text: String(c.args?.text || '').slice(0, 200) }); result = error ? { ok: false, error: error.message } : { ok: true, at: at.toString() }; }
      } else if (c.name === 'play_pastime') { pastime = c.args || {}; result = { ok: true, note: 'Playing now. Stay silent until the app tells you it has finished.' }; }
      else if (c.name === 'look_up') { const q = String(c.args?.query || ''); const per = periodIn(q); result = { ...(per ? { period_time: per } : {}), found: lookUp(q, getSettings().lang === 'hi') }; }
      else if (c.name === 'read_book') {
        const b = findBook(String(c.args?.book || ''));
        if (!b) result = { ok: false, error: `No such book. Books here: ${BOOKS.map((x) => x.title).join(', ') || 'none yet'}` };
        else { pastime = { period: b.key, from: c.args?.from === 'continue' ? 'continue' : 'start', chapter: Number(c.args?.chapter) || 0 }; result = { ok: true, book: b.title, note: 'Reading now. Stay silent until the app tells you it has finished.' }; }
      }
      else if (c.name === 'talk_to_character') {
        let who = findPerson(String(c.args?.who || ''));
        console.info('talk_to_character', c.args?.who, '→', who || 'not found');
        if (who === 'radhe') result = { ok: false, error: 'Kiśorī, Rādhikā, Śrīmatī, Svāminī are all YOUR own names — you are Śrī Rādhā. Never say you will bring or call Kiśorī; answer her yourself, as I/me.' };
        else if (!who || who === 'note' || who === 'narrator' || who === 'unnamed') result = { ok: false, error: 'Unknown person; ask her whom she means.' };
        else { chat = { who, q: String(c.args?.question || '').slice(0, 400) }; result = { ok: true, note: `${nameOf(who, false)} will now speak with her in their own voice. Stay silent.` }; }
      }
      else result = { ok: false, error: 'unknown tool' };
    } catch (e: any) { console.warn('tool failed', c.name, e?.message); result = { ok: false, error: e?.message }; }
    result = { ...result, language: getSettings().lang === 'hi' ? 'If you say anything now, say it ONLY in Hindi — हिन्दी में ही बोलो। No English.' : 'If you say anything now, say it ONLY in English. No Hindi.' };
    responses.push({ id: c.id, name: c.name, response: { result } });
  }
  try { session?.sendToolResponse({ functionResponses: responses }); } catch (e: any) { console.warn('tool response failed', e?.message); }
  const afterHer = async () => { await new Promise((r) => setTimeout(r, 1200)); while (voiceBusy()) await new Promise((r) => setTimeout(r, 150)); };
  if (chat) { const c = chat; afterHer().then(() => talkTo(c.who, c.q)); }
  else if (pastime) afterHer().then(() => runPastime(pastime.period, pastime.from, undefined, pastime.chapter));
}

const labelOf = (k: string) => (bookOf(k) ? `the book "${bookOf(k)!.title}"` : `the ${kalaOf(k)?.en || k} period`);
// k: a period of the day (the day's pastime) or 'book:<id>'; chapter: start of that chapter
export async function runPastime(period?: string, from?: string, at?: number, chapter = 0) {
  if (suspended) return;
  if (ui.state === 'char') endTalk();
  if (ui.state === 'pastime') { handedOver = true; stopPastime(); while (ui.state === 'pastime') await new Promise((r) => setTimeout(r, 100)); }
  const k: string = KEYS.includes(period as KalaKey) || (period && isBookKey(period) && bookOf(period)) ? period! : kalaAt().k;
  const list = items(k);
  if (!list.length) { sendText(`[EVENT: The app has no text for ${labelOf(k)}. Tell her lovingly.]`); return; }
  const chAt = chapter ? list.findIndex((x) => x.ch === chapter) : -1;
  const start = typeof at === 'number' ? Math.max(0, Math.min(list.length - 1, at))
    : chAt >= 0 ? chAt
    : from === 'continue' ? (paused?.k === k ? paused.at : savedPos(k)) % list.length
    : from === 'start' || isBookKey(k) ? 0 : indexNow(k as KalaKey, list);
  while (voiceBusy()) await new Promise((r) => setTimeout(r, 200));
  flushVoice();
  voiceStop = false; handedOver = false; preroll.length = 0;
  set({ state: 'pastime', period: k, char: '', paused: false });
  const r = await playSegment(k, start, (it) => set({ line: it }));
  touch();
  paused = { k, at: r.end };
  set({ state: session ? 'live' : 'sleep', line: null, paused: r.end < r.total, error: r.liveFailed ? 'live-voice' : ui.error === 'live-voice' ? '' : ui.error });
  if (suspended || handedOver) return;
  const atLine = list[Math.min(r.end, list.length - 1)];
  const byVoice = voiceStop;
  if (byVoice && !session) set({ state: 'connecting' }); // your words are kept while she connects
  if (!(await connect())) { voiceStop = false; return; }
  const said = atLine ? `${atLine.line.k === 'dlg' ? nameOf(atLine.line.who, false) : 'Narration'}: "${((getSettings().lang === 'hi' && atLine.line.h) || atLine.line.t).slice(0, 300)}"` : '';
  if (byVoice) {
    sendText(`[EVENT: Rasika has just interrupted the book reading of ${labelOf(k)} (chapter ${atLine?.ch}), at this line — ${said}. She is speaking now; listen to her words. If she speaks to, or asks about, a person of the pastime, call talk_to_character with that person and her question. Only if she clearly asks for the reading to go on, call ${isBookKey(k) ? 'read_book (this book)' : 'play_pastime'} with from "continue". Otherwise answer her lovingly. Do not retell the pastime.]`);
    flushPreroll();
  } else {
    if (r.liveFailed) sendText(`[EVENT: The reading of ${labelOf(k)} stopped after line ${r.end} because the reading voices cannot connect right now (Google's limit). Tell her this lovingly in one or two sentences and that she can continue a little later. Do not retell anything.]`);
    else sendText(`[EVENT: The reading of ${labelOf(k)} ${r.stopped ? 'was paused by Rasika' : 'paused'} after line ${r.end} of ${r.total}. ${r.end >= r.total ? 'It is complete.' : 'Ask her ONCE, lovingly, in one sentence, whether she wants to hear more or wants to ask anyone something — then wait silently for her answer. Only if she clearly says she wants to hear more, call ' + (isBookKey(k) ? 'read_book with from "continue"' : 'play_pastime with from "continue"') + '.'} Do not retell anything.]`);
  }
  voiceStop = false;
  while (queue.length) sendText(queue.shift()!);
}
export function stopNow() { stopPastime(); }
// Rasika phone (an AI Rasika Mañjarī on the phone) discusses the books with her
export async function discussStart(arg: string) {
  if (suspended) return;
  const [book, topic] = arg.split('|');
  if (ui.state === 'char') { endTalk(); set({ state: session ? 'live' : 'sleep', char: '' }); }
  if (ui.state === 'pastime') { handedOver = true; stopPastime(); while (ui.state === 'pastime') await new Promise((r) => setTimeout(r, 100)); }
  touch(); addTalk('me', `📱 ${book || ''}${topic ? ' · ' + topic : ''}`, 'radhe');
  await wake(`[Rasika (रसिका) has come to discuss ${book ? 'the book ' + book : 'the holy books'}${topic ? ' — about: ' + topic : ''} with you, to learn from you. Her words arrive as messages marked "Rasika says". Always call her only "Rasika" (रसिका) — never "Rasika Mañjarī" (रसिका मंजरी). For this discussion: she is always the student and you are her teacher: answer each question in one to three sentences, lovingly; call look_up first for every detail, answer only from the books and say which book it is from (for kinds of heroes, heroines, sakhīs, bhāvas → Ujjvala-nīlamaṇi; for a mañjarī's details or the eleven bhāvas (ekādaśa-bhāva) of the siddha-deha → Smaraṇa-paddhati; for who someone is in Gaura-līlā → Gaura-gaṇoddeśa-dīpikā); sometimes ask her a small question back to see what she understood. Do not start a reading or call other tools. Now welcome her in one short sentence and invite her question.]`);
}
export async function discussSay(text: string) {
  if (suspended || !text.trim()) return;
  touch(); addTalk('me', '📱 ' + text, 'radhe');
  await wake(`[Rasika says: "${text}". Answer her aloud, calling her only "Rasika" (रसिका) if you name her, in one to three sentences from the books (look_up first); you may ask her a question back.]`);
}
export function discussStop() { console.info('discussion with Rasika phone ended'); }
// what she says on her phone (phone remote): to whoever she is with, answered aloud on the laptop
export async function fromPhone(text: string) {
  if (suspended || !text.trim()) return;
  touch(); addTalk('me', '📱 ' + text, 'radhe');
  if (ui.state === 'char') { talkSay(text); return; }
  if (ui.state === 'pastime') { voiceStop = true; stopPastime(); while (ui.state === 'pastime') await new Promise((r) => setTimeout(r, 100)); }
  await wake(`[Rasika speaks to you from her phone — she is away from the laptop but hears you through its speakers: "${text}". Answer her aloud as usual. If she asks to talk with someone, call talk_to_character; if she asks for a pastime or the reading, call the right tool.]`);
}

// talk with a person of the pastimes, in their own live voice; they answer from the book only
// who she means: the main cast, nicknames, or anyone named in the books' index of names
export function findPerson(name: string): string {
  let who = resolveWho(name, CAST);
        if (!who) { // not in the main cast: anyone named in the books' index of names can still come and speak
          const p = personInIndex(name);
          if (p) {
            who = 'x_' + p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 30);
            const female = /\b(sakh|ma[nñ]jar|gop[iī]|maidservant|wife|mother|daughter|sister|grandmother|aunt|messenger girl|she|her)\b/i.test(p.desc) || /[āī]$/.test(p.name);
            if (!CAST[who]) (CAST as any)[who] = { en: p.name, hi: p.name, g: female ? 'f' : 'm' };
          }
        }
  return who;
}
export async function talkTo(who: string, question = '') {
  if (suspended) return;
  if (ui.state === 'pastime') { handedOver = true; stopPastime(); while (ui.state === 'pastime') await new Promise((r) => setTimeout(r, 100)); }
  const hi = getSettings().lang === 'hi';
  const k = paused?.k || kalaAt().k;
  const at = paused?.k === k ? Math.max(0, paused.at - 1) : (() => { const l = items(k); return l.length ? indexNow(k, l) : 0; })();
  flushVoice();
  set({ state: 'char', char: who, error: '' });
  const opener = question
    ? `[Rasika asks you: "${question}". Answer her now, in your own voice, from the book passage only.]`
    : `[Rasika has come to talk with you. Greet her lovingly in one or two sentences${hi ? ' in Hindi' : ''}, and ask what she would like to know.]`;
  const err = await startTalk(who, passage(k, at), opener, {
    onText: (w, t) => { touch(); addTalk(w, t, w === 'her' ? who : 'radhe'); },
    onTurn: () => { replied(); turnDone = true; try { const mine = [...ui.talk].reverse().find((m) => m.who === 'me'); if (mine && mine.text !== lastNoted) { lastNoted = mine.text; noteSaid(mine.text); } } catch (e: any) { console.warn('care note failed', e?.message); } },
    onEnd: (next) => backFromTalk(who, next),
    onSwitch: (name, q) => { // she asked the person she is talking with for someone else
      const other = findPerson(name);
      if (other && other !== who) talkTo(other, q);
      else { console.warn('talk_to_other: not found', name); endTalk(); backFromTalk(who, 'radhe'); }
    },
  });
  if (err && err !== 'cancelled') {
    console.warn('character talk failed', who, err);
    set({ state: session ? 'live' : 'sleep', char: '', error: 'connect-failed' });
    wake(`[EVENT: You tried to bring ${nameOf(who, false)} to talk with Rasika, but the connection failed. Tell her lovingly to try again in a moment.]`);
  }
}
function backFromTalk(who: string, next: string) {
  set({ state: session ? 'live' : 'sleep', char: '' });
  saveRecent();
  if (suspended) return;
  if (next === 'continue_reading' && paused) { runPastime(paused.k, 'continue'); return; }
  wake(`[EVENT: Rasika has come back to you after talking with ${nameOf(who, false)}. Welcome her back in one loving sentence.]`);
  while (queue.length) sendText(queue.shift()!);
}
export function leaveCharacter(next: 'radhe' | 'continue_reading' = 'radhe') {
  const who = talkingWith(); if (!who) return;
  endTalk(); backFromTalk(who, next);
}

// your voice → whoever you are talking with; your voice wakes her; speaking over the book pauses it so you can ask
// phone remote: the phone's microphone can be sent to the laptop instead (live talk from the phone)
let redirect: ((b64: string, level: number) => void) | null = null;
export function micRedirect(fn: ((b64: string, level: number) => void) | null) { redirect = fn; if (fn) setMicHandler(onMic); }
// laptop: your voice from the phone arrives here and is heard exactly like the laptop microphone
let phoneAudioAt = 0;
export function phoneAudio(b64: string, level: number) { phoneAudioAt = Date.now(); onMic(b64, level, true); }
function onMic(b64: string, level: number, fromPhone = false) {
  if (redirect && !fromPhone) { redirect(b64, level); return; } // this phone is a remote microphone now
  if (!fromPhone && Date.now() - phoneAudioAt < 1500) return; // while you speak from the phone, the laptop microphone rests (no mixed sound)
  ui.micLevel = level;
  const th = getSettings().sensitivity;
  if ((micMuted && !fromPhone) || suspended || ui.state === 'off') return;
  // phones: their speaker leaks into the microphone, so while a voice is playing the mic is not sent (else she hears herself and stops)
  if (PHONE && voiceBusy() && !fromPhone) return; // shortcut: on phones you cannot interrupt a voice mid-sentence; wait, or tap ■ during the book
  if (ui.state === 'char') { talkAudio(b64); if (level > th) touch(); return; }
  if (ui.state === 'live' && session) { sendAudio(b64); if (level > th) touch(); return; }
  if (ui.state === 'connecting') { preroll.push(b64); if (preroll.length > 80) preroll.shift(); return; } // bounds: 8 s of your words
  if (ui.state === 'sleep') {
    if (voiceStop) { preroll.push(b64); if (preroll.length > 80) preroll.shift(); return; }
    preroll.push(b64); if (preroll.length > 30) preroll.shift(); // your first 3 s are kept while she wakes
    loud = level > th ? loud + 1 : Math.max(0, loud - 1);
    if (loud >= 3) { loud = 0; wake(); }
    return;
  }
  if (ui.state === 'pastime') {
    preroll.push(b64); if (preroll.length > 25) preroll.shift();
    loudP = level > th * 2.5 ? loudP + 1 : 0;
    if (loudP >= 7 && !voiceStop) { loudP = 0; voiceStop = true; stopPastime(); } // you talk over the book ~0.7 s → it pauses and listens
  }
}

// wake her: connect if needed, replay your first words, or speak an event
export async function wake(event?: string) {
  if (suspended) return;
  if (ui.state === 'pastime' || ui.state === 'char') { if (event) queue.push(event); return; }
  const fresh = !session;
  if (!(await connect())) return;
  if (fresh && !event) flushPreroll();
  if (event) sendText(event);
}

let idleTimer = 0;
export async function start(): Promise<string | null> {
  setMicHandler(onMic);
  const err = await startMic();
  if (err) { console.warn('mic failed, she still speaks', err); set({ error: err }); } // she can greet without the mic
  set({ state: 'sleep' });
  clearInterval(idleTimer);
  idleTimer = window.setInterval(() => { // sleep when quiet
    if (ui.state === 'live' && session && !voiceBusy() && Date.now() - lastActivity > IDLE_MS) { closing = true; try { session.close(); } catch { /* closed */ } session = null; set({ state: 'sleep' }); closeReaders(); }
  }, 10000);
  return err;
}
export function setMuted(v: boolean) { micMuted = v; emit(); }
export const isMuted = () => micMuted;
export function sleepNow() {
  if (session) { closing = true; try { session.close(); } catch { /* closed */ } session = null; }
  flushVoice();
  if (ui.state !== 'off') set({ state: 'sleep' });
}
// the app is hidden or closing: everyone stops at once — nothing speaks, listens or spends while it is not open
export function pauseAll() {
  suspended = true;
  if (ui.state === 'pastime') stopPastime();
  endTalk();
  closeReaders();
  sleepNow();
  preroll.length = 0; queue.length = 0;
  set({ char: '' });
}
export function resumeAll() { suspended = false; }
// the language changed: everyone reconnects speaking the new language, and she greets you in it
export function nameChanged() {
  if (ui.state === 'pastime' || ui.state === 'char') { handle = undefined; closeReaders(); return; } // takes effect after this reading or talk
  endTalk(); closeReaders(); sleepNow(); handle = undefined;
  if (!suspended && ui.state !== 'off') setTimeout(() => wake(`[EVENT: Rasika has changed the name she wants to be called. Call ${getSettings().userGender === 'm' ? 'him' : 'her'} by the new name now, in one loving sentence.]`), 300);
}
export function languageChanged() {
  if (ui.state === 'pastime') stopPastime();
  endTalk(); closeReaders(); sleepNow(); handle = undefined; // start a fresh conversation in the new language
  set({ char: '' });
  if (!suspended && ui.state !== 'off') setTimeout(() => wake('[EVENT: Rasika just changed the app language. Greet her in one loving sentence in the new language.]'), 300);
}
