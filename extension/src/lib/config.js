export const MODEL = "qwen3.8-livetranslate-flash-realtime";
export const FRAME_MS = 100;
export const SAMPLE_RATE = 16000;
export const SILENCE_DURATION_MS = 400;
export const VAD_THRESHOLD = 0.25;
export const MAX_QUEUE_MS = 2000;
export const AUDIO_DELAY_SEC = 1.8;
export const MAX_AUDIO_DELAY_SEC = 3;

export function buildSessionUpdatePayload() {
  return {
    type: "session.update",
    session: {
      input_modalities: ["audio"],
      output_modalities: ["text"],
      translation: { language: "zh" },
      audio: {
        input: {
          format: { type: "pcm", sample_rate: SAMPLE_RATE },
          turn_detection: {
            type: "speaker_detection",
            threshold: VAD_THRESHOLD,
            silence_duration_ms: SILENCE_DURATION_MS,
          },
        },
      },
    },
  };
}
