# Chrome Web Store 上架文案（直接复制粘贴）

---

## 1. 扩展名称（≤45 字符）

```
日语音频实时翻译 — 视频/播客/直播
```

---

## 2. 简短说明（≤132 字符，会显示在搜索结果里）

```
捕获浏览器标签页音频，实时把日语翻译成中文字幕。基于阿里云端到端语音翻译模型，支持置顶字幕窗口，可与其他应用并排观看。
```

## 3. 详细描述（≤16000 字符）

```
【这是什么】
一个把浏览器里日语音频实时翻译成中文字幕的 Chrome 扩展。点开始后，正在播放的标签页里说什么，就实时显示什么中文翻译。

【适合谁】
• 看日语 YouTube / Twitch 直播 / Niconico 视频
• 听日语播客 / 有声书 / 网课
• 玩没有官方中文的日语网页游戏
• 任何场景下你想"听日语原音 + 看中文字幕"

【核心特点】
✓ 端到端实时翻译 — 一条 WebSocket 同时返回原文和译文，延迟低
✓ 原音不打断 — 翻译过程中扬声器照常播放原音
✓ 字号可调 — A+ / A− 一键调节
✓ 置顶字幕窗口 — Picture-in-Picture 弹窗，可拖到任意位置、任意大小，悬浮在其他应用之上
✓ 可滚动历史 — 字幕区随时往上翻看刚才说过的内容
✓ 智能断句 — 使用 semantic VAD，对长停顿场景友好
✓ 无服务器中转 — 音频直接发给阿里云，不经过任何第三方

【使用方法】
1. 安装扩展并把图标钉到工具栏
2. 第一次使用：去阿里云百炼控制台 (bailian.console.aliyun.com) 申请一个 DashScope API Key（以 sk- 开头）
3. 在播放日语音频的标签页，点扩展图标
4. 粘贴 API Key，点"开始翻译"
5. 等 1~2 秒，页面右下角出现字幕窗口
6. 想置顶就点 📌 按钮

【需要准备】
• 阿里云百炼账号 + DashScope API Key（需要用户自备）
• 百炼新用户有免费额度，超出按调用量计费，详细价格见阿里云官网
• 本扩展不收任何费用，所有调用都计入用户自己的账号

【隐私】
• API Key 仅保存在浏览器本地（chrome.storage.local），从不上传
• 音频通过 WebSocket 直接传给阿里云 DashScope，不经过任何中间服务器
• 字幕文本不存盘，关闭页面即清空
• 完整隐私政策见：https://github.com/Lynne443/japanese-live-translate/blob/main/extension-v2/PRIVACY_POLICY.md

【为什么需要这些权限】
• 标签页音频捕获 (tabCapture)：捕获正在播放的音频用于翻译
• 后台文档 (offscreen)：在后台处理音频流，不打扰前台页面
• 本地存储 (storage)：保存你的 API Key
• 当前标签页 (activeTab) + 内容脚本：在播放页面显示字幕窗口
• 网络请求规则 (declarativeNetRequest)：向阿里云请求注入 Authorization header

【支持的网站】
任何能播放日语音频的网页都行：YouTube、Twitch、Niconico、X (Twitter) 视频、Bilibili 海外站、各类音频/播客网站、HTML5 音视频页面等。

【已知限制】
• 仅支持标签页内的音频（不支持系统音频/其他应用）
• 翻译质量取决于音频清晰度和模型能力
• 句子被切碎或翻译延迟取决于停顿模式，可在源码里调 eagerness 参数
• 仅支持日语 → 中文方向
```

---

## 4. 类别

`生产工具` (Productivity) — 比"无障碍"或"娱乐"更安全

---

## 5. 语言

简体中文（如果想要更广受众，可以加日语和英语描述）

---

## 6. 权限正当性说明（开发者控制台必填）

提交时控制台会逐项问你为什么要这个权限，把下面对应的句子贴进去：

| 权限 | 解释（可直接粘贴） |
|---|---|
| `tabCapture` | Required to capture audio from the user's active tab so it can be sent to the speech translation API in real time. The captured audio is not stored or forwarded anywhere except the user's chosen translation API. |
| `offscreen` | Service workers cannot use Web Audio APIs. We need an offscreen document to host the AudioContext and AudioWorklet that downsample the captured audio to 16kHz PCM. |
| `storage` | Used solely to persist the user's own API key in chrome.storage.local so they don't have to re-enter it. |
| `activeTab` + `scripting` | Used to inject the on-page subtitle overlay only when the user explicitly clicks "Start". No automatic injection. |
| `declarativeNetRequest` | We use a single dynamic rule to inject the user-supplied API key as an Authorization header on requests to dashscope.aliyuncs.com. The key never leaves the user's machine via any other path. |
| Host permission `<all_urls>` | The subtitle overlay is rendered in whatever tab the user is watching. Restricting host permissions would prevent the user from getting subtitles on the very page they want translated. |
| Host permissions for `*://dashscope.aliyuncs.com/*` and `wss://dashscope.aliyuncs.com/*` | We connect to Alibaba Cloud's speech translation API over WebSocket and HTTPS. |

---

## 7. 单一目的说明（Single Purpose）

```
This extension has one purpose: capturing the audio playing in the user's current tab, sending it to a user-configured speech translation service (Alibaba Cloud DashScope), and displaying the resulting Chinese subtitles as an overlay on the page.
```

---

## 8. 远程代码 (Remote Code Use)

选 **No** — 扩展里所有 JavaScript 都在 zip 包内，没有远程加载。

---

## 9. 数据使用披露 (Data Usage)

控制台会让你逐项打勾。按这个填：

| 项目 | 处理 |
|---|---|
| Personally identifiable information | ❌ 不收集 |
| Health information | ❌ |
| Financial and payment information | ❌ |
| Authentication information | ✅ **收集** — 用户的 API Key（仅本地存储） |
| Personal communications | ❌ |
| Location | ❌ |
| Web history | ❌ |
| User activity | ❌ |
| Website content | ✅ **收集** — 用户播放的音频（用于翻译，不存储） |

下方三个选项全部勾选：
- ☑️ I do not sell or transfer user data to third parties
- ☑️ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑️ I do not use or transfer user data to determine creditworthiness or for lending purposes

---

## 10. 截图建议

至少准备 1 张，推荐 3~5 张：

1. **主图**：YouTube 上一个普通日语视频，右下角出现中文字幕窗口
2. **PiP 弹出后**：字幕窗口悬浮在其他应用旁，演示"边看边译"
3. **扩展弹窗**：popup.html 的 UI（API key 字段截图前请打码）
4. （可选）字号调大后的对比
5. （可选）滚动查看历史字幕的状态

尺寸：1280×800 PNG。Chrome 商店会让你直接上传。

---

## 11. 提交后

- 审核期 1~3 天，期间不能再改 zip
- 被拒会发邮件说明原因，常见拒因：截图不清楚、隐私政策 URL 打不开、权限正当性写得太短
- 通过后会进入"已发布"状态，全球可搜
