(() => {
  if (window.__jltSubtitleInstalled) return;
  window.__jltSubtitleInstalled = true;

  let RevealEngine;
  const waiting = [];
  function onMessage(message, sender, respond) {
    if (message.type !== "subtitle") return;
    if (RevealEngine) receive(message);
    else waiting.push(message);
    respond({ ok: true });
  }
  chrome.runtime.onMessage.addListener(onMessage);

  const host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none";
  const root = host.attachShadow({ mode: "closed" });
  const STYLE = `
    .box {
      position: fixed; left: 50%; bottom: 80px; transform: translateX(-50%);
      width: min(70vw, 680px);
      background: rgba(0,0,0,0.78); color: #fff;
      padding: 10px 16px; border-radius: 10px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      box-shadow: 0 6px 20px rgba(0,0,0,0.35);
      pointer-events: auto; user-select: none;
      backdrop-filter: blur(6px);
      box-sizing: border-box;
    }
    .box.pip {
      position: static; left: auto; top: auto; transform: none;
      width: 100%; height: 100%; border-radius: 0; padding: 12px 16px;
      display: flex; flex-direction: column;
    }
    .header {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11px; color: #bbb; margin-bottom: 6px; cursor: move; touch-action: none;
    }
    .header .actions { display: flex; gap: 6px; }
    .header button {
      background: transparent; border: 1px solid #555; color: #ddd;
      border-radius: 4px; padding: 1px 8px; font-size: 11px; cursor: pointer;
    }
    .header button:hover { background: #333; }
    .lines {
      max-height: 4.8em; overflow-y: auto; overflow-x: hidden;
      scrollbar-width: thin;
      font-size: 22px; line-height: 1.5; color: #fff;
      word-break: break-word; white-space: normal;
    }
    .box.pip .lines { flex: 1; min-height: 0; max-height: none; }
    .seg { user-select: text; overflow-wrap: anywhere; }
    .status::before { content: "●"; color: #ffcf73; margin-right: 6px; }
    .status.live::before { color: #65dda6; }
    .error { color: #ffa19c; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  `;
  root.innerHTML = `
    <style>${STYLE}</style>
    <div class="box">
      <div class="header">
        <span class="status"></span>
        <span class="actions">
          <button class="bigger" title="增大字号">A+</button>
          <button class="smaller" title="减小字号">A−</button>
          <button class="pin" title="置顶窗口">📌</button>
          <button class="close" title="关闭并停止翻译">×</button>
        </span>
      </div>
      <div class="error" role="alert"></div>
      <div class="lines"></div>
    </div>`;

  const find = selector => root.querySelector(selector);
  const box = find(".box");
  const header = find(".header");
  const lines = find(".lines");
  const status = find(".status");
  const error = find(".error");
  const rows = new Map();
  let captureId, engine, pip, dragging;
  let fontSize = 22;

  function following() {
    return lines.scrollHeight - lines.scrollTop - lines.clientHeight < 24;
  }

  function updateLines(change) {
    const follow = following();
    change();
    if (follow) lines.scrollTop = lines.scrollHeight;
  }

  function render(id, text) {
    const row = rows.get(id);
    if (!row || row.node.textContent === text) return;
    updateLines(() => {
      if (!row.node.parentNode) lines.append(row.node);
      row.node.textContent = text;
    });
  }

  function setPipLayout(enabled) {
    // In PiP the static box resolves both percentages against the shadow host.
    host.style.width = host.style.height = enabled ? "100%" : "0";
    box.classList.toggle("pip", enabled);
  }

  function moveOverlay(parent, inPip) {
    const follow = following();
    const scrollTop = lines.scrollTop;
    setPipLayout(inPip);
    parent.append(host);
    lines.scrollTop = follow ? lines.scrollHeight : scrollTop;
  }

  function close() {
    captureId = null;
    engine?.destroy();
    rows.clear();
    lines.replaceChildren();
    host.remove();
    setPipLayout(false);
    pip?.close();
    pip = null;
  }

  function receive(message) {
    const { kind, id, text, isFinal } = message;
    if (kind === "start") {
      close();
      captureId = message.captureId;
      engine = new RevealEngine(render);
      status.textContent = "连接中";
      status.classList.remove("live");
      error.textContent = "";
      document.documentElement.append(host);
      return;
    }
    if (!captureId || captureId !== message.captureId) return;
    if (kind === "stop") return close();
    if (kind === "error") {
      error.textContent = text;
    } else if (kind === "status") {
      status.textContent = text;
      status.classList.toggle("live", text === "翻译中");
      if (text === "翻译中") error.textContent = "";
      if (text === "重连中") {
        engine.reset();
        for (const [key, row] of rows) {
          if (row.final) render(key, row.text);
          else row.node.remove();
        }
        rows.clear();
      }
    } else if (kind === "zh" && text.trim()) {
      error.textContent = "";
      if (!rows.has(id)) {
        const node = document.createElement("div");
        node.className = "seg";
        rows.set(id, { node });
        if (lines.childElementCount >= 500) {
          const first = lines.firstElementChild;
          first.remove();
          for (const [key, row] of rows) if (row.node === first) rows.delete(key);
        }
      }
      const row = rows.get(id);
      row.text = text;
      row.final = isFinal;
      // A late final from an earlier response must not interrupt the current line.
      if (row.node.parentNode && engine.id !== id) {
        render(id, text);
      } else if (isFinal && !text.startsWith(row.node.textContent)) {
        // An authoritative correction must not leave the old timer writing over it.
        engine.reset();
        render(id, text);
      } else {
        engine.push(id, text);
      }
    }
  }

  function resize(delta) {
    fontSize = Math.max(12, Math.min(56, fontSize + delta));
    updateLines(() => { lines.style.fontSize = fontSize + "px"; });
  }
  find(".bigger").onclick = () => resize(2);
  find(".smaller").onclick = () => resize(-2);
  find(".close").onclick = () => {
    chrome.runtime.sendMessage({ type: "stop", captureId }).catch(() => {});
    close();
  };

  header.onpointerdown = event => {
    if (pip || event.target.closest("button")) return;
    const rect = box.getBoundingClientRect();
    dragging = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    header.setPointerCapture(event.pointerId);
  };
  header.onpointermove = event => {
    if (!dragging) return;
    box.style.left = Math.max(0, Math.min(innerWidth - box.offsetWidth, event.clientX - dragging.x)) + "px";
    box.style.top = Math.max(0, Math.min(innerHeight - header.offsetHeight - 16, event.clientY - dragging.y)) + "px";
    box.style.transform = "none";
    box.style.bottom = "auto";
  };
  header.onlostpointercapture = () => { dragging = null; };

  find(".pin").onclick = async () => {
    if (pip) return pip.focus();
    const current = captureId;
    try {
      if (!window.documentPictureInPicture) throw new Error("当前页面不支持置顶窗口");
      const win = await window.documentPictureInPicture.requestWindow({ width: 560, height: 180 });
      if (current !== captureId) return win.close();
      pip = win;
      win.document.body.style.cssText = "margin:0;background:#000";
      moveOverlay(win.document.body, true);
      win.addEventListener("pagehide", () => {
        if (pip !== win || current !== captureId) return;
        pip = null;
        moveOverlay(document.documentElement, false);
      }, { once: true });
    } catch (e) {
      error.textContent = e.message;
    }
  };

  import(chrome.runtime.getURL("src/lib/reveal-engine.js")).then(module => {
    RevealEngine = module.RevealEngine;
    waiting.splice(0).forEach(receive);
  }).catch(() => {
    chrome.runtime.onMessage.removeListener(onMessage);
    window.__jltSubtitleInstalled = false;
    const failed = captureId ?? waiting.at(-1)?.captureId;
    close();
    if (failed) chrome.runtime.sendMessage({ type: "stop", captureId: failed }).catch(() => {});
  });
})();
