import test from "node:test";
import assert from "node:assert/strict";
import { LiveTranslateClient } from "../extension/src/lib/live-translate-client.js";
import { MODEL, buildSessionUpdatePayload } from "../extension/src/lib/config.js";

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets = [], errors = [], lines = [], statuses = [];
  const original = globalThis.WebSocket;
  globalThis.WebSocket = class {
    static OPEN = 1;
    sent = [];
    readyState = 0;
    constructor(url) {
      this.url = url;
      sockets.push(this);
    }
    open() { this.readyState = 1; this.onopen?.(); }
    send(body) { this.sent.push(JSON.parse(body)); }
    emit(type, fields = {}) { this.onmessage({ data: JSON.stringify({ type, ...fields }) }); }
    close() { this.readyState = 3; this.onclose(); }
  };
  const client = new LiveTranslateClient({
    onZh: line => lines.push(line),
    onError: error => errors.push(error.message),
    onStatus: status => statuses.push(status),
  });
  t.after(() => {
    client.finish();
    globalThis.WebSocket = original;
    for (const socket of sockets) {
      assert.ok(socket.sent.every(event => event.type !== "input_audio_buffer.commit"));
    }
  });
  client.connect();
  const ws = sockets[0];
  ws.open();
  const tick = ms => t.mock.timers.tick(ms);
  return { client, ws, sockets, errors, lines, statuses, tick };
}

function ready(ws) {
  ws.emit("session.created");
  ws.emit("session.updated");
}

const pcm = i => Uint8Array.of(i, 0).buffer;
const frames = ws => ws.sent.filter(e => e.audio).map(e => atob(e.audio).charCodeAt(0));

test("session.created gates configuration, session.updated gates audio and finish closes", t => {
  const { client, ws, sockets, tick } = setup(t);
  assert.equal(ws.url, "wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=" + MODEL);
  client.sendPcm(pcm(1));
  ws.emit("session.updated");
  tick(2000);
  assert.deepEqual(ws.sent, []);
  ws.emit("session.created");
  ws.emit("session.created");
  assert.deepEqual(ws.sent, [buildSessionUpdatePayload()]);
  client.sendPcm(pcm(2));
  assert.equal(ws.sent.length, 1);
  ws.emit("session.updated");
  client.sendPcm(pcm(3));
  assert.deepEqual(frames(ws), [1, 2, 3]);
  client.finish();
  client.sendPcm(pcm(4));
  tick(20000);
  assert.equal(ws.sent.at(-1).type, "session.finish");
  assert.equal(ws.readyState, 3);
  assert.equal(client.closed, true);
  assert.equal(sockets.length, 1);
});

test("fallback waits 2000ms after update, then flushes once", t => {
  const { client, ws, tick } = setup(t);
  client.sendPcm(pcm(4));
  ws.emit("session.created");
  tick(1999);
  assert.equal(client.ready, false);
  tick(1);
  assert.equal(client.ready, true);
  ws.emit("session.updated");
  assert.deepEqual(frames(ws), [4]);
});

test("text, transcript and response.done finalize once and ignore silence", t => {
  const { lines, ws } = setup(t);
  ready(ws);
  ws.emit("response.text.delta", { response_id: "a", delta: " " });
  ws.emit("response.text.done", { response_id: "a", text: "" });
  ws.emit("response.text.delta", { response_id: "b", delta: "早" });
  ws.emit("response.text.delta", { response_id: "b", delta: "安" });
  ws.emit("response.text.done", { response_id: "b", text: "早安！" });
  ws.emit("response.done", { response: { id: "b" } });
  ws.emit("response.audio_transcript.delta", { response_id: "c", delta: "晚" });
  ws.emit("response.audio_transcript.done", { response_id: "c", transcript: "晚安" });
  ws.emit("response.done", { response: { id: "d", output: [{ content: [{ text: "好" }] }] } });
  ws.emit("response.text.delta", { response_id: "e", delta: "好梦" });
  ws.emit("response.done", { response: { id: "e" } });
  assert.deepEqual(lines.map(line => [line.responseId, line.text, line.isFinal]), [
    ["b", "早", false], ["b", "早安", false], ["b", "早安！", true],
    ["c", "晚", false], ["c", "晚安", true], ["d", "好", true],
    ["e", "好梦", false], ["e", "好梦", true],
  ]);
});

test("typed and untyped errors are readable, rejected handshake never sends audio", t => {
  const { client, ws, tick, errors } = setup(t);
  ws.emit("session.created");
  client.sendPcm(pcm(0));
  ws.emit(undefined, { code: "Denied", message: "无权限" });
  tick(2000);
  assert.deepEqual(frames(ws), []);
  assert.equal(client.ready, false);
  assert.match(errors[0], /Denied.*无权限/);
  const second = client.ws;
  second.open();
  ready(second);
  second.emit("error", { error: { code: "BadRequest", message: "请求错误" } });
  assert.match(errors[1], /BadRequest.*请求错误/);
});

test("DataInspectionFailed is case-insensitive and the next subtitle still arrives", t => {
  const { ws, errors, lines } = setup(t);
  ready(ws);
  ws.emit("error", { error: { code: "DataInspectionFailed" } });
  ws.emit("error", { error: { code: "datainspectionfailed", message: "Rejected" } });
  assert.deepEqual(errors, ["当前句已被服务商内容安全过滤", "当前句已被服务商内容安全过滤"]);
  ws.emit("response.text.delta", { response_id: "next", delta: "早" });
  assert.deepEqual(lines.map(line => line.text), ["早"]);
});

test("inappropriate content anywhere in an untyped message maps to the same notice", t => {
  const { ws, errors } = setup(t);
  ready(ws);
  ws.emit(undefined, { code: "BadRequest", message: "Input contains Inappropriate CONTENT." });
  assert.deepEqual(errors, ["当前句已被服务商内容安全过滤"]);
});

test("other errors keep the original code, message and fallback", t => {
  const { ws, errors } = setup(t);
  ready(ws);
  ws.emit("error", { error: { code: "DataInspectionFailedExtra", message: "请求错误" } });
  ws.emit("error", { message: "无权限" });
  ws.emit("error", { error: {} });
  assert.deepEqual(errors, ["DataInspectionFailedExtra · 请求错误", "无权限", "翻译服务错误"]);
});

test("handshake and socket backpressure both retain only the newest 20 frames", t => {
  const { client, ws, tick } = setup(t);
  for (let i = 0; i < 25; i++) client.sendPcm(pcm(i));
  assert.equal(client.queue.length, 20);
  ws.bufferedAmount = 64000;
  ready(ws);
  for (let i = 25; i < 30; i++) client.sendPcm(pcm(i));
  assert.deepEqual(frames(ws), []);
  ws.bufferedAmount = 63999;
  tick(50);
  assert.deepEqual(frames(ws), Array.from({ length: 20 }, (_, i) => i + 10));
  assert.equal(client.queue.length, 0);
});

test("disconnect resets partials, ignores stale events, retries to 3000ms and stops cleanly", t => {
  const { client, ws, sockets, statuses, tick, lines } = setup(t);
  ready(ws);
  ws.emit("response.text.delta", { response_id: "a", delta: "旧" });
  for (const delay of [200, 400, 800, 1600, 3000, 3000]) {
    const count = sockets.length;
    sockets.at(-1).close();
    tick(delay - 1);
    assert.equal(sockets.length, count);
    tick(1);
    assert.equal(sockets.length, count + 1);
  }
  client.sendPcm(pcm(5));
  const last = sockets.at(-1);
  last.open();
  ready(last);
  ws.emit("response.text.delta", { response_id: "a", delta: "迟" });
  last.emit("response.text.delta", { response_id: "a", delta: "新" });
  assert.deepEqual(lines.map(l => l.text), ["旧", "新"]);
  assert.deepEqual(frames(last), [5]);
  assert.deepEqual(statuses.slice(-2), ["重连中", "翻译中"]);
  last.close();
  client.finish();
  tick(10000);
  assert.equal(sockets.length, 7);
});
