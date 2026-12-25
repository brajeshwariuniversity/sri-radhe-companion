// Microphone capture (16 kHz PCM for the Live API) and playback (her live voice + book voices)
let micCtx: AudioContext | null = null;
let micNode: AudioWorkletNode | null = null;
let micStream: MediaStream | null = null;
let lastChunk = 0; // when the microphone last delivered sound
export const PHONE = typeof navigator !== 'undefined' && !/Electron/i.test(navigator.userAgent) && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
let onChunk: (b64: string, level: number) => void = () => {};
export const setMicHandler = (h: (b64: string, level: number) => void) => { onChunk = h; };

export function b64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export let micInfo = ''; // what the microphone is doing, shown small on phones for fixing
let sp: ScriptProcessorNode | null = null;
// plain fallback capture (works on every phone): 16 kHz chunks of 100 ms, like the worklet
function scriptCapture(ctx: AudioContext, src: MediaStreamAudioSourceNode, sink: AudioNode) {
  const ratio = ctx.sampleRate / 16000;
  const buf = new Int16Array(1600); let n = 0, sum = 0, pos = 0;
  sp = ctx.createScriptProcessor(4096, 1, 1);
  sp.onaudioprocess = (e) => {
    const ch = e.inputBuffer.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      pos += 1; if (pos < ratio) continue; pos -= ratio;
      const v = Math.max(-1, Math.min(1, ch[i]));
      buf[n++] = v < 0 ? v * 0x8000 : v * 0x7fff; sum += v * v;
      if (n === buf.length) { lastChunk = Date.now(); chunks++; onChunk(b64(new Uint8Array(buf.buffer.slice(0))), Math.sqrt(sum / n)); n = 0; sum = 0; }
    }
  };
  src.connect(sp); sp.connect(sink);
}
let chunks = 0;

export async function startMic(): Promise<string | null> {
  if (micNode || sp) return null;
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    // phones: one audio engine for voice and microphone (a second one stays paused on Android); laptops: a 16 kHz one
    if (PHONE) micCtx = outCtx();
    else { try { micCtx = new AudioContext({ sampleRate: 16000 }); } catch { micCtx = new AudioContext(); } } // shortcut: some browsers refuse 16 kHz; the worklet then decimates
    const ctx = micCtx;
    if (ctx.state !== 'running') await ctx.resume().catch((e) => console.warn('mic resume failed', e?.message));
    const src = ctx.createMediaStreamSource(micStream);
    const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination); // keeps capture running, silently
    let worklet = !PHONE; // phones use the plain capture: it works everywhere
    if (worklet) {
      try {
        await ctx.audioWorklet.addModule(new URL('pcm-worklet.js', document.baseURI).href);
        micNode = new AudioWorkletNode(ctx, 'pcm16');
        micNode.port.onmessage = (e) => { lastChunk = Date.now(); chunks++; onChunk(b64(new Uint8Array(e.data.buf)), e.data.level); };
        src.connect(micNode); micNode.connect(mute);
      } catch (e: any) { console.warn('worklet failed, plain capture', e?.message); micNode = null; worklet = false; }
    }
    if (!worklet) scriptCapture(ctx, src, mute);
    micInfo = `${worklet ? 'w' : 's'} ${ctx.state} ${ctx.sampleRate}`;
    console.info('mic', micInfo);
    return null;
  } catch (e: any) {
    console.error('microphone failed', e?.name, e?.message);
    micInfo = `error ${e?.name || ''} ${e?.message || ''}`.slice(0, 120);
    return e?.name === 'NotAllowedError' ? 'mic-denied' : 'mic-failed';
  }
}
export function stopMic() {
  try { micNode?.disconnect(); sp?.disconnect(); micStream?.getTracks().forEach((t) => t.stop()); if (micCtx !== out) micCtx?.close(); }
  catch (e: any) { console.warn('stop mic failed', e?.message); }
  micNode = null; sp = null; micStream = null; micCtx = null;
}
// a tap on "turn the microphone on": starts it again inside your touch, which phones always allow
export async function restartMic(): Promise<string | null> { stopMic(); outCtx(); return startMic(); }
export const micStatus = () => `${micInfo} · ${micCtx?.state || 'none'} · ${chunks}`;

let out: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let next = 0;
const live = new Set<AudioBufferSourceNode>();
export function outCtx() {
  if (!out) {
    out = new AudioContext({ sampleRate: 24000 });
    analyser = out.createAnalyser(); analyser.fftSize = 512; analyser.connect(out.destination);
  }
  if (out.state === 'suspended') out.resume().catch((e) => console.warn('audio resume failed', e?.message));
  return out;
}
// her live voice: 16-bit PCM chunks queued back-to-back
export function playPcm(data: string, rate = 24000) {
  const ctx = outCtx();
  const bin = atob(data);
  const n = bin.length >> 1;
  if (!n) return;
  const buf = ctx.createBuffer(1, n, rate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) { const v = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) << 16 >> 16; ch[i] = v / 32768; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(analyser!);
  const t = Math.max(ctx.currentTime + 0.04, next);
  src.start(t); next = t + buf.duration;
  live.add(src); src.onended = () => live.delete(src);
}
export function flushVoice() { live.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } }); live.clear(); next = 0; }
export const voiceBusy = () => !!out && out.state === 'running' && next > out.currentTime + 0.05;

// one book line (WAV/MP3 from the speak function); resolves when it ends or is stopped
let clip: AudioBufferSourceNode | null = null;
let clipDone: (() => void) | null = null;
export async function playClip(b64data: string): Promise<void> {
  const ctx = outCtx();
  stopClip(); // only one clip at a time
  let buf: AudioBuffer;
  try { buf = await ctx.decodeAudioData(Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0)).buffer); }
  catch (e: any) { console.warn('clip decode failed', e?.message); return; }
  stopClip(); // another clip may have started while this one was decoding
  for (let w = 0; w < 100 && voiceBusy(); w++) await new Promise((r) => setTimeout(r, 100)); // never on top of live words; bounds: 10 s
  return new Promise((res) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(analyser!);
    clip = src; clipDone = res;
    src.onended = () => { if (clip === src) { clip = null; clipDone = null; } res(); };
    src.start();
  });
}
export function stopClip() { try { clip?.stop(); } catch { /* already stopped */ } clipDone?.(); clip = null; clipDone = null; }

// loudness of whatever she (or a sakhī) is saying, for the glowing ring
const tmp = new Uint8Array(512);
export function outLevel() {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(tmp);
  let s = 0; for (let i = 0; i < tmp.length; i++) { const v = (tmp[i] - 128) / 128; s += v * v; }
  return Math.sqrt(s / tmp.length);
}

// phones: any touch wakes both audio engines (they can be paused by the system, e.g. after a call or notification)
export function resumeAudio() {
  if (micCtx && micCtx.state !== 'running') micCtx.resume().catch((e) => console.warn('mic resume failed', e?.message));
  if (out && out.state !== 'running') out.resume().catch((e) => console.warn('audio resume failed', e?.message));
}
export const micRunning = () => !!micCtx && micCtx.state === 'running' && Date.now() - lastChunk < 3000; // really delivering sound
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', resumeAudio, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeAudio(); });
}
