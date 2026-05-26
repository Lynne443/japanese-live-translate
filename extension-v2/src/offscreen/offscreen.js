// v2 offscreen orchestrator. Single WS stream produces both Japanese transcription
// and Chinese translation via qwen3-livetranslate-flash-realtime — no separate
// translator step.
//
// Lifecycle:
//   service-worker -> { type: "offscreen.start", streamId } -> open tab stream,
//   pipe audio to speakers, downsample to 16k mono PCM16 in a worklet,
//   feed livetranslate, post both ja and zh subtitle messages back.

import { LiveTranslateClient } from "../lib/livetranslate-client.js";

let audioCtx = null;
let stream = null;
let workletNode = null;
let mediaSource = null;
let client = null;
let pcmFrames = 0;
let asrEvents = 0;
let lastJaPreview = "";
let heartbeatTimer = null;

// Map livetranslate response_id (string) to a stable numeric id so the
// content script can key partials the same way it does for v1.
const responseIds = new Map();
let nextId = 0;
function idFor(responseId) {
  if (!responseId) return ++nextId;
  let n = responseIds.get(responseId);
  if (n == null) { n = ++nextId; responseIds.set(responseId, n); }
  return n;
}

function postSubtitle(payload) {
  chrome.runtime.sendMessage({ type: "subtitle", ...payload }).catch(() => {});
}

async function start({ streamId }) {
  if (audioCtx) await stop();

  stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    },
    video: false,
  });

  audioCtx = new AudioContext();
  await audioCtx.audioWorklet.addModule(chrome.runtime.getURL("src/offscreen/audio-worklet.js"));

  mediaSource = audioCtx.createMediaStreamSource(stream);
  mediaSource.connect(audioCtx.destination);

  workletNode = new AudioWorkletNode(audioCtx, "pcm-downsampler", {
    processorOptions: { targetRate: 16000, frameMs: 100 },
  });
  mediaSource.connect(workletNode);

  client = new LiveTranslateClient({
    onJa: ({ text, isFinal }) => {
      if (!text) return;
      lastJaPreview = text;
      postSubtitle({ kind: "ja", text, isFinal });
    },
    onZh: ({ text, isFinal, responseId }) => {
      if (!text) return;
      const id = idFor(responseId);
      postSubtitle({ kind: "zh", text, isFinal, id });
    },
    onError: (e) => postSubtitle({ kind: "error", text: "翻译错误: " + e.message }),
    onDebug: () => { asrEvents++; },
  });

  workletNode.port.onmessage = (ev) => {
    pcmFrames++;
    client?.sendPcm(ev.data);
  };

  await client.connect();

  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    postSubtitle({
      kind: "status",
      text: `音频 ${pcmFrames}帧 / 模型 ${asrEvents}事件 / 最近: ${lastJaPreview.slice(0, 20)}`,
    });
  }, 1000);

  postSubtitle({ kind: "status", text: "已开始 (v2 端到端) — 等待音频..." });
}

async function stop() {
  try { clearInterval(heartbeatTimer); } catch {}
  heartbeatTimer = null;
  try { client?.finish(); } catch {}
  try { workletNode?.disconnect(); } catch {}
  try { mediaSource?.disconnect(); } catch {}
  try { stream?.getTracks().forEach((t) => t.stop()); } catch {}
  try { await audioCtx?.close(); } catch {}
  audioCtx = null;
  stream = null;
  workletNode = null;
  mediaSource = null;
  client = null;
  pcmFrames = 0;
  asrEvents = 0;
  lastJaPreview = "";
  responseIds.clear();
  nextId = 0;
  postSubtitle({ kind: "status", text: "已停止" });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "offscreen.start") { await start(msg); sendResponse({ ok: true }); }
      else if (msg.type === "offscreen.stop") { await stop(); sendResponse({ ok: true }); }
    } catch (e) {
      postSubtitle({ kind: "error", text: String(e?.message || e) });
      sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();
  return true;
});
