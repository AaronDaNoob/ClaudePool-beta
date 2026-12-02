# ClaudePool

ClaudePool is a secure, high-performance Windows Electron desktop application that provides a unified interface for managing multiple independently authenticated Claude browser sessions via the Chrome DevTools Protocol (CDP).

## Key Features

- **Multi-Account Session Isolation:** Spin up and manage multiple isolated Chrome browser profiles (`--user-data-dir`) on dedicated remote debugging ports (`9222–9229`) so accounts never cross over.
- **CDP Bridge Integration:** Discovers open Claude tabs, connects securely over WebSockets, targets ProseMirror `contenteditable` inputs using CDP `Input.insertText`, and observes real assistant responses in real time.
- **Explicit tab routing:** Each session can choose separate Send and Receive Claude tabs. ClaudePool never silently routes a prompt to another account; unavailable selected tabs report an error.
- **Robust Storage & Validation:** Atomic JSON file persistence under `%APPDATA%\ClaudePool`, robust payload validation, and corruption recovery.
- **Warm Claude UI:** A polished, distraction-free warm dark-theme interface with markdown rendering, code highlighting, command palette (`Ctrl + K`), and system tray integration.

## Development & Build Commands

- **Install dependencies:** `npm install`
- **Run in development mode:** `npm run dev`
- **Typecheck code:** `npm run typecheck`
- **Run unit tests:** `npm run test`
- **Run e2e tests:** `npm run test:e2e`
- **Diagnose active CDP tabs:** `npm run diagnose`
- **Build application bundle:** `npm run build:all`
- **Package Windows NSIS installer:** `npm run dist`

## Linking a Session

1. Open ClaudePool and navigate to **Sessions**.
2. Click **Add Claude tab** to launch a dedicated Chrome instance signed into Claude.
3. Sign in to your Claude account in the opened window.
4. ClaudePool automatically discovers the tab and links it to your workspace session.

## Selectors & Overrides

ClaudePool locates chat inputs, send buttons, and assistant response containers via robust candidate selectors defined in `electron/bridge/claude-dom.ts`. If Claude updates its DOM structure, you can supply custom overrides without rebuilding by placing a `selectors.override.json` file inside your application data directory (`%APPDATA%\ClaudePool\selectors.override.json`).
