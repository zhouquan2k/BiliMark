# BiliMark

[中文](README.zh-CN.md)

BiliMark is a Chrome extension that reads subtitles from Bilibili videos and uses a logged-in Gemini web session to organize them into an expandable, timestamped three-level outline.

## Screenshot

![BiliMark showing an interactive outline beside a Bilibili video](docs/screenshots/screenshot.png)

## Features

- Fetches video subtitles and shows them in a side panel
- Uses Gemini to turn subtitles into a three-level knowledge outline
- Lets you jump to the corresponding video timestamp by clicking an outline node
- Supports regular video pages and the Watch Later page
- Invalidates pending requests when an SPA route changes, preventing a previous video's content from appearing on the next video

## Requirements

- Chrome or another Manifest V3-compatible Chromium browser
- Node.js 20+ and pnpm
- Access to Bilibili and Gemini
- An active [Gemini](https://gemini.google.com/) login in your browser

BiliMark does not require or store a Gemini API key. It uses the Gemini web experience already logged in to your browser.

## Install locally

```bash
git clone https://github.com/zhouquan2k/BiliMark.git
cd BiliMark
pnpm install
pnpm build
```

Then open `chrome://extensions`:

1. Enable **Developer mode**.
2. Click **Load unpacked**.
3. Select `packages/extension/dist`.

## Usage

1. Keep Gemini signed in.
2. Open a Bilibili video that has subtitles.
3. Expand the **BiliMark** panel above the danmaku area on the right.
4. Wait for the subtitles and outline to be generated, then click any outline node to jump to its timestamp.

When it first generates an outline, BiliMark opens or reuses a Gemini tab in the background. Gemini's page structure, login status, access permissions, and generation quota can affect the result.

## Development

```bash
pnpm typecheck
pnpm test
pnpm build
```

For watch mode:

```bash
pnpm --filter extension dev
```

The built extension is located in `packages/extension/dist`. After a change, reload the extension in `chrome://extensions`.

## Architecture

```text
Bilibili content script → Background service worker → Gemini content script
        ↑                                                   │
        └────────────────── parsed outline ─────────────────┘
```

- The Bilibili content script fetches subtitles, renders the panel, and seeks the video.
- The background Service Worker coordinates tabs and cross-origin messages.
- The Gemini content script submits the subtitle prompt and parses the response.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the detailed module responsibilities and page-injection constraints.

## Data and privacy

The extension runs only on `*.bilibili.com` and `gemini.google.com`. When generating an outline, video subtitle text is sent from Bilibili to the currently logged-in Gemini service. Before using it, make sure you accept Gemini's terms of service and data-processing practices.

## License

This project is licensed under the [MIT License](LICENSE).
