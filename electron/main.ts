import path from 'node:path'
import { BrowserSessionAdapter } from './adapter.js'
const electron = require('electron') as typeof import('electron')
const { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, shell } = electron
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import http from 'node:http'
import { spawn } from 'node:child_process'
const electronDir = __dirname
const statePath = path.join(app.getPath('userData'), 'state.json')
const allowedPorts = new Set([9222, 9223, 9224, 9225])
let win: InstanceType<typeof BrowserWindow> | null = null
let tray: InstanceType<typeof Tray> | null = null
let isQuitting = false
let saveQueue = Promise.resolve()

function createWindow() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 420, minHeight: 520, backgroundColor: '#0b0d10', title: 'ClaudePool', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(electronDir, 'preload.cjs') } })
  const startUrl = process.env.ELECTRON_START_URL
  if (startUrl && /^http:\/\/127\.0\.0\.1:5173\/?$/.test(startUrl)) win.loadURL(startUrl)
  else if (process.env.VITE_DEV_SERVER_URL && /^http:\/\/127\.0\.0\.1:5173\/?$/.test(process.env.VITE_DEV_SERVER_URL)) win.loadURL(process.env.VITE_DEV_SERVER_URL)
  else win.loadFile(path.join(electronDir, '../dist-web/index.html'))
  win.on('close', (event: Electron.Event) => { if (!isQuitting) { event.preventDefault(); win?.hide() } })
}

function requestText(url: string): Promise<string> {
  if (!url.startsWith('http://127.0.0.1:')) return Promise.reject(new Error('Only localhost bridge requests are allowed'))
  return new Promise((resolve, reject) => {
    const request = http.get(url, { timeout: 1500 }, response => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { body += chunk })
      response.on('end', () => { if (response.statusCode && response.statusCode >= 400) reject(new Error(`Bridge returned ${response.statusCode}`)); else resolve(body) })
    })
    request.on('error', reject)
    request.on('timeout', () => request.destroy(new Error('Bridge timeout')))
  })
}

function requestJson(url: string): Promise<unknown> {
  return requestText(url).then(body => { try { return JSON.parse(body) } catch { throw new Error('Invalid bridge response') } })
}

function createCdpTab(port: number, targetUrl: string): Promise<unknown> {
  if (!allowedPorts.has(port) || !/^https:\/\/claude\.ai(?:\/|$)/i.test(targetUrl)) return Promise.reject(new Error('Invalid browser tab request'))
  return new Promise((resolve, reject) => {
    const request = http.request(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(targetUrl)}`, { method: 'PUT', timeout: 1500 }, response => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { body += chunk })
      response.on('end', () => { if (response.statusCode && response.statusCode >= 400) reject(new Error(`Bridge returned ${response.statusCode}`)); else { try { resolve(JSON.parse(body)) } catch { resolve(body) } } })
    })
    request.on('error', reject)
    request.on('timeout', () => request.destroy(new Error('Bridge timeout')))
    request.end()
  })
}

function isTrustedSender(event: Electron.IpcMainInvokeEvent) {
  return Boolean(win && event.sender.id === win.webContents.id)
}

app.whenReady().then(async () => {
  createWindow()
  win?.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win?.webContents.on('will-navigate', event => event.preventDefault())
  const trayIcon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVR42mNkYGD4z0AEYBxVSFUBYqgKQ0QGgHAAABQABJzQqNwAAAABJRU5ErkJggg==')
  tray = new Tray(trayIcon)
  tray.setToolTip('ClaudePool')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Show ClaudePool', click: () => win?.show() }, { type: 'separator' }, { label: 'Quit', click: () => { isQuitting = true; app.quit() } }]))
  tray.on('double-click', () => win?.show())
  globalShortcut.register('Control+Shift+P', () => { if (win?.isVisible()) win.hide(); else win?.show() })
  ipcMain.handle('bridge:open-login', async event => {
    if (!isTrustedSender(event)) return false
    const profile = path.join(app.getPath('userData'), `ChromeProfile_${Date.now()}`)
    await fs.mkdir(profile, { recursive: true })
    const candidates = [
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    ]
    const executable = candidates.find(candidate => fsSync.existsSync(candidate))
    if (!executable) return false
    // Use an incremental or random debugging port if 9222 is busy, or launch on 9222/next available
    const ports = [9222, 9223, 9224, 9225]
    let chosenPort: number | null = null
    for (const p of ports) {
      try {
        await requestText(`http://127.0.0.1:${p}/json/version`)
      } catch {
        chosenPort = p
        break
      }
    }
    if (chosenPort === null) return false
    const child = spawn(executable, [`--remote-debugging-port=${chosenPort}`, `--user-data-dir=${profile}`, '--new-window', 'https://claude.ai'], { detached: true, stdio: 'ignore', windowsHide: false })
    child.unref()
    for (let attempt = 0; attempt < 12; attempt += 1) {
      try {
        const targets = await requestJson(`http://127.0.0.1:${chosenPort}/json`)
        if (Array.isArray(targets)) return true
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    return true
  })
  ipcMain.handle('bridge:discover-tabs', async event => {
    if (!isTrustedSender(event)) return []
    const ports = [...allowedPorts]
    const results: Array<{ port: number; tabs: Array<{ id: string; url?: string; title?: string; type?: string }> }> = []
    const seenIds = new Set<string>()
    for (const port of ports) {
      try {
        const targets = await requestJson(`http://127.0.0.1:${port}/json`)
        if (Array.isArray(targets)) {
          const validTabs = targets
            .filter((t: any) => 
              t?.type === 'page' && 
              typeof t?.url === 'string' && 
              t.url.startsWith('https://claude.ai/') && 
              !/isolated-segment\.html/i.test(t.url)
            )
            .filter((t: any) => {
              if (seenIds.has(t.id)) return false
              seenIds.add(t.id)
              return true
            })
            .map((t: any) => ({ id: t.id, url: t.url, title: t.title, type: t.type }))
          if (validTabs.length > 0) {
            results.push({ port, tabs: validTabs })
          }
        }
      } catch {}
    }
    return results
  })
  ipcMain.handle('bridge:get-usage', async (event, tab: { port: number; id: string }) => {
    if (!isTrustedSender(event)) return {}
    if (!Number.isInteger(tab?.port) || !allowedPorts.has(tab.port) || typeof tab?.id !== 'string') return {}
    const adapter = new BrowserSessionAdapter(tab.port, tab.id)
    return await adapter.getUsageInfo()
  })
  ipcMain.handle('bridge:send-message', async (event, payload: { port: number; id: string; text: string }) => {
    if (!isTrustedSender(event)) return { ok: false, response: null, error: 'Unauthorized sender' }
    if (!Number.isInteger(payload?.port) || !allowedPorts.has(payload.port) || typeof payload?.id !== 'string') return { ok: false, response: null, error: 'Invalid port or tab ID' }
    const adapter = new BrowserSessionAdapter(payload.port, payload.id)
    const result = await adapter.sendMessage(payload.text)
    return result
  })
  ipcMain.handle('state:load', async event => {
    if (!isTrustedSender(event)) return null
    try {
      const raw = await fs.readFile(statePath, 'utf8')
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : null
    } catch { return null }
  })
  ipcMain.handle('state:save', async (event, state: unknown) => {
    if (!isTrustedSender(event)) return false
    if (!state || typeof state !== 'object') return false
    saveQueue = saveQueue.then(async () => {
      await fs.mkdir(path.dirname(statePath), { recursive: true })
      const temporaryPath = `${statePath}.${process.pid}.tmp`
      await fs.writeFile(temporaryPath, JSON.stringify(state), 'utf8')
      try { await fs.rename(temporaryPath, statePath) } catch { await fs.writeFile(statePath, JSON.stringify(state), 'utf8'); await fs.rm(temporaryPath, { force: true }) }
    })
    await saveQueue
    return true
  })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('will-quit', () => globalShortcut.unregisterAll())
