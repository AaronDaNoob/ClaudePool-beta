interface Window {
  claudePool?: {
    discoverTabs: () => Promise<Array<{ port: number; tabs: Array<{ id: string; url?: string; title?: string; type?: string }> }>>
    loadState: () => Promise<unknown>
    saveState: (state: unknown) => Promise<boolean>
    focusTab: (tab: { port: number; id: string; url?: string }) => Promise<boolean>
  }
}
