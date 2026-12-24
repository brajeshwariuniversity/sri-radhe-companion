import { createClient } from 'npm:@supabase/supabase-js@2';
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
export const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
// only the owner's signed-in account may spend the AI and voice credit
export async function owner(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!token) return 'Not signed in';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return 'Not signed in';
  const allowed = (Deno.env.get('OWNER_EMAIL') || '').toLowerCase();
  if (!allowed || data.user.email?.toLowerCase() !== allowed) return 'This account is not allowed';
  return null;
}
// Gemini voices (Google AI Studio). Type one of these names in the app's Voice ID box to choose it.
const GEMINI = new Set(['Zephyr','Puck','Charon','Kore','Fenrir','Leda','Orus','Aoede','Callirrhoe','Autonoe','Enceladus','Iapetus','Umbriel','Algieba','Despina','Erinome','Algenib','Rasalgethi','Laomedeia','Achernar','Alnilam','Schedar','Gacrux','Pulcherrima','Achird','Zubenelgenubi','Vindemiatrix','Sadachbia','Sadaltager','Sulafat']);
const MALE_DEFAULT = 'pNInz6obpgDQGcFmaJgB'; // the app's default male id

function wav(pcm: Uint8Array, rate = 24000): Uint8Array { // Gemini returns raw 16-bit mono PCM; players need a WAV header
  const h = new DataView(new ArrayBuffer(44));
  const w = (o: number, t: string) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true);
  h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h.buffer), 0); out.set(pcm, 44); return out;
}
const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

const clean = (t: string) => t.replace(/<[^>]{1,20}>/g, ' ').replace(/\s+/g, ' ').trim(); // sound tags only the newest voice model understands

// newest expressive voices (Interactions API): a short speaking style per line, sound tags like <laugh>, Hindi detected by itself
let limited = false; // set when Google says today's free voice requests are used up
async function expressive(key: string, text: string, voice: string, style: string): Promise<Uint8Array | null> {
  for (const model of [...new Set([Deno.env.get('TTS_MODEL') || 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'])]) { // each model has its own daily limit
    const out = await expressiveOne(key, model, text, voice, style);
    if (out) return out;
  }
  return null;
}
async function expressiveOne(key: string, model: string, text: string, voice: string, style: string): Promise<Uint8Array | null> {
  const body = JSON.stringify({
    model,
    input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }],
    generation_config: { speech_config: [{ voice }] },
    response_format: { type: 'audio', mime_type: 'audio/wav' },
  });
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(45000) })
    .catch((e) => { console.error('tts interactions fetch', String(e)); return null; });
  if (!r) return null;
  if (!r.ok) { if (r.status === 429) limited = true; console.error('tts interactions', model, r.status, (await r.text()).slice(0, 300)); return null; }
  const j = await r.json();
  // audio is in steps[].content[] (type "audio"); also accept output_audio / outputs for other response versions
  const items = [...(j.steps || []).flatMap((s: any) => s.content || []), ...(j.outputs || []), j.output_audio].filter(Boolean);
  const a = items.find((c: any) => c?.data && (!c.type || c.type === 'audio'));
  if (!a) { console.error('tts interactions no audio', JSON.stringify(j).slice(0, 300)); return null; }
  const bytes = Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0));
  const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46; // "RIFF"
  return isWav ? bytes : wav(bytes, 24000);
}

async function gemini(text: string, voice: string, lang: string, mood: string): Promise<Response> {
  const key = Deno.env.get('GEMINI_API_KEY'); if (!key) return json({ error: 'GEMINI_API_KEY is not set' }, 500);
  limited = false;
  const custom = voice.startsWith('voice_'); // a voice you designed in Google AI Studio
  const name = custom || GEMINI.has(voice) ? voice : voice === MALE_DEFAULT ? 'Orus' : 'Sulafat';
  const style = (mood || (Deno.env.get('VOICE_STYLE') || 'warm, loving and full of feeling, natural conversational')) + (lang === 'hi' ? ', natural Indian Hindi' : '');
  const fresh = await expressive(key, text, name, style);
  if (fresh) return json({ audio: b64(fresh), mime: 'audio/wav' });
  if (custom) return json({ error: 'Designed voice failed; check the voice id' }, 502);
  // older voice models: the style goes in front of the words
  const lead = lang === 'hi' ? `इसे स्वाभाविक हिन्दी में, भारतीय लहजे में, इस भाव से बोलो — ${style}। ठीक यही शब्द बोलो` : `Say this in a ${style} way. Say exactly these words`;
  const body = JSON.stringify({ contents: [{ parts: [{ text: `${lead}:\n${clean(text)}` }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } } });
  let last = 0;
  for (const model of ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(40000) })
      .catch((e) => { console.error('gemini tts fetch', model, String(e)); return null; });
    if (!r) continue;
    if (!r.ok) { last = r.status; console.error('gemini tts', model, r.status, (await r.text()).slice(0, 200)); continue; }
    const j = await r.json();
    const part = (j.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data);
    if (!part) { console.error('gemini tts no audio', model, JSON.stringify(j).slice(0, 200)); continue; }
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || '')?.[1]) || 24000;
    const pcm = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
    return json({ audio: b64(wav(pcm, rate)), mime: 'audio/wav' });
  }
  return json({ error: last === 429 || limited ? 'Google free voice limit reached for today (resets 1:30 PM India time)' : `Voice service ${last || 'unreachable'}` }, 502);
}

async function eleven(text: string, voice: string): Promise<Response> {
  const key = Deno.env.get('ELEVENLABS_API_KEY'); if (!key) return json({ error: 'ELEVENLABS_API_KEY is not set' }, 500);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: Deno.env.get('VOICE_MODEL') || 'eleven_multilingual_v2', voice_settings: { stability: 0.3, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true } }),
  });
  if (!r.ok) { const e = await r.text(); console.error('elevenlabs', r.status, e.slice(0, 300)); return json({ error: `Voice service ${r.status}` }, 502); }
  return json({ audio: b64(new Uint8Array(await r.arrayBuffer())), mime: 'audio/mpeg' });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const no = await owner(req); if (no) return json({ error: no }, 401);
  try {
    const { text, voice, lang, mood } = await req.json();
    if (typeof text !== 'string' || !text.trim() || text.length > 2500) return json({ error: 'Text must be 1–2500 characters' }, 400);
    if (typeof voice !== 'string' || !/^[A-Za-z0-9_-]{3,60}$/.test(voice)) return json({ error: 'Bad voice id' }, 400);
    // TTS secret: 'gemini' (default, free tier) or 'elevenlabs' (needs a paid plan for Voice Library voices)
    const useGemini = (Deno.env.get('TTS') || 'gemini') !== 'elevenlabs' || GEMINI.has(voice) || voice.startsWith('voice_');
    return useGemini ? await gemini(text, voice, lang === 'hi' ? 'hi' : 'en', typeof mood === 'string' ? mood.slice(0, 80) : '') : await eleven(text.replace(/<[^>]{1,20}>/g, ' '), voice);
  } catch (e) { console.error('speak', e); return json({ error: 'Speak failed' }, 500); }
});
