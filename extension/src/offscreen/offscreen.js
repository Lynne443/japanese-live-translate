import { connectAudioGraph } from "../lib/audio-graph.js";
import { LiveTranslateClient } from "../lib/live-translate-client.js";

let audioCtx, stream, client, workletNode;

async function start({ streamId, captureId }) {
  const post = payload => chrome.runtime.sendMessage({
    type: "subtitle", captureId, ...payload,
  }).catch(() => {});

  stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false,
  });
  stream.getAudioTracks()[0].onended = () => {
    chrome.runtime.sendMessage({ type: "stop", captureId }).catch(() => {});
  };

  audioCtx = new AudioContext();
  const mediaSource = audioCtx.createMediaStreamSource(stream);

  await audioCtx.audioWorklet.addModule(chrome.runtime.getURL("src/offscreen/audio-worklet.js"));
  workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor", { numberOfOutputs: 0 });
  client = new LiveTranslateClient({
    onZh: ({ responseId, text, isFinal }) => post({ kind: "zh", id: responseId, text, isFinal }),
    onStatus: text => post({ kind: "status", text }),
    onError: error => post({ kind: "error", text: error.message }),
  });
  workletNode.port.onmessage = event => client.sendPcm(event.data);
  connectAudioGraph({ audioCtx, mediaSource, workletNode });
  await audioCtx.resume();
  client.connect();
}

async function stop() {
  if (workletNode) workletNode.port.onmessage = null;
  client?.finish();
  stream?.getTracks().forEach(track => track.stop());
  await audioCtx?.close();
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== "offscreen.start" && message.type !== "offscreen.stop") return;
  const operation = message.type === "offscreen.start" ? start(message) : stop();
  operation.then(
    () => respond({ ok: true }),
    error => respond({ ok: false, error: error.message }),
  );
  return true;
});
