import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as config from "../extension/src/lib/config.js";

test("fixed qwen3.8 session contains only the nested input and Chinese text output", () => {
  assert.equal(config.MODEL, "qwen3.8-livetranslate-flash-realtime");
  assert.equal(config.FRAME_MS, 100);
  assert.equal(config.SAMPLE_RATE, 16000);
  assert.equal(config.SILENCE_DURATION_MS, 400);
  assert.equal(config.VAD_THRESHOLD, 0.25);
  assert.equal(config.MAX_QUEUE_MS, 2000);
  assert.equal(config.AUDIO_DELAY_SEC, 1.8);
  assert.equal(config.MAX_AUDIO_DELAY_SEC, 3);
  assert.deepEqual(config.buildSessionUpdatePayload(), {
    type: "session.update",
    session: {
      input_modalities: ["audio"],
      output_modalities: ["text"],
      translation: { language: "zh" },
      audio: { input: {
        format: { type: "pcm", sample_rate: 16000 },
        turn_detection: { type: "speaker_detection", threshold: 0.25, silence_duration_ms: 400 },
      } },
    },
  });
});

test("MV3 permissions and module resources", () => {
  const manifest = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url)));
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, "1.0.0");
  assert.equal(pkg.version, manifest.version);
  assert.equal(pkg.name, "japanese-live-translate");
  assert.ok(!("declarative_net_request" in manifest));
  assert.ok(manifest.permissions.includes("declarativeNetRequest"));
  assert.deepEqual(manifest.host_permissions, ["<all_urls>", "https://dashscope.aliyuncs.com/*"]);
  const modules = manifest.web_accessible_resources.flatMap(entry => entry.resources);
  for (const name of ["offscreen/audio-worklet", "lib/audio-dsp", "lib/reveal-engine"]) {
    assert.ok(modules.includes("src/" + name + ".js"));
  }
});
