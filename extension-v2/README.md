# 日语音频实时翻译 (Japanese Live Translate)

一个 Chrome 浏览器扩展。捕获浏览器标签页中的日语音频，实时翻译成中文字幕显示在页面上，可弹出置顶窗口与其他应用并排观看。

基于阿里云百炼 `qwen3-livetranslate-flash-realtime` 端到端语音翻译模型，单条 WebSocket 同时返回原文转写和中文翻译，无需第三方翻译 API。

## 适用场景

- 日语 YouTube / Twitch 直播 / Niconico 视频
- 日语播客、有声书、网课
- 没有官方中文的日语网页内容
- 任何"听日语原音 + 看中文字幕"的浏览场景

## 准备工作

### 1. 浏览器
Chrome / Edge / Brave 等基于 Chromium 的浏览器（支持 Manifest V3）。

### 2. 阿里云 DashScope API Key
1. 注册阿里云账号并开通百炼：<https://bailian.console.aliyun.com/>
2. 左侧菜单 → API-KEY → 创建我的 API-KEY
3. 复制以 `sk-` 开头的字符串
4. 在百炼"模型广场"确认 `qwen3-livetranslate-flash-realtime` 已开通（一般默认开通）

百炼新用户有免费额度，超出按调用计费，详细价格以官网为准。

## 安装

### 方式 A：未打包加载（开发者）
1. 下载/克隆本仓库
2. 打开 Chrome，地址栏输入 `chrome://extensions/` 回车
3. 右上角打开"开发者模式"开关
4. 点左上角"加载已解压的扩展程序"
5. 选择 `extension-v2/` 文件夹
6. 列表里出现"日语音频实时翻译"即安装完成
7. 建议把扩展图标钉到工具栏（点工具栏右侧拼图图标 → 找到本扩展 → 点图钉）

### 方式 B：从 zip 安装
1. 解压收到的 zip，得到 `extension-v2/` 文件夹（保留完整目录结构）
2. 后续步骤同方式 A 第 2 步起

## 使用

1. 在播放日语音频的标签页里，点工具栏的扩展图标
2. 第一次使用：粘贴 DashScope API key
3. 点"开始翻译"
   - key 会自动保存到本机，下次不用再填
4. 等 1~2 秒，页面右下角出现字幕窗口
5. 字幕开始流式显示中文翻译；原音继续从扬声器播放

### 字幕窗口

- **A+ / A−**：调字号
- **📌**：弹出"置顶窗口"（Picture-in-Picture），可拖到屏幕任意位置、置于其他应用之上、自由调整大小
- **×**：关闭字幕窗口（不停止翻译，再点扩展图标可以"停止"）
- 字幕区域支持滚动，默认显示最近约 3 行；向上滚可看历史；停留在底部时新内容自动跟进

### 停止
扩展弹窗里点"停止"，或者直接关闭播放标签页。

## 隐私与安全

- API key 仅保存在 `chrome.storage.local`，不上传任何第三方
- 音频通过 WebSocket 直接发给阿里云 DashScope，不经过任何中间服务
- 字幕文本不存盘，关闭页面即清空

## 调优

字幕断句策略在 [src/lib/livetranslate-client.js](src/lib/livetranslate-client.js) 的 `turn_detection` 字段：

- 默认 `semantic_vad` + `eagerness: "low"` —— 保守断句，对长停顿场景友好
- 想让译文更早出现：把 `eagerness` 改成 `"medium"` 或 `"high"`
- 想要更稳定但延迟更大：换成 `server_vad` + `silence_duration_ms: 1500`

修改后在 `chrome://extensions/` 点该扩展卡片上的圆形刷新箭头即可生效。

## 文件结构

```
extension-v2/
├── manifest.json                  扩展清单
├── icons/                         图标
└── src/
    ├── background/
    │   └── service-worker.js      后台：管理生命周期、注入 Authorization header
    ├── content/
    │   └── content.js             页面字幕窗口（含 PiP 弹出）
    ├── offscreen/
    │   ├── offscreen.html
    │   ├── offscreen.js           音频捕获 + 喂给模型 + 分发字幕
    │   └── audio-worklet.js       PCM 重采样到 16kHz
    ├── lib/
    │   ├── livetranslate-client.js  WebSocket 客户端（核心协议）
    │   └── dnr-rules.json
    └── popup/
        ├── popup.html             扩展弹窗 UI
        └── popup.js
```

## 许可

MIT
