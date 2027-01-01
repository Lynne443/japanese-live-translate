import { MODEL, FRAME_MS, MAX_QUEUE_MS, buildSessionUpdatePayload } from "./config.js";
import { StreamAssembler } from "./stream-assembler.js";

const ENDPOINT = `wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=${MODEL}`;
const MAX_FRAMES = MAX_QUEUE_MS / FRAME_MS;

function serviceErrorMessage({ code, message }) {
  if (/^DataInspectionFailed$/i.test(code) || /inappropriate content/i.test(message)) {
    return "当前句已被服务商内容安全过滤";
  }
  return [code, message].filter(Boolean).join(" · ") || "翻译服务错误";
}

function finalText(event) {
  return event.text || event.transcript || event.response?.output
    ?.flatMap(item => item.content ?? [])
    .map(part => part.text || part.transcript || "").join("");
}

export class LiveTranslateClient {
  constructor({ onZh = () => {}, onError = () => {}, onStatus = () => {} } = {}) {
    this.onZh = onZh;
    this.onError = onError;
    this.onStatus = onStatus;
    this.assembler = new StreamAssembler();
    this.closed = false;
    this.ready = false;
    this.queue = [];
    this.retryDelay = 200;
  }

  connect() {
    if (this.closed || this.ws || this.retryTimer != null) return;
    let ws;
    try {
      ws = new WebSocket(ENDPOINT);
    } catch (error) {
      this.onError(error);
      this.reconnect();
      return;
    }
    this.ws = ws;
    this.phase = "creating";
    this.handshakeTimer = setTimeout(() => {
      this.onError(new Error("等待翻译会话超时"));
      this.reconnect();
    }, 10000);

    ws.onmessage = ({ data }) => {
      if (ws !== this.ws || typeof data !== "string") return;
      try {
        this.receive(JSON.parse(data));
      } catch (error) {
        this.onError(error);
      }
    };
    ws.onerror = () => {
      if (ws === this.ws) this.onError(new Error("无法连接翻译服务"));
    };
    ws.onclose = () => {
      if (ws === this.ws) this.reconnect();
    };
  }

  send(payload) {
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (error) {
      this.onError(error);
      this.reconnect();
      return false;
    }
  }

  receive(event) {
    const { type } = event;
    if (type === "error" || (!type && event.code != null && event.message)) {
      this.onError(new Error(serviceErrorMessage(event.error ?? event)));
      // An explicit rejection must never become a successful timeout fallback.
      if (!this.ready) this.reconnect();
      return;
    }
    if (type === "session.created" && this.phase === "creating") {
      clearTimeout(this.handshakeTimer);
      this.phase = "updating";
      if (this.send(buildSessionUpdatePayload())) {
        this.handshakeTimer = setTimeout(() => this.markReady(), 2000);
      }
      return;
    }
    if (type === "session.updated") {
      this.markReady();
      return;
    }

    const id = event.response_id ?? event.response?.id ?? event.item_id;
    if (id == null) return;
    let line;
    if (type === "response.text.delta" || type === "response.audio_transcript.delta") {
      line = this.assembler.delta(id, event.delta);
    } else if (type === "response.text.done" || type === "response.audio_transcript.done" ||
               type === "response.done") {
      line = this.assembler.done(id, finalText(event));
    }
    if (line) this.onZh(line);
  }

  markReady() {
    if (this.phase !== "updating") return;
    clearTimeout(this.handshakeTimer);
    this.phase = "ready";
    this.ready = true;
    this.retryDelay = 200;
    this.onStatus("翻译中");
    this.flush();
  }

  sendPcm(buffer) {
    if (this.closed) return;
    this.queue.push(buffer);
    if (this.queue.length > MAX_FRAMES) this.queue.shift();
    this.flush();
  }

  flush() {
    if (!this.ready || this.ws?.readyState !== WebSocket.OPEN) return;
    while (this.queue.length && (this.ws.bufferedAmount ?? 0) < 64000) {
      const audio = btoa(String.fromCharCode(...new Uint8Array(this.queue[0])));
      if (!this.send({ type: "input_audio_buffer.append", audio })) return;
      this.queue.shift();
    }
    if (this.queue.length && this.drainTimer == null) {
      this.drainTimer = setTimeout(() => {
        this.drainTimer = null;
        this.flush();
      }, 50);
    }
  }

  disconnect() {
    clearTimeout(this.handshakeTimer);
    clearTimeout(this.drainTimer);
    this.drainTimer = null;
    this.ready = false;
    this.phase = null;
    this.assembler.reset();
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch {}
  }

  reconnect() {
    if (this.closed || this.retryTimer != null) return;
    this.disconnect();
    this.onStatus("重连中");
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 3000);
  }

  finish() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.queue.length = 0;
    if (this.ws?.readyState === WebSocket.OPEN) this.send({ type: "session.finish" });
    this.disconnect();
  }
}
