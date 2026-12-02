# ClaudePool Beta

ClaudePool is a Windows Electron workspace for organizing independently authenticated Claude browser sessions in one interface.

> **Important:** ClaudePool does not combine subscription quotas, bypass account restrictions, collect credentials, or scrape Claude consumer pages. Browser access is limited to browser instances that you explicitly launch with a localhost Chrome DevTools Protocol (CDP) endpoint. Use only integrations and workflows you are authorized to use.

## Features

- Electron + React + TypeScript desktop application
- Premium dark workspace UI
- Separate conversation history per registered session
- Manual session selector and routing priority controls
- Session dashboard with browser/profile/status metadata
- Localhost CDP discovery for Chrome and Edge Claude tabs
- Activate/focus detected browser tabs from the app
- Markdown rendering and syntax-highlighted code
- Copy responses, stop generation, and start new conversations
- Local state persistence under `%APPDATA%\ClaudePool`
- System tray support and `Ctrl+Shift+P` show/hide shortcut
- Windows NSIS installer configuration

## Requirements

- Windows 10 or later
- Node.js 20+ recommended
- npm
- Chrome or Edge launched with a dedicated user-data directory and localhost CDP port

## Development

```powershell
cd C:\Users\Hp\Documents\coding\ClaudePool
npm install
npm run dev
```

The `dev` script starts Vite and Electron together.

## Browser integration

Launch a dedicated browser instance. Do not attach ClaudePool to a personal/default browser profile. Chrome and Edge may require a non-default user-data directory for remote debugging.

### Microsoft Edge

```powershell
msedge.exe --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\ClaudePool\EdgeProfile"
```

### Google Chrome

```powershell
chrome.exe --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\ClaudePool\ChromeProfile"
```

Then:

1. Log into Claude manually in the dedicated browser profile.
2. Open a Claude tab.
3. Open ClaudePool and go to **Sessions**.
4. Select **Scan browsers**.
5. Click a detected tab to activate it.
6. Register and label the browser session for workspace use.

ClaudePool currently uses CDP for discovery and tab activation. It does not invent tab status when no authorized debugging endpoint is available.

## Build

```powershell
npm run build
```

This type-checks the React and Electron projects and produces:

- `dist-web/` — renderer bundle
- `dist-electron/` — Electron main/preload bundle

## Windows installer

```powershell
npm run dist
```

The NSIS installer is configured to be written to `release/`.

If electron-builder cannot extract its Windows signing helper, enable Windows Developer Mode or run the packaging command from an elevated terminal. The application is configured for unsigned local builds.

## Project structure

```text
ClaudePool/
├─ electron/
│  ├─ main.ts       Electron lifecycle, tray, CDP bridge, persistence
│  ├─ preload.cts   Context-isolated renderer API
│  └─ tsconfig.json
├─ src/
│  ├─ main.tsx      React application and UI workflows
│  ├─ styles.css    Dark UI system and responsive layouts
│  ├─ polish.css    Interaction, accessibility, and overlay polish
│  └─ vite-env.d.ts Renderer bridge types
├─ package.json
├─ vite.config.ts
└─ README.md
```

## Security model

- Renderer runs with `nodeIntegration: false` and `contextIsolation: true`.
- Browser discovery is restricted to `127.0.0.1` CDP endpoints on ports `9222–9225`.
- Browser credentials remain in the browser profile.
- State is stored locally and contains workspace metadata and conversation history.
- External tab activation validates the target tab ID and localhost CDP port.

## License

This beta repository does not currently declare a license. Add a license before distributing ClaudePool publicly.
