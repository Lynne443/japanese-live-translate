import test from "node:test";
import assert from "node:assert/strict";
import { RevealEngine } from "../extension/src/lib/reveal-engine.js";

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen = [];
  const engine = new RevealEngine((id, text) => seen.push([id, text]));
  return { engine, seen, tick: ms => t.mock.timers.tick(ms) };
}

test("first code point is synchronous, idle queues restart immediately", t => {
  const { engine, seen, tick } = setup(t);
  engine.push(1, "🌙你好");
  assert.deepEqual(seen, [[1, "🌙"]]);
  tick(27);
  assert.equal(seen.length, 1);
  tick(1);
  assert.equal(seen.at(-1)[1], "🌙你");
  tick(28);
  engine.push(1, "🌙你好呀");
  assert.equal(seen.at(-1)[1], "🌙你好呀");
});

for (const [pending, delay] of [[8, 28], [9, 16], [18, 16], [19, 10]]) {
  test(`${pending} pending characters use ${delay} ms spacing`, t => {
    const { engine, seen, tick } = setup(t);
    engine.push(1, "字".repeat(pending + 1));
    tick(delay - 1);
    assert.equal(seen.length, 1);
    tick(1);
    assert.deepEqual(seen.at(-1), [1, "字字"]);
  });
}

test("snapshots do not replay characters and a new line flushes the old one", t => {
  const { engine, seen, tick } = setup(t);
  engine.push("a", "开始");
  engine.push("a", "开始了");
  engine.push("b", "你好");
  assert.deepEqual(seen, [["a", "开"], ["a", "开始了"], ["b", "你"]]);
  tick(28);
  assert.deepEqual(seen.at(-1), ["b", "你好"]);
});

test("reset cancels pending output, destroy also rejects future input", t => {
  const { engine, seen, tick } = setup(t);
  engine.push(1, "旧行");
  engine.reset();
  tick(100);
  engine.push(2, "新行");
  engine.destroy();
  engine.push(3, "忽略");
  tick(100);
  assert.deepEqual(seen, [[1, "旧"], [2, "新"]]);
});
