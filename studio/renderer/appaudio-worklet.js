// Plays one app's captured sound (interleaved float32 stereo, 48 kHz) into Studio's mixer.
// Jitter buffer. Delivery from the capture helper comes in uneven bursts while Studio is
// busy (measured: a few seconds at a time running slow, then catching up). So:
//  - wait for 250 ms of sound before starting (a real cushion),
//  - keep the catch-up data instead of throwing it away (only trim if over 1.5 s),
//  - and when trimming, keep 600 ms so the next slow patch is covered too.
// Music being a fraction of a second behind the video isn't noticeable; gaps are.
const RATE = 48000 * 2;
const START = RATE * 0.25, MAX = RATE * 1.5, KEEP = RATE * 0.6;
class AppAudioPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(RATE * 3); // 3 s ring (stereo samples)
    this.r = 0; this.w = 0; this.n = 0; this.playing = false; this.gain = 0;
    // Studio hands us a direct port from the capture helper ({ feed: MessagePort }),
    // so audio data arrives here on the audio thread, never via the busy page thread.
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d && d.feed) { const p = d.feed; p.onmessage = (m) => this.push(m.data); if (p.start) p.start(); return; }
      this.push(d);
    };
  }
  push(d) {
    if (!d || !d.byteLength) return;
    if (!(d instanceof Float32Array)) { // raw bytes from the helper
      const bytes = d.byteLength - (d.byteLength % 4);
      d = d.byteOffset % 4 === 0 ? new Float32Array(d.buffer, d.byteOffset, bytes / 4) : new Float32Array(d.buffer.slice(d.byteOffset, d.byteOffset + bytes));
    }
    const L = this.buf.length;
    for (let i = 0; i < d.length; i++) { this.buf[this.w] = d[i]; this.w = (this.w + 1) % L; }
    this.n = Math.min(L, this.n + d.length);
    if (this.n > MAX) { const drop = (this.n - KEEP) & ~1; this.r = (this.r + drop) % L; this.n -= drop; }
  }
  process(_inputs, outputs) {
    const out = outputs[0], left = out[0], right = out[1] || out[0], L = this.buf.length;
    if (!this.playing && this.n >= START) this.playing = true;
    for (let f = 0; f < left.length; f++) {
      let a = 0, b = 0;
      if (this.playing && this.n >= 2) {
        a = this.buf[this.r]; b = this.buf[(this.r + 1) % L]; this.r = (this.r + 2) % L; this.n -= 2;
        this.gain = Math.min(1, this.gain + 0.005); // quick fade-in after a refill
      } else {
        if (this.playing) this.playing = false; // ran dry: refill before playing again
        this.gain = 0;
      }
      left[f] = a * this.gain; right[f] = b * this.gain;
    }
    return true;
  }
}
registerProcessor('ob-app-audio', AppAudioPlayer);
