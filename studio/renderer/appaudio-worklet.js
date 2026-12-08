// Plays one app's captured sound (interleaved float32 stereo, 48 kHz) into Studio's mixer.
// Keeps a small buffer: waits for ~30 ms before starting, and skips ahead if more than
// ~150 ms piles up, so the app's sound stays in sync with your video.
class AppAudioPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(48000 * 2); // 1 s ring (stereo samples)
    this.r = 0; this.w = 0; this.n = 0; this.playing = false;
    const MAX = 48000 * 2 * 0.15, KEEP = 48000 * 2 * 0.06;
    this.port.onmessage = (e) => {
      const d = e.data, L = this.buf.length;
      for (let i = 0; i < d.length; i++) { this.buf[this.w] = d[i]; this.w = (this.w + 1) % L; }
      this.n = Math.min(L, this.n + d.length);
      if (this.n > MAX) { const drop = (this.n - KEEP) & ~1; this.r = (this.r + drop) % L; this.n -= drop; }
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0], left = out[0], right = out[1] || out[0], L = this.buf.length;
    if (!this.playing) { if (this.n < 48000 * 2 * 0.03) return true; this.playing = true; }
    for (let f = 0; f < left.length; f++) {
      if (this.n >= 2) { left[f] = this.buf[this.r]; right[f] = this.buf[(this.r + 1) % L]; this.r = (this.r + 2) % L; this.n -= 2; }
      else { left[f] = 0; right[f] = 0; this.playing = false; }
    }
    return true;
  }
}
registerProcessor('ob-app-audio', AppAudioPlayer);
