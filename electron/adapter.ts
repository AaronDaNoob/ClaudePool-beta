import http from 'node:http'

export type SessionAdapterStatus = 'connected' | 'idle' | 'offline'

export class BrowserSessionAdapter {
  private port: number
  private tabId: string
  private wsDebuggerUrl?: string
  private connected: boolean = false

  constructor(port: number, tabId: string, wsDebuggerUrl?: string) {
    this.port = port
    this.tabId = tabId
    this.wsDebuggerUrl = wsDebuggerUrl
  }

  private requestJson(path: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const req = http.get({ hostname: '127.0.0.1', port: this.port, path, timeout: 2000 }, res => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', chunk => { body += chunk })
        res.on('end', () => {
          try { resolve(JSON.parse(body)) } catch { reject(new Error('Invalid JSON')) }
        })
      })
      req.on('error', reject)
      req.on('timeout', () => { req.destroy(new Error('Timeout')); reject(new Error('Timeout')) })
    })
  }

  async connect(): Promise<boolean> {
    try {
      console.log(`[CDP] Fetching targets from http://127.0.0.1:${this.port}/json/list`)
      const targets = await this.requestJson('/json/list')
      if (!Array.isArray(targets)) {
        console.log('[CDP] /json/list did not return an array')
        this.connected = false
        return false
      }
      console.log('[CDP] Available targets:', targets.map(t => ({ id: t.id, type: t.type, url: t.url, title: t.title })))
      
      const match = targets.find(t => t.id === this.tabId && t.type === 'page' && typeof t.url === 'string' && t.url.includes('claude.ai') && !t.url.includes('isolated-segment.html'))
      if (match) {
        this.wsDebuggerUrl = match.webSocketDebuggerUrl
        this.connected = true
        console.log(`[CDP] Successfully attached to target: ${match.id} (${match.url})`)
        return true
      }
      
      // Fallback search for any valid claude.ai page
      const fallback = targets.find(t => t.type === 'page' && typeof t.url === 'string' && t.url.includes('claude.ai') && !t.url.includes('isolated-segment.html'))
      if (fallback) {
        this.tabId = fallback.id
        this.wsDebuggerUrl = fallback.webSocketDebuggerUrl
        this.connected = true
        console.log(`[CDP] Attached via fallback to target: ${fallback.id} (${fallback.url})`)
        return true
      }

      console.log('[CDP] No valid claude.ai page target found (ignored iframes)')
      this.connected = false
      return false
    } catch (err) {
      console.error('[CDP] Connection error:', err)
      this.connected = false
      return false
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false
  }

  getStatus(): SessionAdapterStatus {
    return this.connected ? 'connected' : 'offline'
  }

  private sendCdpCommand(wsUrl: string, method: string, params: any = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const { WebSocket } = globalThis as any || {}
      // If WebSocket is not globally available in Node or if we use raw http/ws, let's use global fetch or http upgrade if needed, or simple fetch for CDP HTTP endpoint if supported or dynamic import.
      // Actually Electron main process runs in Node environment where WebSocket is available in newer Node versions, or we can use CDP HTTP endpoint /json/protocol or evaluate expression via Runtime.evaluate over WebSocket or HTTP.
      // Wait, Node 20+ has global WebSocket. Let's verify or fallback to http POST if CDP supports HTTP endpoints or use WebSocket.
      try {
        const ws = new (globalThis as any).WebSocket(wsUrl)
        const id = Math.floor(Math.random() * 100000)
        let resolved = false
        ws.onopen = () => {
          ws.send(JSON.stringify({ id, method, params }))
        }
        ws.onmessage = (event: any) => {
          try {
            const data = JSON.parse(event.data)
            if (data.id === id) {
              resolved = true
              ws.close()
              if (data.error) reject(data.error)
              else resolve(data.result)
            }
          } catch {}
        }
        ws.onerror = (err: any) => {
          if (!resolved) { resolved = true; reject(err) }
        }
        setTimeout(() => {
          if (!resolved) { resolved = true; try { ws.close() } catch {} reject(new Error('CDP command timeout')) }
        }, 4000)
      } catch (err) {
        reject(err)
      }
    })
  }

  async sendMessage(text: string): Promise<{ ok: boolean; response?: string; error?: string }> {
    const isConn = await this.connect()
    if (!isConn || !this.wsDebuggerUrl) {
      return { ok: false, error: 'Claude.ai tab not connected or not found. Ensure port 9222 is active and a claude.ai tab is open.' }
    }

    console.log(`[CDP] Sending message to target ${this.tabId}: "${text}"`)
    try {
      // 1. Focus tab / bring to front
      await this.sendCdpCommand(this.wsDebuggerUrl, 'Page.bringToFront')

      // 2. Locate and focus input (ProseMirror / contenteditable) & insert text
      const evaluationCode = `
        (async () => {
          const el = document.querySelector('div.ProseMirror[contenteditable="true"]') ||
                     document.querySelector('[data-testid="chat-input"]') ||
                     document.querySelector('textarea');
          if (!el) return { success: false, error: 'Chat input element not found in Claude tab.' };
          el.focus();
          return { success: true, tag: el.tagName };
        })()
      `
      const evalRes = await this.sendCdpCommand(this.wsDebuggerUrl, 'Runtime.evaluate', { expression: evaluationCode, awaitPromise: true })
      if (!evalRes?.result?.value?.success) {
        return { ok: false, error: evalRes?.result?.value?.error || 'Could not locate chat input in Claude tab.' }
      }

      // 3. Insert text using Input.insertText for ProseMirror compatibility
      await this.sendCdpCommand(this.wsDebuggerUrl, 'Input.insertText', { text })

      // 4. Verify text appeared in DOM
      const verifyCode = `
        (() => {
          const el = document.querySelector('div.ProseMirror[contenteditable="true"]') ||
                     document.querySelector('[data-testid="chat-input"]') ||
                     document.querySelector('textarea');
          const val = el ? (el.innerText || el.value || '') : '';
          return { found: !!el, textMatch: val.length > 0 };
        })()
      `
      const verifyRes = await this.sendCdpCommand(this.wsDebuggerUrl, 'Runtime.evaluate', { expression: verifyCode })
      console.log('[CDP] DOM verification result:', verifyRes?.result?.value)

      // 5. Submit message by clicking send button or pressing Enter
      const submitCode = `
        (() => {
          const btn = document.querySelector('button[aria-label="Send message"]') ||
                      document.querySelector('button[data-testid="send-button"]') ||
                      document.querySelector('button.send-button');
          if (btn && !btn.disabled) {
            btn.click();
            return { submitted: true, method: 'button' };
          }
          const el = document.querySelector('div.ProseMirror[contenteditable="true"]') ||
                     document.querySelector('[data-testid="chat-input"]') ||
                     document.querySelector('textarea');
          if (el) {
            el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
            el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
            el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
            return { submitted: true, method: 'enter' };
          }
          return { submitted: false, error: 'Send button and input not found' };
        })()
      `
      const submitRes = await this.sendCdpCommand(this.wsDebuggerUrl, 'Runtime.evaluate', { expression: submitCode })
      console.log('[CDP] Submit result:', submitRes?.result?.value)

      if (!submitRes?.result?.value?.submitted) {
        return { ok: false, error: 'Found chat input, but failed to trigger send button or Enter key.' }
      }

      return {
        ok: true,
        response: `Successfully injected message into Claude.ai tab and submitted.`
      }
    } catch (err: any) {
      console.error('[CDP] Send message execution error:', err)
      // Retry connection once if websocket failed
      this.connected = false
      return { ok: false, error: `CDP communication error: ${err.message || err}` }
    }
  }

  async observeResponse(): Promise<string | null> {
    return null
  }

  async cancelRequest(): Promise<boolean> {
    return true
  }

  async focusTab(): Promise<boolean> {
    try {
      await this.requestJson(`/json/activate/${encodeURIComponent(this.tabId)}`)
      return true
    } catch {
      return false
    }
  }
}
