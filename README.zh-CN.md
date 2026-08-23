# BiliMark

[English](README.md)

一个 Chrome 浏览器扩展：在哔哩哔哩视频页面读取字幕，并通过已登录的 Gemini 网页版将其整理成可展开、可跳转的三级大纲。

## 截图

![BiliMark 在哔哩哔哩视频旁展示交互式提纲](docs/screenshots/screenshot.png)

## 功能

- 自动获取视频字幕并显示在侧边面板中
- 调用 Gemini 将字幕整理为三级知识大纲
- 点击大纲节点即可跳转到视频对应时间点
- 支持普通视频页和“稍后再看”页面
- 为单页应用路由切换做了旧请求失效保护，避免旧视频内容显示到新视频中

## 前提条件

- Chrome 或其他支持 Manifest V3 的 Chromium 浏览器
- Node.js 20+ 与 pnpm
- 可正常访问哔哩哔哩和 Gemini
- 已在浏览器中登录 [Gemini](https://gemini.google.com/)

本扩展不要求、也不会保存 Gemini API 密钥；它通过浏览器中已登录的 Gemini 网页执行整理操作。

## 本地安装

```bash
git clone https://github.com/zhouquan2k/BiliMark.git
cd BiliMark
pnpm install
pnpm build
```

然后打开 `chrome://extensions`：

1. 开启右上角的“开发者模式”。
2. 点击“加载已解压的扩展程序”。
3. 选择 `packages/extension/dist` 目录。

## 使用方式

1. 保持 Gemini 已登录。
2. 打开含有字幕的哔哩哔哩视频。
3. 在右侧弹幕区域上方展开 **BiliMark** 面板。
4. 等待字幕和大纲生成；点击任一大纲节点跳转到相应位置。

首次整理时，扩展会在后台打开或复用 Gemini 标签页。Gemini 的页面结构、登录状态、访问权限与生成额度都可能影响结果。

## 开发

```bash
pnpm typecheck
pnpm test
pnpm build
```

开发时可使用监听构建：

```bash
pnpm --filter extension dev
```

构建后的扩展目录为 `packages/extension/dist`。修改后请在 `chrome://extensions` 中点击扩展的重新加载按钮。

## 架构

```text
Bilibili content script → Background service worker → Gemini content script
        ↑                                                   │
        └────────────────── parsed outline ─────────────────┘
```

- Bilibili 内容脚本负责字幕读取、面板渲染与视频跳转。
- 后台 Service Worker 协调标签页和跨站消息。
- Gemini 内容脚本将字幕提示词提交给网页并解析结果。

更完整的模块职责与页面注入约束见 [ARCHITECTURE.md](ARCHITECTURE.md)。

## 数据与隐私

扩展仅在 `*.bilibili.com` 与 `gemini.google.com` 页面运行。为生成大纲，视频字幕文本会从哔哩哔哩页面传递给当前登录的 Gemini 服务。请在使用前确认你同意 Gemini 的服务条款和数据处理规则。

## 许可证

本项目采用 [MIT License](LICENSE)。
