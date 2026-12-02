const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('claudePool', {
  openLogin: () => ipcRenderer.invoke('bridge:open-login'),
  discoverTabs: () => ipcRenderer.invoke('bridge:discover-tabs'),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (state: unknown) => ipcRenderer.invoke('state:save', state),
  focusTab: (tab: { port: number; id: string; url?: string }) => ipcRenderer.invoke('bridge:focus-tab', tab),
})
