const OFFSCREEN_PATH = "src/offscreen/offscreen.html";
const RULE_ID = 1001;
const session = chrome.storage.session;
let lifecycle = Promise.resolve();

function enqueue(operation) {
  const result = lifecycle.then(operation);
  lifecycle = result.catch(() => {});
  return result;
}

// Remove the broad persistent rule left by earlier versions on upgrade.
chrome.runtime.onInstalled.addListener(() => {
  chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID] });
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
});

async function authorize() {
  const { dashscopeKey } = await chrome.storage.local.get("dashscopeKey");
  if (!dashscopeKey) throw new Error("请填写 DashScope API Key");
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [RULE_ID],
    addRules: [{
      id: RULE_ID,
      priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [
          { header: "Authorization", operation: "set", value: `Bearer ${dashscopeKey}` },
        ],
      },
      condition: {
        initiatorDomains: [chrome.runtime.id],
        urlFilter: "|wss://dashscope.aliyuncs.com/api-ws/v1/realtime?",
        resourceTypes: ["websocket"],
      },
    }],
  });
}

async function stop(tabId, captureId) {
  const active = await session.get(["activeTabId", "captureId"]);
  if (tabId != null && tabId !== active.activeTabId) return;
  if (captureId && captureId !== active.captureId) return;
  await session.remove(["activeTabId", "captureId"]);
  if (active.activeTabId != null) {
    await chrome.tabs.sendMessage(active.activeTabId, {
      type: "subtitle", kind: "stop", captureId: active.captureId,
    }).catch(() => {});
  }
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (contexts.length) {
      await chrome.runtime.sendMessage({ type: "offscreen.stop" }).catch(() => {});
      await chrome.offscreen.closeDocument();
    }
  } finally {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [RULE_ID] });
  }
}

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) throw new Error("未找到当前标签页");
  const tabId = tab.id;
  const captureId = crypto.randomUUID();
  await stop();
  try {
    await chrome.scripting.executeScript({
      target: { tabId }, files: ["src/content/content.js"],
    });
    await session.set({ activeTabId: tabId, captureId });
    await chrome.tabs.sendMessage(tabId, { type: "subtitle", kind: "start", captureId });
    await authorize();
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["USER_MEDIA"],
      justification: "捕获标签页音频并实时翻译",
    });
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    const result = await chrome.runtime.sendMessage({ type: "offscreen.start", streamId, captureId });
    if (!result?.ok) throw new Error(result?.error || "音频捕获失败");
  } catch (error) {
    await stop();
    throw error;
  }
}

async function forward(message) {
  const { activeTabId, captureId } = await session.get(["activeTabId", "captureId"]);
  if (activeTabId != null && captureId === message.captureId) {
    await chrome.tabs.sendMessage(activeTabId, message);
  }
}

chrome.tabs.onRemoved.addListener(tabId => enqueue(() => stop(tabId)));

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === "subtitle") {
    if (sender.url === chrome.runtime.getURL(OFFSCREEN_PATH)) forward(message).catch(() => {});
    return;
  }
  if (message.type !== "start" && message.type !== "stop") return;
  const action = message.type === "start" ? start : () => stop(sender.tab?.id, message.captureId);
  enqueue(action).then(
    () => respond({ ok: true }),
    error => respond({ ok: false, error: error.message }),
  );
  return true;
});
