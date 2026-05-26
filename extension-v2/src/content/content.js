// Content script. Injects a draggable subtitle overlay (Shadow DOM) that can be
// "popped out" into a Document Picture-in-Picture window so it stays on top across
// every other window and tab.
//
// Subtitle messages arrive from the offscreen doc as { type:"subtitle", kind, text, isFinal, id }.
// kind ∈ { ja, zh, error, status }.
// When `kind === "zh"` and isFinal is true, the (ja, zh) pair is committed as a new line.

(function () {
  if (window.__jltSubtitleInstalled) return;
  window.__jltSubtitleInstalled = true;

  const MAX_LINES = 3;

  function safeSend(msg) {
    try {
      if (!chrome.runtime?.id) return;
      const p = chrome.runtime.sendMessage(msg);
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {}
  }

  const host = document.createElement("div");
  host.id = "jlt-host";
  host.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;";
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: "open" });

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
      width: 100%; height: 100vh; border-radius: 0; padding: 12px 16px;
      display: flex; flex-direction: column;
    }
    .header {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11px; color: #bbb; margin-bottom: 6px; cursor: move;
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
    .box.pip .lines { flex: 1; max-height: none; }
    .seg { user-select: text; }
    .seg + .seg::before { content: " "; }
    .seg.partial { color: #f5d76e; }
    .err { color: #ff7676; font-size: 12px; }
  `;

  function buildBox(doc) {
    const style = doc.createElement("style");
    style.textContent = STYLE;
    const box = doc.createElement("div");
    box.className = "box";
    box.innerHTML = `
      <div class="header">
        <span class="status">·</span>
        <span class="actions">
          <button class="bigger" title="字号 +">A+</button>
          <button class="smaller" title="字号 −">A−</button>
          <button class="pip" title="弹出置顶窗口">📌</button>
          <button class="close" title="关闭">×</button>
        </span>
      </div>
      <div class="lines"></div>
    `;
    return { style, box };
  }

  // Two render targets: the in-page overlay, and (when popped out) the PiP window.
  // We always keep an authoritative "lines" model and re-render to whichever is active.
  const state = {
    /** @type {Array<{id:number, ja:string, zh:string, partial:boolean}>} */
    lines: [],
    activePartial: null,        // current in-flight (id, ja, zh)
    fontPx: 22,
    statusText: "·",
    pipWin: null,               // PictureInPictureWindow when popped out
    pipBox: null,
    pipStyle: null,
  };

  // In-page overlay
  const inPage = buildBox(document);
  root.appendChild(inPage.style);
  root.appendChild(inPage.box);
  inPage.box.style.display = "none";  // until first message

  function activeBox() { return state.pipBox || inPage.box; }

  function render() {
    const box = activeBox();
    if (!box) return;
    const linesEl = box.querySelector(".lines");
    const status = box.querySelector(".status");
    if (status) status.textContent = state.statusText;

    const stickToBottom =
      linesEl.scrollHeight - linesEl.scrollTop - linesEl.clientHeight < 24;

    const segs = state.lines.slice();
    if (state.activePartial) {
      const last = segs[segs.length - 1];
      if (!last || last.id !== state.activePartial.id) {
        segs.push({ ...state.activePartial });
      }
    }

    linesEl.innerHTML = "";
    segs.forEach((ln) => {
      const span = document.createElement("span");
      span.className = "seg" + (ln.partial ? " partial" : "");
      span.textContent = ln.zh || "";
      linesEl.appendChild(span);
    });
    linesEl.style.fontSize = state.fontPx + "px";

    if (stickToBottom) linesEl.scrollTop = linesEl.scrollHeight;
  }

  function bindBox(box, doc) {
    // dragging (in-page only — no need in the PiP window)
    if (!doc.pictureInPictureElement && box === inPage.box) {
      const $header = box.querySelector(".header");
      let dragging = null;
      $header.addEventListener("mousedown", (e) => {
        if (e.target.tagName === "BUTTON") return;
        const r = box.getBoundingClientRect();
        dragging = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        e.preventDefault();
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        box.style.left = e.clientX - dragging.dx + "px";
        box.style.top = e.clientY - dragging.dy + "px";
        box.style.bottom = "auto";
        box.style.transform = "none";
      });
      window.addEventListener("mouseup", () => { dragging = null; });
    }
    box.querySelector(".bigger").addEventListener("click", () => {
      state.fontPx = Math.min(56, state.fontPx + 2); render();
    });
    box.querySelector(".smaller").addEventListener("click", () => {
      state.fontPx = Math.max(12, state.fontPx - 2); render();
    });
    box.querySelector(".close").addEventListener("click", () => {
      if (state.pipWin) { try { state.pipWin.close(); } catch {} state.pipWin = null; state.pipBox = null; }
      inPage.box.style.display = "none";
      safeSend({ type: "stop" });
    });
    box.querySelector(".pip").addEventListener("click", openPip);
  }

  bindBox(inPage.box, document);

  async function openPip() {
    if (!("documentPictureInPicture" in window)) {
      state.statusText = "浏览器不支持 PiP，请用 Chrome 116+";
      render();
      return;
    }
    if (state.pipWin) { state.pipWin.focus?.(); return; }
    try {
      const pip = await documentPictureInPicture.requestWindow({ width: 560, height: 180 });
      state.pipWin = pip;
      const built = buildBox(pip.document);
      built.box.classList.add("pip");
      pip.document.head.appendChild(built.style);
      pip.document.body.style.cssText = "margin:0;background:#000;";
      pip.document.body.appendChild(built.box);
      state.pipBox = built.box;
      state.pipStyle = built.style;
      bindBox(built.box, pip.document);
      pip.addEventListener("pagehide", () => {
        state.pipWin = null;
        state.pipBox = null;
        state.pipStyle = null;
        inPage.box.style.display = "";
        render();
      });
      // hide the in-page box while the PiP window owns the display
      inPage.box.style.display = "none";
      render();
    } catch (e) {
      state.statusText = "弹出失败: " + e.message;
      render();
    }
  }

  // Subtitle ingestion. We treat the *Chinese* stream as the source of truth for
  // committing a line; the Japanese partial just decorates the freshest entry.
  let lastJa = "";
  function onMsg(msg) {
    if (!msg || msg.type !== "subtitle") return;
    if (inPage.box.style.display === "none" && !state.pipBox) inPage.box.style.display = "";

    if (msg.kind === "status") {
      state.statusText = msg.text;
    } else if (msg.kind === "error") {
      state.statusText = "⚠ " + msg.text;
    } else if (msg.kind === "ja") {
      lastJa = msg.text;
      // attach Japanese to the active partial zh line, if any
      if (state.activePartial) state.activePartial.ja = msg.text;
      // also: if there's no partial yet, show ja standalone as a "preview line"
      if (!state.activePartial && msg.isFinal) {
        // Final ja with no zh yet — placeholder
        state.activePartial = { id: -Date.now(), ja: msg.text, zh: "…", partial: true };
      }
    } else if (msg.kind === "zh") {
      const id = msg.id ?? 0;
      if (msg.isFinal) {
        state.lines.push({ id, ja: lastJa, zh: msg.text, partial: false });
        if (state.lines.length > 500) state.lines.shift();
        if (state.activePartial && state.activePartial.id === id) state.activePartial = null;
        else if (state.activePartial && state.activePartial.id < 0) state.activePartial = null;
        lastJa = "";
      } else {
        state.activePartial = { id, ja: lastJa, zh: msg.text, partial: true };
      }
    }
    render();
  }
  try {
    if (chrome.runtime?.onMessage) chrome.runtime.onMessage.addListener(onMsg);
  } catch {}
})();
