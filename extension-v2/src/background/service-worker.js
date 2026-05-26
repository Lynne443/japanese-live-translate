// v2 background service worker. Same shape as v1 but only the DashScope DNR rule —
// no DeepSeek path, since qwen3-livetranslate-flash-realtime returns both ja
// transcription and zh translation over a single WS.

const OFFSCREEN_PATH = "src/offscreen/offscreen.html";
const DNR_RULE_DASHSCOPE = 1001;

let activeTabId = null;

async function ensureOffscreen() {
  try {
    if (await chrome.offscreen.hasDocument()) return;
  } catch {}
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ["USER_MEDIA"],
    justification: "Capture tab audio for real-time end-to-end translation",
  });
}

async function closeOffscreen() {
  try {
    if (await chrome.offscreen.hasDocument()) {
      await chrome.offscreen.closeDocument();
    }
  } catch {}
}

async function syncAuthRules() {
  const { dashscopeKey } = await chrome.storage.local.get(["dashscopeKey"]);
  const addRules = [];
  const removeRuleIds = [DNR_RULE_DASHSCOPE];

  if (dashscopeKey) {
    addRules.push({
      id: DNR_RULE_DASHSCOPE,
      priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [
          { header: "Authorization", operation: "set", value: `Bearer ${dashscopeKey}` },
        ],
      },
      condition: {
        urlFilter: "||dashscope.aliyuncs.com",
        resourceTypes: ["websocket", "xmlhttprequest"],
      },
    });
  }

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

chrome.runtime.onInstalled.addListener(syncAuthRules);
chrome.runtime.onStartup.addListener(syncAuthRules);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.dashscopeKey) {
    syncAuthRules();
  }
});

chrome.action.onClicked.addListener(async () => {});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "start") {
        await closeOffscreen();
        await ensureOffscreen();
        const tab = await chrome.tabs.query({ active: true, currentWindow: true });
        const tabId = tab[0]?.id;
        if (!tabId) throw new Error("no active tab");
        const streamId = await new Promise((resolve, reject) =>
          chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
            const err = chrome.runtime.lastError;
            if (err) reject(new Error(err.message)); else resolve(id);
          })
        );
        activeTabId = tabId;
        await new Promise((r) => setTimeout(r, 150));
        await chrome.runtime.sendMessage({ type: "offscreen.start", streamId, tabId });
        sendResponse({ ok: true });
      } else if (msg.type === "stop") {
        await chrome.runtime.sendMessage({ type: "offscreen.stop" });
        await closeOffscreen();
        activeTabId = null;
        sendResponse({ ok: true });
      } else if (msg.type === "subtitle" && sender.url?.includes("offscreen.html")) {
        if (activeTabId != null) {
          chrome.tabs.sendMessage(activeTabId, msg).catch(() => {});
        }
        sendResponse({ ok: true });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();
  return true;
});
