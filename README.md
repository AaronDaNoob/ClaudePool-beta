# ClaudePool

ClaudePool is a Windows-first Electron desktop workspace designed for organizing multiple independently authenticated Claude browser sessions. It provides a unified local interface for session management, conversation history, browser-tab discovery, explicit tab routing, usage visibility, and manual conversation migration.

ClaudePool stores workspace metadata and conversation history locally. Browser authentication remains inside each browser profile.

## Features

- **Session Management**: Register, label, and manage independently authenticated Claude browser sessions.
- **Local History Search**: Search and inspect local conversation histories and metadata across sessions.
- **Explicit Tab Routing**: Direct messages and tasks to specific browser tabs with full visibility.
- **Conversation Migration**: Manually migrate conversation threads between session profiles safely.

## Tech Stack

- **Framework**: Electron, TypeScript, React.
- **Styling**: Tailwind CSS.
- **Storage**: Local SQLite / JSON workspace metadata.

## Installation and Setup

```bash
# Clone the repository
git clone https://github.com/AaronDaNoob/ClaudePool-beta.git
cd ClaudePool-beta-repo

# Install dependencies
npm install

# Run in development mode
npm run dev
```
