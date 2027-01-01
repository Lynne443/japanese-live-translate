import { mixBinauralSafe } from "../lib/audio-dsp.js";
import { FRAME_MS, SAMPLE_RATE } from "../lib/config.js";

const OUTPUT_SIZE = SAMPLE_RATE * FRAME_MS / 1000;

class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frameSize = sampleRate * FRAME_MS / 1000;
    this.channels = [0, 1].map(() => new Float32Array(Math.ceil(this.frameSize)));
    this.offset = 0;
    this.remainder = 0;
    this.size = Math.floor(this.frameSize);
  }

  process([[left, right = left]]) {
    if (!left) return true;
    // Split a render quantum at the native frame boundary. Never round per quantum.
    for (let start = 0; start < left.length;) {
      const end = Math.min(left.length, start + this.size - this.offset);
      this.channels[0].set(left.subarray(start, end), this.offset);
      this.channels[1].set(right.subarray(start, end), this.offset);
      this.offset += end - start;
      start = end;
      if (this.offset === this.size) {
        this.emitFrame();
        this.offset = 0;
        this.remainder += this.frameSize - this.size;
        this.size = Math.floor(this.frameSize + this.remainder);
      }
    }
    return true;
  }

  emitFrame() {
    const frame = this.channels.map(channel => channel.subarray(0, this.size));
    const { mono, state } = mixBinauralSafe(frame, this.mixState);
    this.mixState = state;
    const pcm = new Int16Array(OUTPUT_SIZE);
    for (let i = 0; i < pcm.length; i++) {
      const position = i * mono.length / pcm.length;
      const j = Math.floor(position);
      const next = mono[Math.min(j + 1, mono.length - 1)];
      const s = mono[j] + (next - mono[j]) * (position - j);
      pcm[i] = Math.round(s * (s < 0 ? 32768 : 32767));
    }
    this.port.postMessage(pcm.buffer, [pcm.buffer]);
  }
}

registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
