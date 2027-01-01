# 日语音频实时翻译

Chrome Manifest V3 扩展位于 `extension/`。使用原生 ES Modules，无构建步骤、无第三方依赖。根目录 `package.json` 定义测试入口，`tests/` 存放 Node.js 测试。不要提交真实 API Key、音频、私有字幕或本地配置。

## 扩展结构与约束

- `manifest.json` 声明入口、权限和 `icons/` 图标。改动时同步根目录和扩展目录的 README、隐私政策与商店文案。
- `src/popup/` 只提供密钥、开始翻译、停止及状态。开始时校验密钥并在本机保存。
- `src/background/service-worker.js` 串行启停，按需注入字幕。用 `chrome.storage.session` 保存 activeTabId 和 captureId，仅对本扩展的 DashScope 实时 WebSocket 握手启用会话鉴权规则。停止时清理，安装或升级时移除持久规则 1001。
- `src/offscreen/offscreen.js` 管理捕获、音轨结束及 AudioContext 关闭。`src/lib/audio-graph.js` 从同一音源分流。播放只串联 1.8 秒双声道无损 DelayNode（容量 3 秒），不滤波、不调增益。识别直连零输出 AudioWorklet，不经过播放缓冲。
- `src/offscreen/audio-worklet.js` 注册 `pcm-capture-processor`，名称须与 `offscreen.js` 创建的节点一致。仅在识别支路调用 `src/lib/audio-dsp.js` 做 RMS 加权混音，不做强 AGC。每 100 ms 输出一帧 16 kHz 单声道 PCM16。
- `src/lib/config.js` 集中定义音频参数与模型 `qwen3.8-livetranslate-flash-realtime`。收到 `session.created` 后发送 `session.update`，在 `session.audio.input.turn_detection` 内指定 `speaker_detection`、阈值 0.25 和静音 400 ms。只请求中文文本，断句交给服务端。
- `src/lib/live-translate-client.js` 在收到 `session.updated` 或配置发出 2 秒后发送音频，管理背压和重连。`stream-assembler.js` 按响应 ID 拼接、定稿去重。`src/content/content.js` 注册监听后动态加载 `src/lib/reveal-engine.js`，逐字显示并管理置顶窗口。

## 变更后验证

1. 在仓库根目录运行 `node --test tests/*.test.js` 或 `npm test`，对脚本运行 `node --check 文件路径`。检查清单版本、资源路径及权限。
2. 在 Chrome 116+ 打开 `chrome://extensions/`，启用开发者模式，选择“加载已解压的扩展程序”，指定 `extension/`。改动后重新加载扩展并刷新测试页面。
3. 用普通网页播放日语音频，检查双耳声像、播放延时、首字显示、跨行补全、滚动、字号及画中画缩放和回迁。验证停止、浮层关闭、关标签页和断线恢复。联调需要可用 Key，会向 DashScope 发送标签页音频。
