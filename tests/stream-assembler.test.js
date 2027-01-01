import test from "node:test";
import assert from "node:assert/strict";
import { StreamAssembler } from "../extension/src/lib/stream-assembler.js";

test("incremental and cumulative streams stay isolated by response", () => {
  const s = new StreamAssembler();
  assert.equal(s.delta("a", "今").text, "今");
  assert.equal(s.delta("b", "再").text, "再");
  assert.equal(s.delta("a", "天").text, "今天");
  assert.equal(s.delta("a", "今天好").text, "今天好");
  assert.equal(s.delta("a", "今天好"), undefined);
  assert.deepEqual(s.done("b", "再见"), { responseId: "b", text: "再见", isFinal: true });
  assert.equal(s.done("a").text, "今天好");
});

test("blank events and duplicate or late completions cannot create rows", () => {
  const s = new StreamAssembler();
  assert.equal(s.delta("a", "  \n"), undefined);
  assert.equal(s.done("a", " "), undefined);
  s.delta("a", "哈");
  assert.equal(s.delta("a", "哈").text, "哈哈");
  assert.equal(s.done("a", "哈哈！").text, "哈哈！");
  assert.equal(s.done("a", "哈哈！"), undefined);
  assert.equal(s.delta("a", "！"), undefined);
  s.reset();
  assert.equal(s.delta("a", "新").text, "新");
});
