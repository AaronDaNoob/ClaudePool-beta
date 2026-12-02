import { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs/promises'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const statePath = path.join(app.getPath('userData'), 'state.json')
let win: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

function createWindow() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 1050, minHeight: 680, backgroundColor: '#0b0d10', title: 'ClaudePool', webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs') } })
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL)
  else win.loadFile(path.join(__dirname, '../dist-web/index.html'))
  win.on('close', (event) => { if (!isQuitting) { event.preventDefault(); win?.hide() } })
}

function requestJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = http.get(url, { timeout: 700 }, response => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { body += chunk })
      response.on('end', () => { try { resolve(JSON.parse(body)) } catch { reject(new Error('Invalid bridge response')) } })
    })
    request.on('error', reject)
    request.on('timeout', () => request.destroy(new Error('Bridge timeout')))
  })
}

app.whenReady().then(async () => {
  createWindow()
  tray = new Tray(nativeImage.createEmpty())
  tray.setToolTip('ClaudePool')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Show ClaudePool', click: () => win?.show() }, { type: 'separator' }, { label: 'Quit', click: () => { isQuitting = true; app.quit() } }]))
  tray.on('double-click', () => win?.show())
  globalShortcut.register('Control+Shift+P', () => { if (win?.isVisible()) win.hide(); else win?.show() })
  ipcMain.handle('bridge:discover-tabs', async () => {
    const ports = [9222, 9223, 9224, 9225]
    const results: Array<{ port: number; tabs: unknown[] }> = []
    for (const port of ports) { try { const tabs = await requestJson(`http://127.0.0.1:${port}/json/list`); if (Array.isArray(tabs)) results.push({ port, tabs: tabs.filter((tab: any) => typeof tab?.url === 'string' && /claude\.ai/i.test(tab.url)).map((tab: any) => ({ id: tab.id, url: tab.url, title: tab.title, type: tab.type })) }) } catch {} }
    return results
  })
  ipcMain.handle('bridge:focus-tab', async (_, tab: { port: number; id: string; url?: string }) => {
    if (!Number.isInteger(tab?.port) || typeof tab?.id !== 'string') return false
    try { await requestJson(`http://127.0.0.1:${tab.port}/json/activate/${encodeURIComponent(tab.id)}`); return true } catch { return false }
  })
  ipcMain.handle('state:load', async () => { try { return JSON.parse(await fs.readFile(statePath, 'utf8')) } catch { return null } })
  ipcMain.handle('state:save', async (_, state: unknown) => { await fs.mkdir(path.dirname(statePath), { recursive: true }); await fs.writeFile(statePath, JSON.stringify(state), 'utf8'); return true })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('will-quit', () => globalShortcut.unregisterAll())
