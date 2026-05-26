# 日语音频实时翻译 (Japanese Live Translate)

Chrome 浏览器扩展，捕获标签页中的日语音频，实时翻译成中文字幕显示在页面上，可弹出置顶窗口与其他应用并排观看。

基于阿里云百炼 `qwen3-livetranslate-flash-realtime` 端到端语音翻译模型。

## 快速开始

### 方式一：从 Release 下载压缩包（推荐普通用户）

1. 打开 [Releases 页面](https://github.com/Lynne443/japanese-live-translate/releases/latest)，下载最新的 `japanese-live-translate-vX.Y.Z.zip`
2. 解压后得到 `extension-v2/` 文件夹

### 方式二：克隆本仓库（推荐开发者）

```bash
git clone https://github.com/Lynne443/japanese-live-translate.git
```

---

得到 `extension-v2/` 文件夹后：

1. 打开 `chrome://extensions/`，开启"开发者模式"
2. 点"加载已解压的扩展程序"，选择 `extension-v2/`
3. 在阿里云百炼申请 DashScope API Key，粘贴到扩展弹窗即可

完整安装与使用说明在 [extension-v2/README.md](extension-v2/README.md)。

## 仓库结构

```
extension-v2/        Chrome 扩展源码（直接加载到 chrome://extensions/）
├── README.md        用户文档
├── PRIVACY_POLICY.md
└── STORE_LISTING.md Chrome Web Store 上架文案草稿
```

## 许可

MIT
