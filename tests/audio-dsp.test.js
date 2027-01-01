import test from "node:test";
import assert from "node:assert/strict";
import { mixBinauralSafe } from "../extension/src/lib/audio-dsp.js";

const frame = value => new Float32Array(1600).fill(value);

test("a single ear keeps its level, including after silence", () => {
  const signal = frame(0.125);
  const silence = frame(0);
  assert.deepEqual(mixBinauralSafe([signal, silence]).mono, signal);
  const { state } = mixBinauralSafe([silence, silence]);
  assert.deepEqual(mixBinauralSafe([silence, signal], state).mono, signal);
  assert.deepEqual(mixBinauralSafe([signal]).mono, signal);
});

test("RMS weights crossfade across the first 5ms without mutating state", () => {
  const { state } = mixBinauralSafe([frame(1), frame(0)]);
  const { mono } = mixBinauralSafe([frame(0), frame(1)], Object.freeze(state));
  assert.equal(mono[0], 0);
  assert.equal(mono[40], 0.5);
  assert.equal(mono[80], 1);
  assert.ok(mono.every((x, i) => !i || Math.abs(x - mono[i - 1]) < 0.013));
  assert.equal(mixBinauralSafe([frame(0.75), frame(0.25)]).mono[0], 0.625);
});

test("no gain on quiet noise and hard limits on both polarities", () => {
  assert.deepEqual(mixBinauralSafe([frame(1e-6), frame(1e-6)]).mono, frame(1e-6));
  for (const s of [-3, 3]) assert.deepEqual(mixBinauralSafe([frame(s)]).mono, frame(Math.sign(s)));
});

test("real worklet retains native block tails at 44.1/48 kHz and transfers 1600 PCM16 samples", async t => {
  let Processor;
  globalThis.AudioWorkletProcessor = class {};
  globalThis.registerProcessor = (name, cls) => {
    assert.equal(name, "pcm-capture-processor");
    Processor = cls;
  };
  t.after(() => {
    delete globalThis.AudioWorkletProcessor;
    delete globalThis.registerProcessor;
    delete globalThis.sampleRate;
  });
  await import("../extension/src/offscreen/audio-worklet.js");
  for (const rate of [44100, 48000]) {
    globalThis.sampleRate = rate;
    const worklet = new Processor();
    let count = 0;
    worklet.port = { postMessage(buffer, transfer) {
      assert.equal(transfer[0], buffer);
      const samples = new Int16Array(buffer);
      assert.equal(samples.length, 1600);
      assert.equal(samples[0], count % 2 === 0 ? -32768 : 32767);
      if (!count) assert.equal(samples[1], Math.round((-1 + rate / 16000 / 10) * 32768));
      count++;
    } };
    const signal = new Float32Array(rate * 2);
    signal.forEach((_, i) => {
      signal[i] = i < 10 ? -1 + i / 10 : Math.floor(i / (rate / 10)) % 2 ? 1 : -1;
    });
    for (let i = 0; i < signal.length; i += 128) {
      const block = signal.subarray(i, i + 128);
      worklet.process([[new Float32Array(block.length), block]]);
      assert.equal(count, Math.floor((i + block.length) / (rate / 10)));
    }
    assert.equal(count, 20);
  }
});
