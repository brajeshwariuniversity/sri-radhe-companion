// Microphone → 16 kHz 16-bit PCM chunks of 100 ms, with loudness, for the Live voice API
class Pcm16 extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.n = 0; this.sum = 0; this.ratio = sampleRate / 16000; this.pos = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.pos += 1;
      if (this.pos < this.ratio) continue; // shortcut: simple decimation when the device runs above 16 kHz
      this.pos -= this.ratio;
      const s = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      this.sum += s * s;
      if (this.n === this.buf.length) {
        this.port.postMessage({ buf: this.buf.buffer.slice(0), level: Math.sqrt(this.sum / this.n) });
        this.n = 0; this.sum = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm16', Pcm16);
