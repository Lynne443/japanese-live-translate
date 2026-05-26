// qwen3-livetranslate-flash-realtime WebSocket client.
// End-to-end: feeds 16k mono PCM16 in, receives both Japanese transcription
// and Chinese translation streams in one connection.
//
// Wire protocol is OpenAI-Realtime style under DashScope:
//   wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=...
//   client -> session.update          (configure ja->zh, server VAD, transcription)
//   client -> input_audio_buffer.append (base64 pcm16, mono, 16kHz)
//   server -> conversation.item.input_audio_transcription.delta/completed   (ja text)
//   server -> response.audio_transcript.delta/done                          (zh text)
//
// Authorization header is injected by declarativeNetRequest in the service worker,
// same as v1 (see test-livetranslate.mjs which talks to the same endpoint).

const MODEL = "qwen3-livetranslate-flash-realtime";
const ENDPOINT = `wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=${MODEL}`;

function evId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return "event_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// PCM16 ArrayBuffer -> base64 (chunked, since btoa on large strings is slow).
function pcmToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export class LiveTranslateClient {
  constructor({
    onJa,           // ({ text, isFinal, itemId }) => void
    onZh,           // ({ text, isFinal, responseId }) => void
    onError,
    onDebug,
    sourceLanguage = "ja",
    targetLanguage = "zh",
  } = {}) {
    this.onJa = onJa || (() => {});
    this.onZh = onZh || (() => {});
    this.onError = onError || (() => {});
    this.onDebug = onDebug || (() => {});
    this.sourceLanguage = sourceLanguage;
    this.targetLanguage = targetLanguage;

    this.ws = null;
    this.ready = false;            // session.updated received
    this.queue = [];               // base64 strings buffered until session is ready
    this.closed = false;           // user requested teardown
    this.reconnecting = false;
    this.reconnectAttempt = 0;
  }

  async connect() {
    return this._connectOnce();
  }

  _sessionUpdate() {
    return JSON.stringify({
      event_id: evId(),
      type: "session.update",
      session: {
        modalities: ["text"],
        input_audio_format: "pcm16",
        input_audio_transcription: {
          model: MODEL,
          language: this.sourceLanguage,
        },
        turn_detection: {
          type: "semantic_vad",
          eagerness: "low",
        },
        translation: { language: this.targetLanguage },
        sample_rate: 16000,
      },
    });
  }

  async _connectOnce() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(ENDPOINT);
      this.ws = ws;
      const settled = { v: false };
      const settle = (fn, arg) => { if (!settled.v) { settled.v = true; fn(arg); } };

      ws.onopen = () => {
        try { ws.send(this._sessionUpdate()); } catch {}
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") return;
        let obj;
        try { obj = JSON.parse(ev.data); } catch { return; }
        const t = obj?.type;
        try { console.log("[livetranslate]", t, JSON.stringify(obj).slice(0, 300)); } catch {}
        this.onDebug(t, obj);

        if (t === "session.updated" || t === "session.created") {
          if (!this.ready) {
            this.ready = true;
            this.reconnectAttempt = 0;
            for (const b64 of this.queue) {
              try { ws.send(JSON.stringify({ event_id: evId(), type: "input_audio_buffer.append", audio: b64 })); } catch {}
            }
            this.queue.length = 0;
            settle(resolve);
          }
        } else if (t === "conversation.item.input_audio_transcription.delta") {
          const text = obj?.delta || obj?.transcript || "";
          if (text) this.onJa({ text, isFinal: false, itemId: obj?.item_id });
        } else if (t === "conversation.item.input_audio_transcription.completed") {
          const text = obj?.transcript || obj?.delta || "";
          if (text) this.onJa({ text, isFinal: true, itemId: obj?.item_id });
        } else if (
          t === "response.audio_transcript.delta" ||
          t === "response.text.delta" ||
          t === "response.translation.delta"
        ) {
          const text = obj?.delta || "";
          if (text) this.onZh({ text, isFinal: false, responseId: obj?.response_id });
        } else if (
          t === "response.audio_transcript.done" ||
          t === "response.text.done" ||
          t === "response.translation.done"
        ) {
          const text = obj?.transcript || obj?.text || obj?.translation || "";
          if (text) this.onZh({ text, isFinal: true, responseId: obj?.response_id });
        } else if (t === "response.output_item.added" || t === "response.content_part.added") {
          // ignore — frame events
        } else if (t === "error") {
          const err = new Error(`livetranslate ${obj?.error?.code}: ${obj?.error?.message}`);
          this.onError(err);
          settle(reject, err);
        }
      };

      ws.onerror = () => {
        settle(reject, new Error("ws error"));
      };
      ws.onclose = () => {
        this.ready = false;
        this.ws = null;
        if (!this.closed) this._scheduleReconnect();
      };
    });
  }

  _scheduleReconnect() {
    if (this.closed || this.reconnecting) return;
    this.reconnecting = true;
    const delay = Math.min(2000, 200 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt++;
    setTimeout(async () => {
      this.reconnecting = false;
      if (this.closed) return;
      try { await this._connectOnce(); } catch {}
    }, delay);
  }

  // Accepts ArrayBuffer of PCM16 samples (mono, 16kHz).
  sendPcm(buffer) {
    if (this.closed) return;
    const b64 = pcmToBase64(buffer);
    if (!this.ready || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (this.queue.length < 100) this.queue.push(b64);
      return;
    }
    try {
      this.ws.send(JSON.stringify({
        event_id: evId(),
        type: "input_audio_buffer.append",
        audio: b64,
      }));
    } catch {}
  }

  finish() {
    this.closed = true;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ event_id: evId(), type: "session.finish" }));
      } catch {}
    }
    try { this.ws?.close(); } catch {}
    this.ws = null;
  }
}
