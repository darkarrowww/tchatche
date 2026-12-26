/* Micro → paquets de 512 échantillons à 16 kHz. */
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Float32Array(512); this.i = 0; }
  process([input]) {
    const ch = input[0];
    if (!ch) return true;
    for (const x of ch) {
      this.sum += x; this.n++; this.pos++;
      if (this.pos >= this.step) {
        this.pos -= this.step;
        this.out[this.i++] = this.sum / this.n; this.sum = 0; this.n = 0;
        if (this.i === 512) { this.port.postMessage(this.out, [this.out.buffer]); this.out = new Float32Array(512); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
