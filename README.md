# ClaudePool

ClaudePool is a Windows-first Electron desktop workspace for organizing multiple independently authenticated Claude browser sessions. It provides a unified local interface for session management, conversation history, browser-tab discovery, explicit tab routing, usage visibility, and manual conversation migration.

ClaudePool stores workspace metadata and conversation history locally. Browser authentication remains inside each browser profile.

## Design Note

ClaudePool keeps sending and receiving explicit. That makes it easier to see which browser tab handled a message and keeps each conversation with the session it belongs to.

## Features

- Registers and labels independently authenticated Claude browser sessions.
- Local session history search and management.
- Explicit tab routing and conversation migration.
