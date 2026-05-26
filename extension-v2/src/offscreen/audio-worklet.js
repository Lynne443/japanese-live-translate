// AudioWorklet processor that resamples float32 multi-channel input to 16 kHz mono PCM16,
// then posts ArrayBuffer chunks back to the offscreen page on a fixed cadence.
//
// Why a worklet: tabCapture gives us a MediaStream at the tab's native rate (often 48 kHz).
// paraformer wants 16 kHz mono PCM16. Doing the conversion on the audio thread keeps
// latency tight and avoids glitching the audio that's also being routed back to the speakers.

class PcmDownsampler extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    this.targetRate = (opts?.processorOptions?.targetRate) || 16000;
    this.frameMs = (opts?.processorOptions?.frameMs) || 100;
    this.targetFrameSamples = Math.round(this.targetRate * this.frameMs / 1000);
    this.acc = new Float32Array(0);
    this._reset = false;
  }

  // Linear-interpolation resampler. Sufficient for speech at 48k -> 16k.
  resample(input, srcRate) {
    if (srcRate === this.targetRate) return input;
    const ratio = srcRate / this.targetRate;
    const outLen = Math.floor(input.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const srcIdx = i * ratio;
      const i0 = Math.floor(srcIdx);
      const i1 = Math.min(i0 + 1, input.length - 1);
      const t = srcIdx - i0;
      out[i] = input[i0] * (1 - t) + input[i1] * t;
    }
    return out;
  }

  mixToMono(channels) {
    if (channels.length === 1) return channels[0];
    const len = channels[0].length;
    const out = new Float32Array(len);
    const inv = 1 / channels.length;
    for (let i = 0; i < len; i++) {
      let s = 0;
      for (let c = 0; c < channels.length; c++) s += channels[c][i];
      out[i] = s * inv;
    }
    return out;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || input[0].length === 0) return true;

    const mono = this.mixToMono(input);
    const down = this.resample(mono, sampleRate);

    // accumulate
    const merged = new Float32Array(this.acc.length + down.length);
    merged.set(this.acc, 0);
    merged.set(down, this.acc.length);

    let offset = 0;
    while (merged.length - offset >= this.targetFrameSamples) {
      const slice = merged.subarray(offset, offset + this.targetFrameSamples);
      const pcm = new Int16Array(this.targetFrameSamples);
      for (let i = 0; i < this.targetFrameSamples; i++) {
        const s = Math.max(-1, Math.min(1, slice[i]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
      offset += this.targetFrameSamples;
    }
    this.acc = merged.slice(offset);
    return true;
  }
}

registerProcessor("pcm-downsampler", PcmDownsampler);
