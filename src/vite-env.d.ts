interface Window {
  claudePool?: {
    openLogin: () => Promise<boolean>
    discoverTabs: () => Promise<Array<{ port: number; tabs: Array<{ id: string; url?: string; title?: string; type?: string }> }>>
    loadState: () => Promise<unknown>
    saveState: (state: unknown) => Promise<boolean>
    getUsageInfo: (tab: { port: number; id: string }) => Promise<{ usageText?: string }>
    focusTab: (tab: { port: number; id: string; url?: string }) => Promise<boolean>
    sendMessage: (payload: { port: number; id: string; text: string }) => Promise<{ ok: boolean; response?: string; error?: string }>
  }
}
