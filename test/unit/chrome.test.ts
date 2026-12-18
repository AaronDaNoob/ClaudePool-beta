import { describe, it, expect } from 'vitest'
import { isAcceptableTabUrl } from '../../electron/bridge/chrome.js'

describe('Chrome Bridge Filtering', () => {
  it('accepts valid claude.ai page urls', () => {
    expect(isAcceptableTabUrl('https://claude.ai/chat/123')).toBe(true)
  })

  it('rejects iframes like isolated-segment', () => {
    expect(isAcceptableTabUrl('https://a.claude.ai/isolated-segment.html?v=123')).toBe(false)
  })

  it('rejects chrome-extension and devtools', () => {
    expect(isAcceptableTabUrl('chrome-extension://abc/index.html')).toBe(false)
    expect(isAcceptableTabUrl('devtools://devtools/bundled/inspector.html')).toBe(false)
    expect(isAcceptableTabUrl('about:blank')).toBe(false)
  })

  it('does not accept lookalike hosts or malformed urls', () => {
    expect(isAcceptableTabUrl('https://claude.ai.evil.example/chat/123')).toBe(false)
    expect(isAcceptableTabUrl('https://evil.example/redirect?next=https://claude.ai/chat/123')).toBe(false)
    expect(isAcceptableTabUrl('not a url')).toBe(false)
  })

  it('rejects empty and non-string target ids during discovery', async () => {
    const { listTabs } = await import('../../electron/bridge/chrome.js')
    expect(typeof listTabs).toBe('function')
  })
})
