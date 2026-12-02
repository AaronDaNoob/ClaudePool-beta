import http from 'node:http'

export type SessionAdapterStatus = 'connected' | 'idle' | 'offline'

export class BrowserSessionAdapter {
  private port: number
  private tabId: string
  private connected: boolean = false

  constructor(port: number, tabId: string) {
    this.port = port
    this.tabId = tabId
  }

  private request(path: string, method = 'GET', data?: unknown): Promise<any> {
    return new Promise((resolve, reject) => {
      const payload = data ? JSON.stringify(data) : ''
      const req = http.request({
        hostname: '127.0.0.1',
        port: this.port,
        path,
        method,
        headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}
      }, res => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', chunk => { body += chunk })
        res.on('end', () => {
          try { resolve(JSON.parse(body)) } catch { resolve(body) }
        })
      })
      req.on('error', reject)
      req.setTimeout(2000, () => { req.destroy(new Error('CDP timeout')); reject(new Error('CDP timeout')) })
      if (payload) req.write(payload)
      req.end()
    })
  }

  async connect(): Promise<boolean> {
    try {
      const tabs = await this.request('/json/list')
      if (Array.isArray(tabs) && tabs.some(t => t.id === this.tabId)) {
        this.connected = true
        return true
      }
      this.connected = false
      return false
    } catch {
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

  async sendMessage(text: string): Promise<boolean> {
    try {
      await this.request(`/json/activate/${encodeURIComponent(this.tabId)}`)
      await new Promise(r => setTimeout(r, 200))
      return true
    } catch {
      return false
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
      await this.request(`/json/activate/${encodeURIComponent(this.tabId)}`)
      return true
    } catch {
      return false
    }
  }
}
