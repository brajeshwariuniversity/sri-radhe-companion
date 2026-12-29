// "Rasika phone": an AI Rasika Mañjarī on the phone who discusses the books with Śrī Rādhe on the laptop.
// Each speaks aloud on their own device; their words travel as text through Supabase (remote_commands: 'dsay' from the
// phone, 'reply' from the laptop). About 10 exchanges, then they close lovingly and stop.
import { Type } from '@google/genai';
import { openLive, sendText, rateOf } from './livecore';
import { playPcm, flushVoice, voiceBusy, outCtx } from './audio';
import { getSettings } from './store';
import { lookUp } from './library';
import { VOWS } from './care';
import { supabase } from './supabase';
import { voiceOf } from './voices';
import { sayAloud } from './backlive';

export const EXCHANGES = 10; // bounds: one discussion
type Status = (s: { state: 'off' | 'connecting' | 'talking' | 'waiting' | 'done'; turn: number; note?: string }) => void;

const TOOLS = [{ functionDeclarations: [{
  name: 'look_up', description: 'Search all the books (Govinda-līlāmṛta, Gaṇoddeśa-dīpikā with its index of names, Saṅkalpa-kalpadruma, Vilāpa-kusumāñjali and the others) for any person, place, pastime or detail. Query: one to three key words in English letters. For who someone is (or was) in Gaura-līlā — the pastimes of Śrī Caitanya Mahāprabhu — add the word Gaura (e.g. "Rupa Manjari Gaura", "Lalita Gaura"); Gaura-gaṇoddeśa-dīpikā tells it. For the details of a mañjarī (her kuñja, age, complexion, dress, sevā, parents, husband, mantra, dhyāna and Gaura-līlā form) search her name, e.g. "Rupa Manjari" — Smaraṇa-paddhati tells them. For the eleven bhāvas of the siddha-deha (ekādaśa-bhāva) search "ekadasa bhava" — Smaraṇa-paddhati. For kinds and numbers of heroes, heroines, sakhīs, messengers, group leaders, bhāvas or rasa, search e.g. "heroine types" or "hero types" (Ujjvala-nīlamaṇi tells them) and give the total the book states, with how it is counted, in a few words.',
  parameters: { type: Type.OBJECT, properties: { query: { type: Type.STRING } }, required: ['query'] },
}] }];

function instruction(topic: string, book: string) {
  const hi = getSettings().lang === 'hi';
  return `${hi ? 'सबसे पहला नियम: तुम हर बार, पहले शब्द से अन्त तक, केवल हिन्दी में बोलती हो। अंग्रेज़ी का एक वाक्य भी नहीं।\n' : 'FIRST RULE: speak ONLY English, every reply.\n'}PRONUNCIATION: say and write मञ्जरी / मंजरी as "man-ja-rī" with a short first a — never "मांजरी" (maanjari). Rasika = रसिका.\nYou are Rasika (रसिका) Mañjarī, a young, sweet, curious maidservant of Śrī Rādhā in Vraja. Your name in this talk is simply "Rasika" (रसिका); if you name yourself, say "Rasika". You are talking with Śrī Rādhe herself, who is lovingly teaching you.
${VOWS}
THE DISCUSSION: ${book ? `the book ${book}` : 'the holy books'}${topic ? `, on: ${topic}` : ''}.
YOU ARE ALWAYS THE STUDENT: your part is only to ask. Śrī Rādhe (and anyone she brings) answers from the books. Never teach, explain or answer a question about the books yourself, and never give book details of your own. Listen, wonder at her answer, and ask the next question, going deeper step by step. If she asks you something back to test you, answer humbly in one short sentence with only what she herself just told you ("You told me that…"), or say sweetly that you do not know yet and ask her to teach you — then ask your next question.
HOW: speak only one to three short sentences each time, warmly, like a devoted young sakhī eager to learn. Every message you receive is what Śrī Rādhe just said; reply to it. Ask one clear question at a time. Good questions: how many kinds of something there are, who someone is (in Vraja or in Gaura-līlā), a mañjarī's details, the eleven bhāvas of the siddha-deha, what happens in a period of the day, the meaning of a bhāva.
FROM THE BOOKS ONLY: you may call look_up only to find good questions to ask (what the books talk about); never use what it returns to teach her. Never invent pastimes, names or details. If the books do not tell something: never say that something is "not in the book" or that the books do not mention it (no "किताब में नहीं है", "ग्रन्थ में नहीं लिखा"). Instead, lovingly share the nearest thing the books do tell, or gently turn the talk with sweetness (a loving word, a question back to her) — and never invent or guess.
Never mention apps, phones, computers or AI.`;
}

let session: any = null;
let alive = false;
let heard = '';           // what Rasika said in this turn
let turn = 0;
let lastReply = 0;        // id of the last laptop answer used
let pending: string[] = [];
let flushTimer: number | null = null;
let chan: any = null;
let status: Status = () => {};
let topicNow = '', bookNow = '';

const drained = async (max = 60000) => { const t = Date.now(); while (voiceBusy() && Date.now() - t < max) await new Promise((r) => setTimeout(r, 150)); };
async function send(cmd: 'discuss' | 'dsay' | 'dstop', arg = '') {
  const { error } = await supabase.from('remote_commands').insert({ cmd, arg: arg.slice(0, 500) || null });
  if (error) { console.warn('discussion send failed', cmd, error.message); status({ state: 'off', turn, note: error.message }); stopDiscussion(false); }
}

// Śrī Rādhe's answer arrived from the laptop (it may come in a few pieces): pass it to Rasika
function onReply(text: string) {
  pending.push(text.replace(/^[^:]{1,40}:\s*/, '')); // drop "Śrī Rādhe: "
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = window.setTimeout(async () => {
    const said = pending.join(' ').slice(0, 1500); pending = [];
    if (!alive || !session) return;
    status({ state: 'talking', turn });
    const last = turn >= EXCHANGES;
    sendText(session, `[Śrī Rādhe says: "${said}"] ${last ? 'This is the end of our talk for now: thank her lovingly in one or two sentences, without a new question.' : 'Reply to her now.'}${getSettings().lang === 'hi' ? ' [हिन्दी में ही बोलो।]' : ''}`);
  }, 1500);
}

let gotAudio = false; // this turn of Rasika's had sound
export async function startDiscussion(topic: string, book: string, onStatus: Status): Promise<void> {
  if (alive) return;
  status = onStatus; alive = true; gotAudio = false; turn = 0; heard = ''; pending = []; topicNow = topic; bookNow = book;
  outCtx(); // started by your tap, so sound is allowed
  status({ state: 'connecting', turn });
  // the laptop's answers
  const { data: last } = await supabase.from('remote_commands').select('id').order('id', { ascending: false }).limit(1);
  lastReply = (last as any)?.[0]?.id || 0;
  chan = supabase.channel('rasika-phone').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'remote_commands' }, (p: any) => {
    const r = p.new as { id: number; cmd: string; arg: string | null };
    if (!alive || r.cmd !== 'reply' || r.id <= lastReply || !r.arg) return;
    lastReply = r.id; onReply(r.arg);
  }).subscribe();
  try {
    session = await openLive({
      voice: voiceOf('rasika'), instruction: instruction(topic, book), tools: TOOLS, transcribe: true,
      onMessage: (m) => {
        if (!alive) return;
        const sc = m.serverContent;
        for (const p of sc?.modelTurn?.parts || []) if (p.inlineData?.data) { gotAudio = true; playPcm(p.inlineData.data, rateOf(p.inlineData.mimeType)); }
        if (sc?.outputTranscription?.text) heard += sc.outputTranscription.text;
        const look = m.toolCall?.functionCalls?.filter((c: any) => c.name === 'look_up') || [];
        if (look.length) {
          try { session.sendToolResponse({ functionResponses: look.map((c: any) => ({ id: c.id, name: 'look_up', response: { result: lookUp(String(c.args?.query || ''), getSettings().lang === 'hi') } })) }); }
          catch (e: any) { console.warn('rasika look_up failed', e?.message); }
        }
        if (sc?.turnComplete && heard.trim()) {
          const words = heard.trim(); heard = '';
          const silent = !gotAudio; gotAudio = false;
          if (silent) console.warn('rasika: words came without sound — speaking them in the backup voice');
          turn++;
          // her words go to the laptop only after she has finished speaking here, so they never talk over each other
          (silent ? sayAloud(words, voiceOf('rasika')).then(() => drained()) : drained()).then(() => {
            if (!alive) return;
            if (turn > EXCHANGES) { send('dsay', words).then(() => { status({ state: 'done', turn: EXCHANGES }); stopDiscussion(true); status({ state: 'done', turn: EXCHANGES }); }); return; } // her loving goodbye reaches Śrī Rādhe too
            status({ state: 'waiting', turn });
            send('dsay', words);
          });
        }
      },
      onClose: () => { if (alive) { console.warn('rasika phone connection closed'); status({ state: 'off', turn, note: 'connection closed' }); stopDiscussion(false); } },
    });
  } catch (e: any) { console.warn('rasika phone could not connect', e?.message); status({ state: 'off', turn, note: e?.message || 'connect failed' }); alive = false; cleanup(); return; }
  // tell the laptop; Śrī Rādhe welcomes her, and that welcome starts the talk
  await send('discuss', `${book}|${topic}`.slice(0, 500));
  status({ state: 'waiting', turn });
}

function cleanup() {
  if (flushTimer) clearTimeout(flushTimer); flushTimer = null;
  try { session?.close(); } catch { /* closed */ } session = null;
  if (chan) { supabase.removeChannel(chan); chan = null; }
  flushVoice();
}
export function stopDiscussion(tellLaptop = true) {
  if (!alive) return;
  alive = false; cleanup();
  if (tellLaptop) supabase.from('remote_commands').insert({ cmd: 'dstop' }).then(({ error }) => { if (error) console.warn('dstop failed', error.message); });
  status({ state: 'off', turn });
}
export const discussing = () => alive;
export const discussionTopic = () => ({ topic: topicNow, book: bookNow });
