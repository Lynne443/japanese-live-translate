const key = document.getElementById("dashscopeKey");
const status = document.getElementById("status");
const start = document.getElementById("start");
const stop = document.getElementById("stop");

function show(text, error = false) {
  status.textContent = status.title = text;
  status.classList.toggle("error", error);
}

async function run(type) {
  start.disabled = stop.disabled = true;
  try {
    if (type === "start") {
      const dashscopeKey = key.value.trim();
      if (!/^sk-[!-~]+$/.test(dashscopeKey)) throw new Error("请输入有效的 DashScope API Key");
      await chrome.storage.local.set({ dashscopeKey });
    }
    show(type === "start" ? "启动中…" : "停止中…");
    const result = await chrome.runtime.sendMessage({ type });
    if (!result?.ok) throw new Error(result?.error || "操作失败");
    show(type === "start" ? "已启动，请查看页面字幕" : "已停止");
  } catch (error) {
    show(error.message, true);
  } finally {
    start.disabled = stop.disabled = false;
  }
}

start.onclick = () => run("start");
stop.onclick = () => run("stop");
try {
  const { dashscopeKey } = await chrome.storage.local.get("dashscopeKey");
  key.value = dashscopeKey ?? "";
  const { activeTabId } = await chrome.storage.session.get("activeTabId");
  if (activeTabId != null) show("已启动");
} catch (error) {
  show(error.message, true);
} finally {
  key.disabled = start.disabled = false;
}
