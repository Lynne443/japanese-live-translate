# 日语音频实时翻译

在 Chrome 标签页中听日语、看逐字显示的中文字幕。可拖动字幕浮层、调整字号，也可以把字幕弹到其他应用上方。

扩展将标签页音频分成两路。识别支路直连 AudioWorklet，由阿里云百炼 `qwen3.8-livetranslate-flash-realtime` 翻译。服务端按 `speaker_detection` 断句，静音时长为 400 ms。播放支路只经过 1.8 秒双声道无损缓冲，保留 ASMR 左右声像，给翻译留出时间。**视频画面不会延后**，字幕与原声的实际时间差取决于语速和网络。

## 快速开始

1. 解压[发布包](https://github.com/Lynne443/japanese-live-translate/releases/latest)，或运行 `git clone https://github.com/Lynne443/japanese-live-translate.git` 获取源码。确认所用版本可查看 `extension/manifest.json`。
2. 在 Chrome 116+ 打开 `chrome://extensions/`，开启开发者模式，点击“加载已解压的扩展程序”，选择 `extension/`。
3. 在普通网页播放日语音频，打开扩展弹窗，输入自己的 DashScope API Key，点击**开始翻译**。点击**停止**结束捕获。

翻译时，所选标签页的音频直接发送至 DashScope，调用可能产生费用。详见[使用说明](extension/README.md)和[隐私政策](extension/PRIVACY_POLICY.md)。

## 仓库结构

原生 ES Modules，无需构建或安装依赖。在仓库根目录运行 `node --test tests/*.test.js` 或 `npm test`，测试无需密钥。

```text
.
├── .gitignore
├── AGENTS.md
├── LICENSE
├── README.md
├── package.json
├── tests/
│   ├── audio-dsp.test.js
│   ├── audio-graph.test.js
│   ├── config.test.js
│   ├── live-translate-client.test.js
│   ├── reveal-engine.test.js
│   └── stream-assembler.test.js
└── extension/
    ├── PRIVACY_POLICY.md
    ├── README.md
    ├── STORE_LISTING.md
    ├── manifest.json
    ├── icons/
    │   ├── icon-16.png
    │   ├── icon-32.png
    │   ├── icon-48.png
    │   └── icon-128.png
    └── src/
        ├── background/service-worker.js   会话管理与鉴权
        ├── content/content.js             字幕浮层与画中画
        ├── lib/
        │   ├── audio-dsp.js               识别混音
        │   ├── audio-graph.js             原声缓冲与识别分流
        │   ├── config.js                  音频参数与会话协议
        │   ├── live-translate-client.js   连接、排队与重连
        │   ├── reveal-engine.js           逐字显示
        │   └── stream-assembler.js        字幕拼接与去重
        ├── offscreen/
        │   ├── audio-worklet.js           注册 pcm-capture-processor
        │   ├── offscreen.html
        │   └── offscreen.js
        └── popup/
            ├── popup.html
            └── popup.js
```

## 许可

[MIT](LICENSE)
