import { AUDIO_DELAY_SEC, MAX_AUDIO_DELAY_SEC } from "./config.js";

export function connectAudioGraph({
  audioCtx, mediaSource, workletNode,
  delaySec = AUDIO_DELAY_SEC, maxDelaySec = MAX_AUDIO_DELAY_SEC,
}) {
  const delayNode = audioCtx.createDelay(maxDelaySec);
  delayNode.delayTime.value = delaySec;
  delayNode.channelCount = 2;
  delayNode.channelCountMode = "explicit";
  delayNode.channelInterpretation = "speakers";
  mediaSource.connect(delayNode);
  delayNode.connect(audioCtx.destination);

  // Recognition needs the original stream before the playback buffer.
  mediaSource.connect(workletNode);
  return { delayNode };
}
