# ClaudePool Beta

ClaudePool is a Windows Electron workspace for organizing independently authenticated Claude browser sessions in one clean, monochrome interface.

> **Important:** ClaudePool does not combine subscription quotas, bypass account restrictions, collect credentials, or scrape Claude consumer pages. Browser access is limited to browser instances that you explicitly launch with a localhost Chrome DevTools Protocol (CDP) endpoint. Use only integrations and workflows you are authorized to use.

## Features

- Electron + React + TypeScript desktop application
- Minimalist monochrome black/white/gray UI theme supporting dark and light modes (`:root[data-theme='light']`)
- Separate conversation history per registered session
- Manual session selector and routing priority controls
- Session dashboard with browser/profile/status metadata
- Localhost CDP discovery for Chrome and Edge Claude tabs
- Multi-account session registration with multi-tab linking and usage quota metering
- Activate/focus detected browser tabs from the app
- Real CDP message injection (`Input.insertText`) into ProseMirror `contenteditable` editors and automatic submission
- Markdown rendering and syntax-highlighted code with copy buttons
- Command palette (`Ctrl+K`), help modal, notifications, and keyboard shortcuts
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
$env:ELECTRON_RUN_AS_NODE=$null
npm run dev
```

The `dev` script starts Vite and Electron together.

## Browser integration & Multi-Account Setup

Click **Add Claude tab** in ClaudePool to automatically spin up an isolated Chrome profile with remote debugging enabled (`--remote-debugging-port=9222`) and open `https://claude.ai`. Each time you add a tab, ClaudePool spawns a distinct profile and debug port so you can log into multiple independent Claude accounts simultaneously.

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

## Security model

- Renderer runs with `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.
- Browser discovery is restricted to `127.0.0.1` CDP endpoints on ports `9222–9225`.
- Browser credentials remain in the browser profile.
- State is stored locally and contains workspace metadata and conversation history.
- External tab activation validates the target tab ID and localhost CDP port.

## License

This beta repository does not currently declare a license.
