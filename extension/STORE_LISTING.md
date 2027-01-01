# 日语音频实时翻译 商店上架文案

## 扩展名称

日语音频实时翻译 — ASMR、播客与直播

## 简短说明

将 Chrome 标签页中的日语音频翻译成逐字显示的中文字幕。双声道原声缓冲 1.8 秒，保留左右声像。支持拖动字幕、调整字号及置顶窗口。

## 详细描述

听日语 ASMR、播客或直播时，在播放页面上直接看中文字幕。扩展使用阿里云百炼 qwen3.8-livetranslate-flash-realtime，只请求中文文本。

### 原声和字幕

- 识别直接接收标签页音频，服务端使用 speaker_detection 断句，静音时长为 400 ms。
- 播放采用 1.8 秒双声道无损缓冲，为翻译留出时间。左右声道分别保留，不加滤波、压缩或增益。
- 收到译文就显示首字，后续字符逐字出现。向上滚动可回看历史，滚回底部后自动跟随新字幕。
- 拖动标题栏移动字幕，点击 A+ 或 A− 调整字号。在支持 Document Picture-in-Picture 的页面点击 📌 可将字幕置顶。关闭系统置顶窗口后，字幕回到网页。

### 使用方法

1. 准备有模型调用权限的阿里云 DashScope API Key。模型调用可能产生费用，由阿里云向你的账号计费。
2. 在普通网页播放日语音频，打开扩展弹窗，粘贴密钥并点击“开始翻译”。
3. 点击弹窗的“停止”、字幕内的“×”或关闭目标标签页，即可结束翻译。

### 使用限制

仅捕获所选标签页内的声音。Chrome 内部页面等受限页面无法显示字幕。开始时有短暂静音，视频画面不会跟随原声延后。语音清晰度、停顿和网络状况都会影响翻译质量及同步效果。

### 隐私

密钥保存在本机，仅在扩展连接 DashScope 时用于鉴权。音频经加密 WebSocket 直达 DashScope，扩展不将音频或字幕写入磁盘。详见[隐私政策](https://github.com/Lynne443/japanese-live-translate/blob/main/extension/PRIVACY_POLICY.md)。

## 上架资料

类别为生产工具，语言为简体中文。所有 JavaScript 都随扩展分发，无远程代码。

### 单一用途

Translate Japanese audio from the selected browser tab into Chinese subtitles displayed on the page or in a picture-in-picture window.

### 权限用途

| 权限 | 说明 |
|---|---|
| `tabCapture` | 用户主动开始后捕获目标标签页的音频。 |
| `offscreen` | 在后台文档中运行 Web Audio，分别进行原声缓冲和识别分帧。 |
| `storage` | 本地保存用户密钥，会话中暂存目标标签页和捕获标识。 |
| `activeTab`、`scripting` | 用户点击开始后向目标页面注入字幕浮层。 |
| `declarativeNetRequest` | 会话规则仅为本扩展发起的 DashScope 实时 WebSocket 握手设置 Authorization 请求头，停止时移除。 |
| `<all_urls>` | 允许在用户选择的不同网站上显示字幕。 |
| `https://dashscope.aliyuncs.com/*` | 为翻译服务域名提供主机访问权限。 |

### 数据使用披露

- 身份验证信息包括用户提供的 API Key，用于连接 DashScope。
- 网站内容包括所选标签页的音频，用于实时翻译。
- 扩展不收集浏览历史或分析数据。开发者不出售用户数据，也不将数据用于翻译以外的目的或信用评估。

### 截图建议

展示页面字幕、置顶窗口、不同字号及回看历史的效果。弹窗截图应隐藏密钥。
