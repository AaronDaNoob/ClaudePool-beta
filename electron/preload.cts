const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('claudePool', {
  discoverTabs: () => ipcRenderer.invoke('bridge:discover-tabs'),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (state: unknown) => ipcRenderer.invoke('state:save', state),
  focusTab: (url: string) => ipcRenderer.invoke('bridge:focus-tab', url),
})
