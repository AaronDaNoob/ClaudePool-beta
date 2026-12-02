import fsSync from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'

export interface SelectorConfig {
  input: string[]
  send: string[]
  stop: string[]
  userMessages: string[]
  assistantMessages: string[]
  loginCheck: string[]
  errorBanners: string[]
}

const DEFAULT_SELECTORS: SelectorConfig = {
  input: [
    'div.ProseMirror[contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'fieldset div[contenteditable="true"]',
    '[contenteditable="true"]',
    'textarea'
  ],
  send: [
    'button[aria-label="Send message"]',
    'button[aria-label^="Send"]',
    'button[type="submit"]',
    'button[data-testid="send-button"]'
  ],
  stop: [
    'button[aria-label="Stop response"]',
    'button[aria-label^="Stop"]',
    '[data-testid="stop-button"]'
  ],
  userMessages: [
    '[data-testid="user-message"]',
    '.font-claude-user-message',
    'div.grid.w-full.max-w-4xl:has(.font-claude-user-message)'
  ],
  assistantMessages: [
    '.font-claude-response',
    '.font-claude-message',
    '[data-is-streaming]',
    '.markdown',
    '.prose'
  ],
  loginCheck: [
    'input[type="email"]',
    'button:has-text("Log in")',
    'text=Log in to Claude'
  ],
  errorBanners: [
    'text=/usage limit|rate limit|too many requests|something went wrong|try again later|message limit/i'
  ]
}

export async function getSelectors(userDataDir?: string): Promise<SelectorConfig> {
  if (!userDataDir) return DEFAULT_SELECTORS
  const overridePath = path.join(userDataDir, 'selectors.override.json')
  try {
    if (fsSync.existsSync(overridePath)) {
      const raw = await fs.readFile(overridePath, 'utf8')
      const custom = JSON.parse(raw)
      return {
        input: custom.input || DEFAULT_SELECTORS.input,
        send: custom.send || DEFAULT_SELECTORS.send,
        stop: custom.stop || DEFAULT_SELECTORS.stop,
        userMessages: custom.userMessages || DEFAULT_SELECTORS.userMessages,
        assistantMessages: custom.assistantMessages || DEFAULT_SELECTORS.assistantMessages,
        loginCheck: custom.loginCheck || DEFAULT_SELECTORS.loginCheck,
        errorBanners: custom.errorBanners || DEFAULT_SELECTORS.errorBanners
      }
    }
  } catch {}
  return DEFAULT_SELECTORS
}
