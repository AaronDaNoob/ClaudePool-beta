# ClaudePool Enterprise Desktop Workspace

ClaudePool is a secure, Windows-first Electron desktop workspace engineered for organizing and orchestrating multiple independently authenticated Claude browser sessions. It provides unified session management, automated CDP-based browser tab discovery, explicit tab routing, offline message queuing with exponential backoff retry sync, multi-tenant state encryption at rest (AES-256-GCM), and a comprehensive real-time telemetry dashboard.

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────┐
│                   ClaudePool UI (React)                │
│    Chat | Sessions | Routing | Usage | Telemetry       │
└───────────────┬────────────────────────┬───────────────┘
                │ IPC (Validated)        │ Context Isolation
┌───────────────▼────────────────────────▼───────────────┐
│              Electron Main Process                     │
│    Secure Store (AES-256-GCM) │ WebSocket Queue        │
└───────────────┬────────────────────────────────────────┘
                │ CDP / Chrome DevTools Protocol
┌───────────────▼────────────────────────────────────────┐
│         Isolated Browser Profiles (Chrome/Edge)        │
│          Authenticated Claude AI Sessions              │
└────────────────────────────────────────────────────────┘
```

---

## Key Enterprise Features

1. **Multi-Tenant State Encryption at Rest**:
   - Workspace metadata and session states are securely encrypted using **AES-256-GCM** with tenant-specific scrypt key derivation.
   - Fail-closed security architecture: corrupted or unauthorized state files trigger automated quarantine backups rather than leaking raw plaintext or envelopes.

2. **Background WebSocket Message Queue & Retry Sync**:
   - Offline-resilient message dispatching with automated exponential backoff and randomized jitter to prevent thundering herd issues during reconnection.

3. **Real-Time Telemetry & Cost Dashboard**:
   - Live tracking of prompt tokens, completion tokens, request latency, estimated USD expenditure, and rate-limit safety status.

4. **Explicit Tab Routing & Discovery**:
   - Automatic discovery of open Chrome/Edge browser tabs via debugging ports, allowing granular message targeting per session profile.

5. **Visual Regression Testing Suite**:
   - Automated Vitest test suites verifying structural DOM schemas, session card UI invariants, and telemetry metrics formatting.

---

## Security Model

- **Context Isolation & Sandbox**: Enabled across all renderer windows with strict IPC message validation schemas.
- **Credential Isolation**: Authentication tokens remain entirely within each browser profile; ClaudePool never stores passwords or raw OAuth tokens.

---

## Installation and Development

```bash
# Clone the repository
git clone https://github.com/AaronDaNoob/ClaudePool-beta.git
cd ClaudePool-beta-repo

# Install dependencies
npm install

# Run unit and visual regression tests
npm test

# Run type check and production build
npm run typecheck
npm run build
```
