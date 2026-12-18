import { describe, it, expect } from 'vitest'
import http from 'node:http'
import { isAcceptableTabUrl, listTabs, discoverTabs } from '../../electron/bridge/chrome.js'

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
    expect(isAcceptableTabUrl(`https://claude.ai/chat/${'x'.repeat(8192)}`)).toBe(false)
  })

  it('rejects empty and non-string target ids during discovery', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: '', type: 'page', url: 'https://claude.ai/chat/1' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('caps discovered tabs per port during discovery', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ id: `t-${i}`, type: 'page', url: 'https://claude.ai/chat/1' }))))
    })
    await new Promise<void>(resolve => server.listen(9222, '127.0.0.1', resolve))
    const results = await discoverTabs()
    expect(results[0].tabs.length).toBe(250)
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('normalizes discovery target types to page', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].type).toBe('page')
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores chrome-error and about:blank pseudo-pages', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([
        { id: 'err', type: 'page', url: 'chrome-error://chromewebdata/' },
        { id: 'blank', type: 'page', url: 'about:blank' }
      ]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs).toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('handles tabs without titles cleanly', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].title).toBeUndefined()
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('bounds accepted target types', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', title: 'test' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].type).toBe('page')
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('bounds accepted tab URLs', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: `https://claude.ai/chat/${'x'.repeat(8169)}` }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].url).toHaveLength(8192)
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('bounds discovered target ids', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'x'.repeat(600), type: 'page', url: 'https://claude.ai/chat/1' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].id).toHaveLength(512)
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('bounds discovered tab titles', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', title: 'x'.repeat(600) }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs[0].title).toHaveLength(512)
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('rejects invalid negative CDP content lengths', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': '-1' })
      res.end('[]')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('rejects oversized declared CDP content lengths', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': '1000001' })
      res.end('[]')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('accepts JSON-compatible CDP content types', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/vnd.api+json; charset=utf-8' })
      res.end('[]')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('rejects successful non-JSON CDP responses', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html>not a CDP response</html>')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('returns no tabs for non-successful CDP responses', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(503)
      res.end('temporarily unavailable')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('rejects invalid CDP ports without making a request', async () => {
    await expect(listTabs(0)).resolves.toEqual([])
    await expect(listTabs(65536)).resolves.toEqual([])
    await expect(listTabs(1.5)).resolves.toEqual([])
  })

  it('caps accepted CDP targets', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(Array.from({ length: 1001 }, (_, i) => ({ id: `tab-${i}`, type: 'page', url: 'https://claude.ai/chat/1' }))))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    const tabs = await listTabs(port)
    expect(tabs).toHaveLength(1000)
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores remote websocket debugger endpoints', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: 'ws://evil.example/devtools/safe' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: undefined }])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores oversized websocket debugger URLs', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: `ws://127.0.0.1/devtools/${'x'.repeat(4096)}` }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: undefined }])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores websocket endpoints on a different port', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: 'ws://127.0.0.1:9/devtools/safe' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: undefined }])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores websocket URLs outside the debugger path', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: 'ws://127.0.0.1/socket' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: undefined }])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores websocket debugger URLs containing credentials', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: 'ws://user:secret@127.0.0.1/devtools/safe' }]))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([{ id: 'safe', type: 'page', url: 'https://claude.ai/chat/1', webSocketDebuggerUrl: undefined }])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  it('ignores oversized CDP responses', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('x'.repeat(1_000_001))
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as any).port as number
    await expect(listTabs(port)).resolves.toEqual([])
    await new Promise<void>(resolve => server.close(() => resolve()))
  })
})
