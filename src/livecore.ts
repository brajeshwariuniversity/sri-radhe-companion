// One live voice connection (Gemini Live API) with its own voice: used for Śrī Rādhe, for each book reader and for each character you talk to.
import { GoogleGenAI, Modality } from '@google/genai';
import { fn } from './supabase';
import { getSettings } from './store';
import { BackupSession } from './backlive';

export type LiveOpts = {
  voice: string;
  instruction: string;
  tools?: any[];
  transcribe?: boolean;   // text of what is said, for the screen
  handle?: string;        // resume an earlier conversation
  onMessage: (m: any) => void;
  onClose: (e: any) => void;
};

// Models that refuse a fixed speech language (some native-audio models choose it themselves); remembered for this run
const NO_LANG = new Set<string>();
const langCode = () => (getSettings().lang === 'hi' ? 'hi-IN' : 'en-IN');

function connectOne(ai: GoogleGenAI, model: string, o: LiveOpts, fixLang: boolean): Promise<any> {
  return new Promise((resolve, reject) => {
    let s: any = null, ready = false, done = false;
    const ok = () => { if (!done && ready && s) { done = true; resolve(s); } };
    const fail = (e: any) => { if (!done) { done = true; try { s?.close(); } catch { /* not open */ } reject(e); } };
    setTimeout(() => fail(new Error('setup timeout')), 15000);
    ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice } }, ...(fixLang ? { languageCode: langCode() } : {}) },
        systemInstruction: o.instruction,
        ...(o.tools ? { tools: o.tools } : {}),
        ...(o.transcribe ? { inputAudioTranscription: {}, outputAudioTranscription: {} } : {}),
        // conversations: wait for a real pause before answering, so a long message with small pauses is heard whole
        ...(o.transcribe ? { realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_LOW', silenceDurationMs: Math.max(800, Math.min(5000, getSettings().waitMs || 1800)), prefixPaddingMs: 300 } } } : {}),
        contextWindowCompression: { slidingWindow: {} },
        sessionResumption: o.handle ? { handle: o.handle } : {},
      } as any,
      callbacks: {
        onmessage: (m: any) => { if (m.setupComplete) { ready = true; ok(); } if (done) o.onMessage(m); },
        onerror: (e: any) => { console.warn('live error', o.voice, e?.message || e); fail(e); },
        onclose: (e: any) => { if (!done) fail(new Error(e?.reason || 'closed before setup')); else o.onClose(e); },
      },
    }).then((x) => { s = x; ok(); }, fail);
  });
}

// a one-use token from the live-token function (your key never reaches the app), then connect; newer models first
export let liveModel = ''; // the live model that answered last (shown on screen: the newest sounds richest, older ones plainer)
let liveDownUntil = 0; // after the live voice fails, conversations use the backup voice for 10 minutes before trying it again
const backupOk = (o: LiveOpts) => !!o.transcribe && getSettings().backupVoice !== false; // only conversations (Śrī Rādhe, characters); book readers have their own backup
export async function openLive(o: LiveOpts): Promise<any> {
  if (o.transcribe && getSettings().naturalTalk === true) { console.info('natural voice chosen for talks', o.voice); return new BackupSession(o); }
  if (backupOk(o) && Date.now() < liveDownUntil) { console.info('live voice resting; backup voice', o.voice); return new BackupSession(o); }
  try { return await openLiveOnly(o); }
  catch (e: any) {
    if (!backupOk(o)) throw e;
    liveDownUntil = Date.now() + 10 * 60 * 1000;
    console.warn('live voice failed; talking with the backup voice for 10 minutes', o.voice, e?.message);
    return new BackupSession(o);
  }
}
async function openLiveOnly(o: LiveOpts): Promise<any> {
  let last = '';
  for (let i = 0; i < 6; i++) {
    const { data, error } = await fn<{ token: string; model: string; ver: string; more: boolean }>('live-token', { i });
    if (error || !data) throw new Error(error || 'token failed');
    try {
      const ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: data.ver } });
      if (!NO_LANG.has(data.model)) {
        try {
          const s = await connectOne(ai, data.model, o, true);
          console.info('live connected', o.voice, data.model, langCode()); liveModel = data.model;
          return s;
        } catch (e: any) {
          // the token is single-use, so the plain retry below asks for a new one
          console.warn('live: fixed language refused, retrying without it', data.model, e?.message || e);
          NO_LANG.add(data.model); i--; continue;
        }
      }
      const s = await connectOne(ai, data.model, o, false);
      console.info('live connected', o.voice, data.model); liveModel = data.model;
      return s;
    } catch (e: any) {
      last = e?.message || String(e);
      console.warn('live connect failed', o.voice, data.model, last);
      if (o.handle) o = { ...o, handle: undefined }; // an old resume handle can block a new connection
      if (!data.more) break;
    }
  }
  throw new Error(last || 'connect-failed');
}

export function sendText(s: any, text: string) {
  try { s.sendClientContent({ turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true }); return true; }
  catch (e: any) { console.warn('send text failed', e?.message); return false; }
}
export const rateOf = (mime: string | undefined) => Number(/rate=(\d+)/.exec(mime || '')?.[1]) || 24000;
