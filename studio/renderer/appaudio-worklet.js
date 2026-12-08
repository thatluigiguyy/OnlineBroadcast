// Plays one app's captured sound (interleaved float32 stereo, 48 kHz) into Studio's mixer.
// Jitter buffer: waits for ~120 ms of sound before starting, so short delays in delivery
// (Studio busy drawing, the game hogging the PC) don't cause stutters. If more than
// ~400 ms piles up it skips ahead to ~180 ms, so the sound never drifts behind the video.
// When it runs dry it fades out instead of clicking, then refills before playing again.
const RATE = 48000 * 2;
const START = RATE * 0.12, MAX = RATE * 0.4, KEEP = RATE * 0.18;
class AppAudioPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(RATE * 2); // 2 s ring (stereo samples)
    this.r = 0; this.w = 0; this.n = 0; this.playing = false; this.gain = 0;
    this.port.onmessage = (e) => {
      const d = e.data, L = this.buf.length;
      for (let i = 0; i < d.length; i++) { this.buf[this.w] = d[i]; this.w = (this.w + 1) % L; }
      this.n = Math.min(L, this.n + d.length);
      if (this.n > MAX) { const drop = (this.n - KEEP) & ~1; this.r = (this.r + drop) % L; this.n -= drop; }
    };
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
