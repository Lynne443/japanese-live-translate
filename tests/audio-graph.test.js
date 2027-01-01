import test from "node:test";
import assert from "node:assert/strict";
import { connectAudioGraph } from "../extension/src/lib/audio-graph.js";

function buildGraph(options) {
  const connections = [];
  const delays = [];
  const node = name => ({
    name,
    connect(target) { connections.push([name, target.name]); },
  });
  const audioCtx = {
    destination: node("destination"),
    createDelay(maxDelaySec) {
      const delay = { ...node("delay"), maxDelaySec, delayTime: {} };
      delays.push(delay);
      return delay;
    },
  };
  const { delayNode } = connectAudioGraph({
    audioCtx, mediaSource: node("source"), workletNode: node("worklet"), ...options,
  });
  assert.equal(delays.length, 1);
  assert.equal(delayNode, delays[0]);
  return { delayNode, connections };
}

test("only stereo playback is delayed and recognition taps the source directly", () => {
  const { delayNode, connections } = buildGraph();
  assert.equal(delayNode.maxDelaySec, 3);
  assert.equal(delayNode.delayTime.value, 1.8);
  assert.equal(delayNode.channelCount, 2);
  assert.equal(delayNode.channelCountMode, "explicit");
  assert.equal(delayNode.channelInterpretation, "speakers");
  assert.deepEqual(connections.sort(), [
    ["delay", "destination"],
    ["source", "delay"],
    ["source", "worklet"],
  ]);
});

test("explicit delay and capacity override the defaults independently", () => {
  const { delayNode } = buildGraph({ delaySec: 0, maxDelaySec: 2 });
  assert.equal(delayNode.delayTime.value, 0);
  assert.equal(delayNode.maxDelaySec, 2);
});
