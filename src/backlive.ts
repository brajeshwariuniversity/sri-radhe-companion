// Backup conversation: when Google's live voice cannot connect (e.g. its limit is used up), Śrī Rādhe and the characters still talk.
// It looks like a live session to the rest of the app: your voice in → a normal Gemini model (chat function) → the backup voice (speak function) out.
import { fn } from './supabase';
import { getSettings } from './store';
import { voiceBusy, playPcm } from './audio';

type Opts = { voice: string; instruction: string; tools?: any[]; onMessage: (m: any) => void; onClose: (e: any) => void };
type Part = Record<string, any>;
type Content = { role: 'user' | 'model'; parts: Part[] };

const HEARD = /⟦heard:\s*([\s\S]*?)⟧/;
const NOTE = `\n\nBACKUP MODE (the live voice is resting): your words are spoken by a read-aloud voice. Speak naturally, in short sentences; no lists, no symbols, no stage directions. When her message comes as audio, begin your reply with ⟦heard: her exact words, in the language she spoke⟧ and then your answer to her.`;
const RATE = 16000, CHUNK_MIN = 2, MAX_SAMPLES = RATE * 30; // bounds: one utterance is at most 30 s

const b64ToBytes = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const bytesToB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
function rms(pcm: Uint8Array) { const v = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength); let s = 0; const n = pcm.byteLength >> 1; for (let i = 0; i < n; i++) { const x = v.getInt16(i * 2, true) / 32768; s += x * x; } return n ? Math.sqrt(s / n) : 0; }
function wav16k(pcm: Uint8Array) {
  const h = new DataView(new ArrayBuffer(44)); const w = (o: number, t: string) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, RATE, true); h.setUint32(28, RATE * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h.buffer)); out.set(pcm, 44); return out;
}
// the backup voice returns a WAV; the app's player wants raw 16-bit PCM and its rate
function wavToPcm(b: Uint8Array): { pcm: Uint8Array; rate: number } | null {
  if (b.length < 44 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'RIFF') return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let rate = 24000, p = 12;
  for (let guard = 0; p + 8 <= b.length && guard < 50; guard++) { // bounds: 50 chunks
    const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]), size = v.getUint32(p + 4, true);
    if (id === 'fmt ') rate = v.getUint32(p + 12, true);
    if (id === 'data') return { pcm: b.subarray(p + 8, Math.min(b.length, p + 8 + size)), rate };
    p += 8 + size + (size & 1);
  }
  return null;
}
// short pieces read sooner and stay within the voice's limit
function pieces(text: string) {
  const out: string[] = []; let cur = '';
  for (const s of text.split(/(?<=[.!?।॥])\s+/)) { if ((cur + ' ' + s).length > 400 && cur) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s; }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.slice(0, 2000));
}

export class BackupSession {
  readonly backup = true;
  private o: Opts; private hist: Content[] = []; private closed = false; private busy = false;
  private speech: Uint8Array[] = []; private pre: Uint8Array[] = []; private loud = 0; private quietMs = 0; private samples = 0;
  private waiting: { ids: Set<string>; got: Part[]; done: () => void } | null = null;
  constructor(o: Opts) { this.o = o; }

  private emit(m: any) { if (!this.closed) { try { this.o.onMessage(m); } catch (e: any) { console.warn('backup: message handler failed', e?.message); } } }
  close() { if (this.closed) return; this.closed = true; this.waiting?.done(); setTimeout(() => this.o.onClose({ code: 1000, reason: 'closed' }), 0); }

  sendClientContent(x: { turns: { role: string; parts: Part[] }[] }) {
    for (const t of x.turns || []) this.hist.push({ role: 'user', parts: t.parts });
    this.turn().catch((e) => console.warn('backup turn failed', e?.message));
  }

  // your voice, 100 ms at a time: an utterance ends after a real pause (Settings → wait time), then it is answered
  sendRealtimeInput(x: { audio?: { data: string } }) {
    if (this.closed || !x.audio?.data) return;
    if (this.busy || voiceBusy()) { this.speech = []; this.loud = 0; this.samples = 0; return; } // she is answering: the mic does not interrupt in backup mode
    const pcm = b64ToBytes(x.audio.data), ms = (pcm.length / 2 / RATE) * 1000, on = rms(pcm) > Math.max(0.008, (getSettings().sensitivity || 0.02) * 0.75);
    if (!this.speech.length) {
      this.pre.push(pcm); if (this.pre.length > 4) this.pre.shift(); // bounds: 0.4 s before your first word
      this.loud = on ? this.loud + 1 : 0;
      if (this.loud >= CHUNK_MIN) { this.speech = [...this.pre]; this.pre = []; this.samples = this.speech.reduce((a, c) => a + c.length / 2, 0); this.quietMs = 0; }
      return;
    }
    this.speech.push(pcm); this.samples += pcm.length / 2;
    this.quietMs = on ? 0 : this.quietMs + ms;
    const wait = Math.max(800, Math.min(5000, getSettings().waitMs || 1800));
    if (this.quietMs >= wait || this.samples >= MAX_SAMPLES) {
      const all = new Uint8Array(this.speech.reduce((a, c) => a + c.length, 0)); let p = 0; for (const c of this.speech) { all.set(c, p); p += c.length; }
      this.speech = []; this.loud = 0; this.samples = 0;
      if (all.length / 2 < RATE * 0.5) return; // under half a second: a noise, not words
      this.hist.push({ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: bytesToB64(wav16k(all)) } }] });
      this.turn().catch((e) => console.warn('backup turn failed', e?.message));
    }
  }

  sendToolResponse(x: { functionResponses: { id: string; name: string; response: any }[] }) {
    const w = this.waiting; if (!w) return;
    for (const r of x.functionResponses || []) { w.got.push({ functionResponse: { name: r.name, response: r.response } }); w.ids.delete(r.id); }
    if (!w.ids.size) w.done();
  }

  private trim() {
    if (this.hist.length <= 40) return; // bounds: the last ~40 messages
    this.hist.splice(0, this.hist.length - 40);
    while (this.hist.length && (this.hist[0].role !== 'user' || this.hist[0].parts.some((p) => p.functionResponse))) this.hist.shift();
  }

  private async turn() {
    if (this.busy || this.closed) return;
    this.busy = true;
    try {
      for (let round = 0; round < 4 && !this.closed; round++) { // bounds: 4 tool rounds per answer
        this.trim();
        const { data, error } = await fn<{ parts: Part[] }>('chat', { system: this.o.instruction + NOTE, contents: this.hist, tools: this.o.tools || [] });
        if (this.closed) return;
        if (error || !data) { console.warn('backup brain failed', error); this.emit({ backupError: error || 'no answer' }); return; }
        const parts = data.parts.filter((p) => !p.thought);
        const calls = parts.filter((p) => p.functionCall);
        this.hist.push({ role: 'model', parts: data.parts });
        if (calls.length) {
          const ids = calls.map((_, i) => `b${Date.now()}_${i}`);
          const got: Part[] = [];
          await new Promise<void>((res) => {
            let fin = false; const done = () => { if (!fin) { fin = true; clearTimeout(t); res(); } };
            const t = setTimeout(done, 20000); // bounds: tools answer within 20 s
            this.waiting = { ids: new Set(ids), got, done };
            this.emit({ toolCall: { functionCalls: calls.map((p, i) => ({ id: ids[i], name: p.functionCall.name, args: p.functionCall.args || {} })) } });
          });
          this.waiting = null;
          for (const p of calls) if (!got.some((g) => g.functionResponse.name === p.functionCall.name)) got.push({ functionResponse: { name: p.functionCall.name, response: { result: { ok: true } } } });
          this.hist.push({ role: 'user', parts: got });
          continue;
        }
        let text = parts.map((p) => p.text || '').join(' ').trim();
        const h = HEARD.exec(text);
        const last = [...this.hist].reverse().find((c) => c.role === 'user' && c.parts.some((p) => p.inlineData));
        if (h) { text = text.replace(HEARD, '').trim(); if (h[1].trim()) this.emit({ serverContent: { inputTranscription: { text: h[1].trim() } } }); }
        if (last) last.parts = [{ text: h?.[1]?.trim() || '(her spoken words)' }]; // the recording is not sent again
        await this.speak(text);
        this.emit({ serverContent: { turnComplete: true } });
        return;
      }
    } finally { this.busy = false; }
  }

  private async speak(text: string) {
    const lang = getSettings().lang === 'hi' ? 'hi' : 'en';
    const list = pieces(text.replace(/[*_#`]/g, ''));
    let next = list.length ? fn<{ audio: string }>('speak', { text: list[0], voice: this.o.voice, lang, mood: 'warm, loving and natural' }) : null;
    for (let i = 0; i < list.length && !this.closed; i++) {
      const cur = next!; next = i + 1 < list.length ? fn<{ audio: string }>('speak', { text: list[i + 1], voice: this.o.voice, lang, mood: 'warm, loving and natural' }) : null; // the next piece is made while this one plays
      this.emit({ serverContent: { outputTranscription: { text: list[i] + ' ' } } });
      const { data, error } = await cur;
      if (this.closed) return;
      if (error || !data?.audio) { console.warn('backup voice failed', error); this.emit({ backupError: error || 'voice failed' }); continue; }
      const w = wavToPcm(b64ToBytes(data.audio));
      if (w) this.emit({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: `audio/pcm;rate=${w.rate}`, data: bytesToB64(w.pcm) } }] } } });
      else console.warn('backup voice: not a WAV');
    }
  }
}

// speak text aloud on this device in the backup voice (used when a live answer came as words with no sound)
export async function sayAloud(text: string, voice: string): Promise<boolean> {
  const lang = getSettings().lang === 'hi' ? 'hi' : 'en';
  let ok = false;
  for (const t of pieces(text.replace(/[*_#`]/g, ''))) {
    const { data, error } = await fn<{ audio: string }>('speak', { text: t, voice, lang, mood: 'warm, loving and natural' });
    if (error || !data?.audio) { console.warn('sayAloud failed', error); continue; }
    const w = wavToPcm(b64ToBytes(data.audio));
    if (!w) { console.warn('sayAloud: not a WAV'); continue; }
    playPcm(bytesToB64(w.pcm), w.rate); ok = true;
  }
  return ok;
}
