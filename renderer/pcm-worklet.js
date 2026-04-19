class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = [];
    this._frames = 0;
    this._target = Math.floor(sampleRate * 4);
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    const copy = new Float32Array(ch.length);
    copy.set(ch);
    this._buf.push(copy);
    this._frames += copy.length;

    let rms = 0;
    for (let i = 0; i < copy.length; i++) rms += copy[i] * copy[i];
    rms = Math.sqrt(rms / copy.length);
    this.port.postMessage({ type: 'level', rms });

    if (this._frames >= this._target) {
      const merged = new Float32Array(this._frames);
      let off = 0;
      for (const b of this._buf) { merged.set(b, off); off += b.length; }
      this._buf = [];
      this._frames = 0;
      let e = 0;
      for (let i = 0; i < merged.length; i++) e += merged[i] * merged[i];
      const chunkRms = Math.sqrt(e / merged.length);
      this.port.postMessage({ type: 'chunk', pcm: merged, sampleRate, chunkRms }, [merged.buffer]);
    }
    return true;
  }
}

registerProcessor('pcm-processor', PCMProcessor);
