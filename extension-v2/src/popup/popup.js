const $ = (id) => document.getElementById(id);
const status = (msg, isErr = false) => {
  const el = $("status");
  el.textContent = msg;
  el.classList.toggle("err", isErr);
};

(async () => {
  const { dashscopeKey = "" } = await chrome.storage.local.get(["dashscopeKey"]);
  $("dashscopeKey").value = dashscopeKey;
})();

$("save").addEventListener("click", async () => {
  const dashscopeKey = $("dashscopeKey").value.trim();
  await chrome.storage.local.set({ dashscopeKey });
  status("已保存");
});

$("start").addEventListener("click", async () => {
  const dashscopeKey = $("dashscopeKey").value.trim();
  if (!dashscopeKey) {
    status("请填 DashScope API key", true);
    return;
  }
  await chrome.storage.local.set({ dashscopeKey });
  status("启动中...");
  const res = await chrome.runtime.sendMessage({ type: "start" });
  if (res?.ok) status("已开始，看页面右下"); else status("失败: " + (res?.error || "?"), true);
});

$("stop").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "stop" });
  status(res?.ok ? "已停止" : "停止失败: " + (res?.error || "?"), res?.ok ? false : true);
});
