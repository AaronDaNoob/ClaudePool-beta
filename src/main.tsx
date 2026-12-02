import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUp, Bell, Check, CircleHelp, Clock3, Command, Copy, CornerDownLeft, ExternalLink,
  MessageSquare, Moon, PanelLeftClose, Plus, Radio, RefreshCw, Search, Settings,
  Square, Sun, Trash2, Users, X,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import 'highlight.js/styles/github-dark.css'
import './polish.css'

/* ───────────────────────── types ───────────────────────── */

type Status = 'connected' | 'idle' | 'offline'
type View = 'chat' | 'sessions' | 'routing' | 'usage' | 'settings'
type Session = { id: string; label: string; browser: string; profile: string; status: Status; active: string; availability: string; color: string; latency: string; tabIds?: string[]; tabLabels?: Record<string, string>; tabColors?: Record<string, string>; sendTab?: string; receiveTab?: string }
type Message = { role: 'user' | 'assistant'; content: string; time: string }
type Archived = { id: string; title: string; time: string; messages: Message[] }
type Prefs = { startup: boolean; tray: boolean; enterToSend: boolean; theme: 'dark' | 'light' }
type AppEvent = { id: string; text: string; time: string }
type Tab = { id: string; url?: string; title?: string; type?: string }
type Discovery = Array<{ port: number; tabs: Tab[] }>

/* ───────────────────────── data ───────────────────────── */

const PALETTE = ['#d97757', '#8b9cf6', '#62c7a7', '#e0b05c', '#c78bd9', '#6cb8e6']
const BROWSERS = ['Chrome', 'Edge', 'Firefox', 'Brave']

const initialSessions: Session[] = [
  { id: 'work', label: 'Work · Claude Pro', browser: 'Chrome', profile: 'Work', status: 'offline', active: 'Not detected', availability: 'Add a Claude tab', color: '#d97757', latency: '—' },
  { id: 'personal', label: 'Personal · Claude Max', browser: 'Edge', profile: 'Personal', status: 'offline', active: 'Not detected', availability: 'Add a Claude tab', color: '#8b9cf6', latency: '—' },
  { id: 'research', label: 'Research lab', browser: 'Chrome', profile: 'Research', status: 'offline', active: 'Not detected', availability: 'Add a Claude tab', color: '#62c7a7', latency: '—' },
  { id: 'archive', label: 'Archive account', browser: 'Edge', profile: 'Archive', status: 'offline', active: '2 days ago', availability: 'Browser closed', color: '#8b929d', latency: '—' },
]

const initialMessages: Record<string, Message[]> = {
  work: [{ role: 'assistant', content: 'Good morning. I’m connected to your **Work · Claude Pro** browser session. What are we building today?', time: '09:41' }],
  personal: [{ role: 'assistant', content: 'Your personal Claude session is ready. I’ll keep this conversation separate from your other browser profiles.', time: 'Yesterday' }],
  research: [{ role: 'assistant', content: 'Research lab is online and ready for a new conversation.', time: 'Mon' }],
  archive: [],
}

const defaultPrefs: Prefs = { startup: true, tray: true, enterToSend: true, theme: 'dark' }
const STORE_KEY = 'claudepool-state-v2'

const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const statusLabel = (s: Status) => (s === 'connected' ? 'Connected' : s === 'idle' ? 'Idle' : 'Offline')
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

/* only real claude.ai pages: drop iframes such as isolated-segment.html */
const cleanDiscovery = (d: Discovery): Discovery => d.map(i => ({ ...i, tabs: i.tabs.filter(t => (t.type ? t.type === 'page' : true) && !t.url?.includes('isolated-segment')) }))

function Spark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7" />
    </svg>
  )
}

/* ───────────────────────── app ───────────────────────── */

function App() {
  const [view, setView] = useState<View>('chat')
  const [sessions, setSessions] = useState<Session[]>(initialSessions)
  const [activeId, setActiveId] = useState('work')
  const [messages, setMessages] = useState(initialMessages)
  const [history, setHistory] = useState<Record<string, Archived[]>>({})
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs)
  const [events, setEvents] = useState<AppEvent[]>([{ id: 'e0', text: 'Bridge started and listening on localhost', time: nowTime() }])
  const [unread, setUnread] = useState(1)
  const [discovery, setDiscovery] = useState<Discovery>([])
  useEffect(() => {
    const rename = (event: Event) => { const detail = (event as CustomEvent<{key:string;name:string}>).detail; setTabNames(current => ({ ...current, [detail.key]: detail.name })) }
    window.addEventListener('claudepool:rename-tab', rename)
    return () => window.removeEventListener('claudepool:rename-tab', rename)
  }, [])
  useEffect(() => {
    const detectedIds = new Set(discovery.flatMap(item => item.tabs.map(tab => tab.id)))
    setSessions(current => current.map(session => {
      const linked = session.tabIds?.some(tabKey => detectedIds.has(tabKey.split(':').slice(1).join(':')))
      if (linked) return { ...session, status: 'connected', active: 'Just now', availability: 'Ready' }
      if (session.tabIds?.length || session.availability === 'Ready' || session.status === 'connected') return { ...session, status: 'offline', availability: 'Add a Claude tab', latency: '—' }
      return session
    }))
  }, [discovery])
  const [usageMap, setUsageMap] = useState<Record<string, string>>({})
  const [tabColors, setTabColors] = useState<Record<string, string>>({})
  const [tabNames, setTabNames] = useState<Record<string, string>>({})
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({})
  const setSessionTab = (sessionId: string, kind: 'sendTab' | 'receiveTab', key: string) => setSessions(current => current.map(session => session.id === sessionId ? { ...session, [kind]: key, tabIds: Array.from(new Set([...(session.tabIds || []), key])) } : session))
  useEffect(() => {
    const fetchUsage = async () => {
      if (!window.claudePool) return
      for (const item of discovery) {
        for (const t of item.tabs) {
          try {
            const res = await window.claudePool.getUsageInfo({ port: item.port, id: t.id })
            if (res?.usageText) {
              setUsageMap(m => ({ ...m, [`${item.port}:${t.id}`]: res.usageText! }))
            }
          } catch {}
        }
      }
    }
    void fetchUsage()
    const t = setInterval(fetchUsage, 15000)
    return () => clearInterval(t)
  }, [discovery])
  const [scanning, setScanning] = useState(false)
  const [checking, setChecking] = useState(false)
  const [lastSync, setLastSync] = useState(Date.now())
  const [draft, setDraft] = useState('')
  const [isGenerating, setGenerating] = useState(false)
  const [sidebar, setSidebar] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [toasts, setToasts] = useState<{ id: string; text: string }[]>([])
  const [modal, setModal] = useState<null | 'register' | 'palette' | 'help' | 'bell'>(null)
  const replyTimer = useRef<number | null>(null)

  const active = useMemo(() => sessions.find(s => s.id === activeId) ?? sessions[0], [sessions, activeId])
  const activeMessages = messages[active.id] ?? []

  const toast = useCallback((text: string) => {
    const id = uid('t')
    setToasts(t => [...t, { id, text }])
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 2800)
  }, [])
  const logEvent = useCallback((text: string) => {
    setEvents(e => [{ id: uid('e'), text, time: nowTime() }, ...e].slice(0, 20))
    setUnread(n => n + 1)
  }, [])

  /* persistence: bridge if present, otherwise localStorage */
  useEffect(() => {
    const apply = (state: any) => {
      if (state?.sessions) setSessions(state.sessions)
      if (state?.messages) setMessages(state.messages)
      if (state?.tabColors) setTabColors(state.tabColors)
      if (state?.tabNames) setTabNames(state.tabNames)
      if (state?.expandedSessions) setExpandedSessions(state.expandedSessions)
      if (state?.activeId) setActiveId(state.activeId)
      if (state?.history) setHistory(state.history)
      if (state?.prefs) setPrefs({ ...defaultPrefs, ...state.prefs })
    }
    const done = () => setLoaded(true)
    if (window.claudePool) {
      window.claudePool.loadState().then(apply).catch(() => {}).finally(done)
    } else {
      try { apply(JSON.parse(localStorage.getItem(STORE_KEY) || 'null')) } catch { /* ignore */ }
      done()
    }
  }, [])
  useEffect(() => {
    if (!loaded) return
    const state = { activeId, messages, sessions, history, prefs, tabColors, tabNames, expandedSessions }
    if (window.claudePool) void window.claudePool.saveState(state)
    else try { localStorage.setItem(STORE_KEY, JSON.stringify(state)) } catch { /* ignore */ }
  }, [loaded, activeId, messages, sessions, history, prefs, tabColors, tabNames, expandedSessions])

  useEffect(() => { document.documentElement.dataset.theme = prefs.theme }, [prefs.theme])
  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      if (cancelled || scanning || !window.claudePool) return
      try { const result = await window.claudePool.discoverTabs(); if (!cancelled) { setDiscovery(cleanDiscovery(result || [])); setLastSync(Date.now()) } } catch { /* bridge may be unavailable */ }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 5000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [scanning])

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setModal(m => (m === 'palette' ? null : 'palette')) }
      else if (e.key === 'Escape') setModal(null)
      else if (e.key === '?' && !typing) setModal('help')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* actions */
  const patchSession = (id: string, patch: Partial<Session>) => setSessions(cur => cur.map(s => (s.id === id ? { ...s, ...patch } : s)))

  const scanBridge = async () => {
    setScanning(true)
    try {
      if (!window.claudePool) {
        toast('Desktop bridge not available in this window')
      } else {
        const profileId = `claude-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
        const opened = await window.claudePool.openLogin({ profileId })
        if (opened) toast('Opened a new Chrome Claude login window — sign in there')
        else toast('Could not open Chrome. Check that Google Chrome is installed.')
        const res = cleanDiscovery((await window.claudePool.discoverTabs()) || [])
        setDiscovery(res)
      }
      setLastSync(Date.now())
    } catch { toast('Could not open a new Chrome login window') }
    finally { setScanning(false) }
  }

  const checkConnection = async () => {
    if (checking) return
    const tabKey = active.sendTab || active.receiveTab
    const [portText, id] = tabKey ? tabKey.split(':') : []
    const port = portText ? Number(portText) : NaN
    if (!window.claudePool || !Number.isInteger(port) || !id) { toast(`${active.label} has no selected Claude tab`); return }
    setChecking(true)
    const result = await window.claudePool.pingTab({ port, id })
    if (result.ok) { patchSession(active.id, { status: 'connected', latency: `${result.ms ?? 0} ms`, active: 'Just now', availability: 'Ready' }); toast(`${active.label} responded in ${result.ms ?? 0} ms`) }
    else { patchSession(active.id, { status: 'offline', latency: '—', availability: 'Re-link a Claude tab' }); toast(result.error || 'Selected Claude tab is unavailable') }
    setLastSync(Date.now())
    setChecking(false)
  }

  const focusTab = (port: number, tab: Tab) => {
    if (!window.claudePool) return toast('Desktop bridge not available in this window')
    void window.claudePool.focusTab({ port, id: tab.id, url: tab.url })
  }
  const focusClaudeTab = () => {
    const found = discovery.flatMap(i => i.tabs.map(t => ({ port: i.port, ...t }))).find(t => t.url?.includes('claude.ai'))
    if (found) focusTab(found.port, found)
    else toast('No Claude tab detected yet — scan browsers first')
  }
  const migrateToTab = async (port: number, tab: Tab) => {
    const transcript = activeMessages.map(message => `${message.role === 'user' ? 'User' : 'Claude'}: ${message.content}`).join('\\n\\n')
    const context = transcript ? `Conversation context from ClaudePool:\\n\\n${transcript}` : ''
    const result = window.claudePool && context ? await window.claudePool.insertDraft({ port, id: tab.id, text: context }) : { ok: false }
    if (!result.ok) await navigator.clipboard?.writeText(context)
    focusTab(port, tab)
    patchSession(active.id, { sendTab: `${port}:${tab.id}`, receiveTab: `${port}:${tab.id}`, tabIds: Array.from(new Set([...(active.tabIds || []), `${port}:${tab.id}`])) })
    toast(result.ok ? 'Conversation context inserted into the selected Claude tab.' : 'Context copied to clipboard; focus the selected tab and paste it.')
  }

  const registerSession = (label: string, browser: string, profile: string, tabIds: string[] = []) => {
    const id = uid('session')
    const name = label.trim() || `${browser} session`
    setSessions(cur => [...cur, { id, label: name, browser, profile: profile.trim() || 'Default', status: 'connected', active: 'Just now', availability: 'Ready', color: PALETTE[cur.length % PALETTE.length], latency: '—', tabIds, tabLabels: {}, tabColors: {}, sendTab: tabIds[0], receiveTab: tabIds[0] }])
    setActiveId(id); setView('chat'); setModal(null)
    logEvent(`Registered session “${name}” with ${tabIds.length} tab(s)`); toast(`Registered ${name}`)
  }

  const removeSession = (id: string) => {
    const s = sessions.find(x => x.id === id)
    if (!s) return

    if (!window.confirm(`Remove “${s.label}”? Its local conversations will be deleted.`)) return
    const rest = sessions.filter(x => x.id !== id)
    setSessions(rest)
    setMessages(m => { const { [id]: _, ...r } = m; return r })
    setHistory(h => { const { [id]: _, ...r } = h; return r })
    if (activeId === id) { if (rest.length > 0) setActiveId(rest[0].id); else setView('sessions') }
    logEvent(`Removed session “${s.label}”`)
  }

  const selectSession = (id: string, goChat = true) => {
    if (replyTimer.current) { clearTimeout(replyTimer.current); replyTimer.current = null; setGenerating(false) }
    setActiveId(id)
    if (goChat) setView('chat')
  }

  const newConversation = () => {
    const cur = messages[active.id] ?? []
    const firstUser = cur.find(m => m.role === 'user')
    if (firstUser) {
      const entry: Archived = { id: uid('h'), title: firstUser.content.slice(0, 48), time: nowTime(), messages: cur }
      setHistory(h => ({ ...h, [active.id]: [entry, ...(h[active.id] ?? [])].slice(0, 25) }))
    }
    setMessages(m => ({ ...m, [active.id]: [] }))
    if (replyTimer.current) { clearTimeout(replyTimer.current); replyTimer.current = null }
    setGenerating(false)
  }

  const restoreConversation = (h: Archived) => {
    setMessages(m => ({ ...m, [active.id]: h.messages }))
    setHistory(cur => ({ ...cur, [active.id]: (cur[active.id] ?? []).filter(x => x.id !== h.id) }))
  }
  const openConversation = (sessionId: string, conversation: Archived) => {
    setActiveId(sessionId)
    setMessages(current => ({ ...current, [sessionId]: conversation.messages }))
    setHistory(current => ({ ...current, [sessionId]: (current[sessionId] ?? []).filter(item => item.id !== conversation.id) }))
    setView('chat')
  }

  const send = async () => {
    const text = draft.trim()
    if (!text || isGenerating) return
    if (active.status === 'offline') return toast(`${active.label} is offline — messages can’t be sent`)
    const id = active.id
    setDraft('')
    setMessages(m => ({ ...m, [id]: [...(m[id] ?? []), { role: 'user', content: text, time: nowTime() }] }))
    patchSession(id, { active: 'Just now' })
    setGenerating(true)
    try {
      const tabKey = active.sendTab
      const [portStr, tabId] = tabKey ? tabKey.split(':') : []
      const port = portStr ? parseInt(portStr, 10) : NaN
      const detected = (!isNaN(port) && tabId && discovery.some(item => item.port === port && item.tabs.some(tab => tab.id === tabId)))
        ? { port, id: tabId }
        : null

      if (window.claudePool && detected) {
        const res = await window.claudePool.sendMessage({ port: detected.port, id: detected.id, text })
        if (res?.ok) {
          if (res.response) setMessages(m => ({ ...m, [id]: [...(m[id] ?? []), { role: 'assistant', time: nowTime(), content: res.response! }] }))
          else toast('Sent, but no reply was captured from the selected Claude tab.')
        } else {
          const err = res?.error || 'Failed to deliver message to Claude tab.'
          toast(err)
          setMessages(m => ({ ...m, [id]: [...(m[id] ?? []), { role: 'assistant', time: nowTime(), content: `**Error:** ${err}` }] }))
        }
      } else {
        toast('No connected Claude tab found. Please scan or add a Claude tab first.')
        setMessages(m => ({ ...m, [id]: [...(m[id] ?? []), { role: 'assistant', time: nowTime(), content: `**Error:** No connected Claude browser tab found on port 9222.` }] }))
      }
    } catch (e: any) {
      toast(`Communication error: ${e?.message || e}`)
      setMessages(m => ({ ...m, [id]: [...(m[id] ?? []), { role: 'assistant', time: nowTime(), content: `**Error:** Communication failure with browser session.` }] }))
    } finally {
      setGenerating(false); replyTimer.current = null
    }
  }
  const stop = () => { if (replyTimer.current) clearTimeout(replyTimer.current); replyTimer.current = null; setGenerating(false) }

  const ctx = { sessions, active, selectSession, patchSession, setSessionTab: (kind: 'sendTab' | 'receiveTab', key: string) => setSessionTab(active.id, kind, key) }

  return (
    <div className="app-shell">
      <aside className={sidebar ? 'sidebar' : 'sidebar collapsed'}>
        <div className="brand">
          <div className="brand-mark"><Spark size={22} /></div>
          {sidebar && <span>ClaudePool</span>}
        </div>
        {sidebar && <div className="workspace-label">Workspace <button onClick={() => setSidebar(false)} aria-label="Collapse sidebar"><PanelLeftClose size={14} /></button></div>}
        <nav>
          <NavItem icon={<MessageSquare size={17} />} label="Conversations" active={view === 'chat'} onClick={() => setView('chat')} show={sidebar} />
          <NavItem icon={<Users size={17} />} label="Sessions" active={view === 'sessions'} onClick={() => setView('sessions')} show={sidebar} />
          <NavItem icon={<Radio size={17} />} label="Routing" active={view === 'routing'} onClick={() => setView('routing')} show={sidebar} />
           <NavItem icon={<Clock3 size={17} />} label="Usage" active={view === 'usage'} onClick={() => setView('usage')} show={sidebar} />
          {!sidebar && <NavItem icon={<Settings size={17} />} label="Settings" active={view === 'settings'} onClick={() => setView('settings')} show={false} />}
        </nav>
        {sidebar && <>
          <div className="section-label">Sessions <button className="icon-btn" onClick={() => setModal('register')} aria-label="Register session"><Plus size={14} /></button></div>
<div className="session-list">
             {sessions.map(s => <div className="session-group" key={s.id}><button className={'mini-session ' + (s.id === active.id ? 'selected' : '')} onClick={() => { selectSession(s.id); setExpandedSessions(current => ({ ...current, [s.id]: !current[s.id] })) }}><span className={'status-dot ' + s.status} /><span className="truncate">{s.label}</span><span className="session-count">{(history[s.id] ?? []).length || ''}</span></button>{expandedSessions[s.id] && (history[s.id] ?? []).slice(0, 6).map(conversation => <button className="conversation-nav-item" key={conversation.id} title={conversation.title} onClick={() => openConversation(s.id, conversation)}><MessageSquare size={12} /><span>{conversation.title}</span></button>)}</div>)}
           </div>
          <div className="sidebar-bottom">
            <button className={view === 'settings' ? 'on' : ''} onClick={() => setView('settings')}><Settings size={16} /> Settings</button>
            <button onClick={() => setModal('help')}><CircleHelp size={16} /> Help &amp; shortcuts <span className="shortcut">?</span></button>
            
          </div>
        </>}
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumbs">
            {!sidebar && <button className="icon-btn" onClick={() => setSidebar(true)} aria-label="Expand sidebar"><PanelLeftClose size={16} style={{ transform: 'scaleX(-1)' }} /></button>}
            <strong>{view === 'chat' ? 'Conversations' : view[0].toUpperCase() + view.slice(1)}</strong>
          </div>
          <div className="top-actions">
            <button className="connection-pill" onClick={() => void scanBridge()} disabled={scanning}>
              <span className="live-dot" /> {scanning ? 'Checking…' : 'Bridge online'}
            </button>
            <div className="pop-anchor">
              <button className="icon-btn" aria-label="Notifications" onClick={() => { setModal(modal === 'bell' ? null : 'bell'); setUnread(0) }}>
                <Bell size={17} />{unread > 0 && <i className="badge-dot" />}
              </button>
              {modal === 'bell' && <>
                <div className="popover-dismiss" onClick={() => setModal(null)} />
                <div className="popover right">
                  <div className="popover-title">Activity</div>
                  {events.map(e => <div className="popover-item static" key={e.id}><span>{e.text}</span><small>{e.time}</small></div>)}
                </div>
              </>}
            </div>
            <button className="icon-btn" aria-label="Search (Ctrl+K)" onClick={() => setModal('palette')}><Search size={17} /></button>
          </div>
        </header>

        {view === 'chat' && <ChatView {...ctx} messages={activeMessages} draft={draft} setDraft={setDraft} send={send} stop={stop}
          isGenerating={isGenerating} newConversation={newConversation} history={history[active.id] ?? []} restore={restoreConversation}
          checking={checking} checkConnection={() => void checkConnection()} focusClaudeTab={focusClaudeTab} migrateToTab={migrateToTab} discovery={discovery} enterToSend={prefs.enterToSend} />}
        {view === 'sessions' && <SessionsView {...ctx} onRegister={() => setModal('register')} onScan={() => void scanBridge()} scanning={scanning}
          discovery={discovery} focusTab={focusTab} onRemove={removeSession} lastSync={lastSync} tabColors={tabColors} tabNames={tabNames} />}
        {view === 'routing' && <RoutingView {...ctx} messages={messages} />}
        {view === 'usage' && <UsageView discovery={discovery} usageMap={usageMap} focusTab={focusTab} />}
        {view === 'settings' && <SettingsView prefs={prefs} setPrefs={setPrefs} onReset={() => {
          if (!window.confirm('Reset all local sessions, conversations and settings?')) return
          setSessions(initialSessions); setMessages(initialMessages); setHistory({}); setPrefs(defaultPrefs); setActiveId('work'); toast('Local data reset')
        }} />}
      </main>

      {modal === 'register' && <RegisterModal discovery={discovery} usageMap={usageMap} onClose={() => setModal(null)} onSubmit={(label, browser, profile, tabIds, tabLabels) => { registerSession(label, browser, profile, tabIds); setSessions(current => current.map(session => session.label === (label || 'Claude session') ? { ...session, tabLabels } : session)) }} onFocus={focusTab} />}
      {modal === 'help' && <HelpModal onClose={() => setModal(null)} />}
      {modal === 'palette' && <PaletteModal onClose={() => setModal(null)} items={[
        ...(['chat', 'sessions', 'routing', 'settings'] as View[]).map(v => ({ id: 'v-' + v, label: `Go to ${v === 'chat' ? 'Conversations' : v[0].toUpperCase() + v.slice(1)}`, hint: 'View', run: () => setView(v) })),
        ...sessions.map(s => ({ id: 's-' + s.id, label: `Switch to ${s.label}`, hint: statusLabel(s.status), run: () => selectSession(s.id) })),
        { id: 'a-new', label: 'New conversation', hint: 'Action', run: () => { setView('chat'); newConversation() } },
        { id: 'a-reg', label: 'Register session…', hint: 'Action', run: () => setModal('register') },
        { id: 'a-scan', label: 'Scan browsers', hint: 'Action', run: () => void scanBridge() },
        { id: 'a-theme', label: `Switch to ${prefs.theme === 'dark' ? 'light' : 'dark'} theme`, hint: 'Action', run: () => setPrefs(p => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' })) },
      ]} />}

      <div className="toasts" aria-live="polite">{toasts.map(t => <div className="toast" key={t.id}><Check size={14} /> {t.text}</div>)}</div>
    </div>
  )
}

/* ───────────────────────── shared bits ───────────────────────── */

type Ctx = { sessions: Session[]; active: Session; selectSession: (id: string, goChat?: boolean) => void; patchSession: (id: string, p: Partial<Session>) => void }

function NavItem({ icon, label, active, onClick, show }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void; show: boolean }) {
  return <button className={'nav-item ' + (active ? 'active' : '')} onClick={onClick} title={label} aria-label={label}>{icon}{show && <span>{label}</span>}</button>
}
function Detail({ label, value }: { label: string; value: string }) { return <div className="detail"><span>{label}</span><strong>{value}</strong></div> }
function Stat({ label, value }: { label: string; value: string }) { return <div className="stat"><span>{label}</span><strong>{value}</strong></div> }

function MessageBubble({ message }: { message: Message }) {
  const [copied, setCopied] = useState(false)
  const copy = () => { void navigator.clipboard?.writeText(message.content); setCopied(true); setTimeout(() => setCopied(false), 1200) }
  return (
    <div className={'message ' + message.role}>
      <div className="message-body">
        <div className="message-meta">
          <span>{message.time}</span>
          <button className="copy-btn" onClick={copy} aria-label="Copy message">{copied ? <Check size={13} /> : <Copy size={13} />}</button>
        </div>
        <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>{message.content}</ReactMarkdown></div>
      </div>
    </div>
  )
}

/* ───────────────────────── chat ───────────────────────── */

function ChatView(p: Ctx & {
  messages: Message[]; draft: string; setDraft: (s: string) => void; send: () => void; stop: () => void; isGenerating: boolean
  newConversation: () => void; history: Archived[]; restore: (h: Archived) => void; checking: boolean; checkConnection: () => void
  focusClaudeTab: () => void; migrateToTab: (port: number, tab: Tab) => void; discovery: Discovery; setSessionTab: (kind: 'sendTab' | 'receiveTab', key: string) => void; enterToSend: boolean
}) {
  const { active, messages, draft, setDraft, isGenerating } = p
  const [showHistory, setShowHistory] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const offline = active.status === 'offline'
  const firstUser = messages.find(m => m.role === 'user')
  const title = firstUser ? firstUser.content.slice(0, 60) : 'Untitled conversation'

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }) }, [messages.length, isGenerating, active.id])
  useEffect(() => { const el = area.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 168) + 'px' }, [draft])
  useEffect(() => { area.current?.focus() }, [active.id])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    const wantsSend = p.enterToSend ? !e.shiftKey : e.ctrlKey || e.metaKey
    if (wantsSend) { e.preventDefault(); p.send() }
  }

  return (
    <div className="chat-layout">
      <section className={'conversation' + (messages.length === 0 ? ' is-empty' : '')}>
        <div className="conversation-head">
          <div className="head-text">
            
            <h1 className="truncate" title={title}>{title}</h1>
<select className="session-select" value={active.id} onChange={e => p.selectSession(e.target.value, false)} aria-label="Active session">
               {p.sessions.map(s => <option value={s.id} key={s.id}>{s.label}{s.status === 'offline' ? ' (offline)' : ''}</option>)}
             </select>
             <div className="chat-tab-selectors"><label>Send<select value={active.sendTab || ''} onChange={e => p.setSessionTab('sendTab', e.target.value)}><option value="">Choose tab</option>{p.discovery.flatMap(item => item.tabs.map(tab => <option key={`${item.port}:${tab.id}`} value={`${item.port}:${tab.id}`}>{tab.title || 'Claude tab'} · {item.port}</option>))}</select></label><label>Receive<select value={active.receiveTab || active.sendTab || ''} onChange={e => p.setSessionTab('receiveTab', e.target.value)}><option value="">Choose tab</option>{p.discovery.flatMap(item => item.tabs.map(tab => <option key={`${item.port}:${tab.id}`} value={`${item.port}:${tab.id}`}>{tab.title || 'Claude tab'} · {item.port}</option>))}</select></label></div>
          </div>
          <div className="head-actions pop-anchor">
            <button className="secondary-btn" onClick={p.newConversation} disabled={messages.length === 0}><Plus size={15} /> New conversation</button>
            <button className="secondary-btn" onClick={() => setShowHistory(v => !v)}><Clock3 size={15} /> History{p.history.length > 0 && <span className="count">{p.history.length}</span>}</button>
            {showHistory && <>
              <div className="popover-dismiss" onClick={() => setShowHistory(false)} />
              <div className="popover right">
                <div className="popover-title">Previous conversations</div>
                {p.history.length === 0 && <div className="popover-empty">Nothing here yet. Start a new conversation and the current one is saved.</div>}
                {p.history.map(h => <button className="popover-item" key={h.id} onClick={() => { p.restore(h); setShowHistory(false) }}><span className="truncate">{h.title}</span><small>{h.time}</small></button>)}
              </div>
            </>}
          </div>
        </div>

        <div className="message-scroller" ref={scroller}>
          {messages.length === 0
            ? <div className="empty-state"><div className="spark"><Spark size={34} /></div><h2>{greeting()}</h2><p>{offline ? `${active.label} is offline. Pick another session above.` : `Chatting through ${active.label}`}</p></div>
            : messages.map((m, i) => <MessageBubble key={i} message={m} />)}
          {isGenerating && <div className="message assistant"><div className="message-body"><div className="typing"><i /><i /><i /></div></div></div>}
        </div>

        <div className="composer-wrap">
          <div className={'composer' + (offline ? ' disabled' : '')}>
            <textarea ref={area} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={onKey} disabled={offline}
              placeholder={offline ? `${active.label} is offline` : `Message ${active.label}…`} rows={1} aria-label="Message" />
            <div className="composer-footer">
              <div className="composer-tools"><span className="model-label">Claude via browser</span></div>
              <div className="composer-right">
                {isGenerating
                  ? <button className="send-btn" onClick={p.stop} aria-label="Stop"><Square size={13} fill="currentColor" /></button>
                  : <button className="send-btn" onClick={p.send} disabled={!draft.trim() || offline} aria-label="Send"><ArrowUp size={16} /></button>}
              </div>
            </div>
          </div>
          <div className="composer-note">{p.enterToSend ? 'Enter to send · Shift+Enter for new line' : 'Ctrl+Enter to send'}</div>
        </div>
      </section>

      <aside className="context-panel">
        <div className="context-title"><span>Active session</span></div>
        <div className="active-card">
          <div>
            <strong>{active.label}</strong>
            <span className={`session-status ${active.status}`}><i className="green-dot" /> {statusLabel(active.status)} · {active.latency}</span>
          </div>
        </div>
        <div className="context-block">
          <div className="context-label">Details</div>
          <Detail label="Browser" value={`${active.browser} · ${active.profile}`} />
          <Detail label="Last active" value={active.active} />
          <Detail label="Availability" value={active.availability} />
        </div>
        <div className="context-block">
          <div className="context-label">Actions</div>
          <button className="context-action" onClick={p.focusClaudeTab}><ExternalLink size={15} /> Focus browser tab</button>
          <button className="context-action" onClick={p.checkConnection} disabled={p.checking}><RefreshCw size={15} className={p.checking ? 'spin' : ''} /> {p.checking ? 'Checking…' : 'Check connection'}</button>
           {p.discovery.flatMap(item => item.tabs.map(tab => ({ port: item.port, tab }))).length > 0 && <div className="migration-list"><div className="context-label">Move conversation to</div>{p.discovery.flatMap(item => item.tabs.map(tab => ({ port: item.port, tab }))).map(({ port, tab }) => <button className="migration-item" key={`${port}-${tab.id}`} onClick={() => p.migrateToTab(port, tab)} title={tab.title || tab.url || ''}><ArrowUp size={15} /><span className="migration-title">{tab.title || tab.url || 'Claude tab'}</span><span className="migration-port">Port {port}</span></button>)}</div>}
        </div>
        <p className="privacy-card">ClaudePool stores labels and conversation metadata locally. Browser authentication stays in your profile.</p>
      </aside>
    </div>
  )
}

/* ───────────────────────── sessions ───────────────────────── */

function SessionsView({ tabNames = {}, ...p }: Ctx & { tabNames?: Record<string, string>; onRegister: () => void; onScan: () => void; scanning: boolean; discovery: Discovery; focusTab: (port: number, t: Tab) => void; onRemove: (id: string) => void; lastSync: number; tabColors?: Record<string, string> }) {
  const { sessions, active } = p
  const connected = sessions.filter(s => s.status === 'connected').length
  const ready = sessions.filter(s => s.status !== 'offline').length
  const mins = Math.max(0, Math.round((Date.now() - p.lastSync) / 60000))
  const tabCount = p.discovery.reduce((c, i) => c + i.tabs.length, 0)
  return (
    <div className="page">
      <div className="page-heading">
        <div><h1>Sessions</h1><p>Registered browser profiles and their current availability.</p><div className="sync-status"><span className="live-dot"/> Auto-scanning every 5 seconds · {mins === 0 ? 'Synced just now' : `Synced ${mins}m ago`}</div></div>
        <div className="page-actions">
          <button className="secondary-btn" onClick={p.onScan} disabled={p.scanning}><Plus size={15} className={p.scanning ? 'spin' : ''} /> {p.scanning ? 'Opening…' : 'Add Claude tab'}</button>
          <button className="primary-btn" onClick={p.onRegister}><Plus size={16} /> Register session</button>
        </div>
      </div>
      <div className="stats-row">
        <Stat label="Registered" value={String(sessions.length)} />
        <Stat label="Connected" value={String(connected)} />
        <Stat label="Ready" value={String(ready)} />
        <Stat label="Last sync" value={mins === 0 ? 'Just now' : `${mins}m ago`} />
      </div>
      <div className="session-table">
        <div className="table-head"><span>Account</span><span>Browser profile</span><span>Status</span><span>Last active</span><span>Availability</span><span></span></div>
        {sessions.map(s => (
          <div className={'table-row ' + (active.id === s.id ? 'row-active' : '')} key={s.id} onClick={() => p.selectSession(s.id, false)}>
            <div className="account-cell"><div><strong>{s.label}</strong><span>{active.id === s.id ? 'Selected session' : 'Claude browser session'}</span></div></div>
            <div><strong>{s.browser}</strong><span>{s.profile} profile</span></div>
            <div><span className={'status-badge ' + s.status}><i /> {statusLabel(s.status)}</span></div>
            <div className="muted-cell">{s.active}</div>
            <div className="muted-cell">{s.availability}</div>
            <div className="row-actions">
              <button className="row-action" title="Open conversation" aria-label="Open conversation" onClick={e => { e.stopPropagation(); p.selectSession(s.id) }}><ExternalLink size={15} /></button>
              <button className="row-action danger" title="Remove session" aria-label="Remove session" onClick={e => { e.stopPropagation(); p.onRemove(s.id) }}><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      {tabCount > 0 && (
        <div className="integration-note"><div>
          <strong>{tabCount} Claude tab{tabCount === 1 ? '' : 's'} detected</strong>
          <p>Authorized localhost debugging endpoints responded on {p.discovery.map(i => i.port).join(', ')}.</p>
          {p.discovery.flatMap(i => i.tabs.map(t => ({ port: i.port, ...t }))).map(t => {
            const usage = (p as any).usageMap?.[`${t.port}:${t.id}`]
            const tabKey = `${t.port}:${t.id}`
            const tabColor = p.tabColors?.[tabKey] || '#d97757'
            const tabName = tabNames[tabKey] || t.title || `Claude tab · Port ${t.port}`
            return <div className="detected-tab" key={`${t.port}-${t.id}`} style={{borderLeftColor: tabColor, backgroundColor: `${tabColor}18`}}><button className="detected-tab-main" onClick={() => p.focusTab(t.port, t)} title={t.title || t.url || 'Claude tab'}><ExternalLink size={13} /><span className="detected-tab-name">{tabName}</span></button><input type="color" className="tab-color-picker" aria-label={`Color tab on port ${t.port}`} defaultValue="#d97757" /><button className="tab-rename" title="Rename Claude tab" onClick={() => { const next = window.prompt('Rename Claude tab', tabName); if (next?.trim()) window.dispatchEvent(new CustomEvent('claudepool:rename-tab', { detail: { key: tabKey, name: next.trim() } })) }}>✎</button><span>Port {t.port}</span></div>
          })}
        </div></div>
      )}
      <div className="integration-note"><div><strong>Supported integration only</strong><p>ClaudePool does not access passwords, combine quotas, or automate consumer requests. The browser bridge only reports tabs you explicitly register and focus actions you approve.</p></div></div>
    </div>
  )
}

/* ───────────────────────── routing ───────────────────────── */

function RoutingView(p: Ctx & { messages: Record<string, Message[]> }) {
  const { sessions, active } = p
  const counts = sessions.map(s => (p.messages[s.id] ?? []).filter(m => m.role === 'user').length)
  const total = counts.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...counts)
  const up = sessions.length ? Math.round((sessions.filter(s => s.status !== 'offline').length / sessions.length) * 100) : 0
  return (
    <div className="page">
      <div className="page-heading"><div><h1>Routing</h1><p>Choose which registered session receives each request.</p></div></div>
      <div className="routing-grid">
        <div className="route-card wide">
          <div className="card-head"><div><h3>Manual selection</h3><p>Requests are only sent to the session you select.</p></div><span className="policy-badge"><Check size={13} /> Manual mode</span></div>
          {sessions.map((s) => (
            <div className="priority-row" key={s.id}>
                            
              <div className="priority-name"><strong>{s.label}</strong><span>{s.browser} · {s.profile}</span></div>
              <span className={'status-badge ' + s.status}><i /> {s.status === 'connected' ? 'Ready' : s.status === 'idle' ? 'Idle' : 'Offline'}</span>
              <button className={'secondary-btn compact' + (active.id === s.id ? ' is-active' : '')} disabled={s.status === 'offline' || active.id === s.id} onClick={() => p.selectSession(s.id)}>
                {active.id === s.id ? 'In use' : 'Use session'}
              </button>
            </div>
          ))}
        </div>
        <div className="route-card">
          <div className="card-head"><div><h3>Provider status</h3><p>Local bridge health</p></div><span className="live-dot large" /></div>
          <div className="provider-status"><div><strong>Claude browser bridge</strong><span>Running locally</span></div><span className="healthy">Healthy</span></div>
          <div className="meter"><span style={{ width: `${up}%` }} /></div>
          <div className="meter-label"><span>Sessions reachable</span><strong>{up}%</strong></div>
        </div>
        <div className="route-card">
          <div className="card-head"><div><h3>Request history</h3><p>Messages sent per session</p></div></div>
          <div className="history-stat"><strong>{total}</strong><span>request{total === 1 ? '' : 's'} in current conversations</span></div>
          <div className="history-bars">{counts.map((c, i) => <i key={sessions[i].id} title={`${sessions[i].label}: ${c}`} style={{ height: `${Math.max(8, (c / max) * 100)}%` }} />)}</div>
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────── settings ───────────────────────── */

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={'toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)}><i /></button>
}
function UsageView({discovery,usageMap,focusTab}:{discovery:Discovery;usageMap:Record<string,string>;focusTab:(port:number,tab:Tab)=>void}){const tabs=discovery.flatMap(item=>item.tabs.map(tab=>({port:item.port,tab})));return <div className="page"><div className="page-heading"><div><h1>Usage</h1><p>Usage, remaining messages, and reset information reported by each detected Claude tab.</p></div></div><div className="usage-grid">{tabs.length===0?<div className="empty-state"><h2>No Claude tabs detected</h2><p>Click Add Claude tab from Sessions to connect an account.</p></div>:tabs.map(item=>{const key=`${item.port}:${item.tab.id}`;return <div className="usage-card" key={key}><div className="usage-card-head"><div><strong>{item.tab.title||'Claude tab'}</strong><span>Port {item.port}</span></div><button className="secondary-btn" onClick={()=>focusTab(item.port,item.tab)}>Focus</button></div><div className="usage-value">{usageMap[key]||'Usage unavailable'}</div><div className="usage-meta">Updates automatically every 15 seconds. Cooldown/reset details appear when the tab exposes them.</div></div>})}</div></div>}

function SettingsView({ prefs, setPrefs, onReset }: { prefs: Prefs; setPrefs: React.Dispatch<React.SetStateAction<Prefs>>; onReset: () => void }) {
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setPrefs(p => ({ ...p, [k]: v }))
  return (
    <div className="page">
      <div className="page-heading"><div><h1>Settings</h1><p>Configure local behavior and the browser bridge.</p></div></div>
      <div className="settings-list">
        <div className="setting-row"><div><strong>Appearance</strong><span>Choose a dark or light interface.</span></div>
          <div className="segmented">
            <button className={prefs.theme === 'dark' ? 'on' : ''} onClick={() => set('theme', 'dark')}><Moon size={13} /> Dark</button>
            <button className={prefs.theme === 'light' ? 'on' : ''} onClick={() => set('theme', 'light')}><Sun size={13} /> Light</button>
          </div></div>
        <div className="setting-row"><div><strong>Enter to send</strong><span>When off, use Ctrl+Enter to send and Enter for a new line.</span></div><Toggle on={prefs.enterToSend} onChange={v => set('enterToSend', v)} label="Enter to send" /></div>
        <div className="setting-row"><div><strong>Launch at startup</strong><span>Open ClaudePool when you sign in to Windows.</span></div><Toggle on={prefs.startup} onChange={v => set('startup', v)} label="Launch at startup" /></div>
        <div className="setting-row"><div><strong>Minimize to tray</strong><span>Keep the workspace available from the system tray.</span></div><Toggle on={prefs.tray} onChange={v => set('tray', v)} label="Minimize to tray" /></div>
        <div className="setting-row"><div><strong>Keyboard shortcut</strong><span>Quickly show or hide ClaudePool.</span></div><kbd>Ctrl + Shift + P</kbd></div>
        <div className="setting-row"><div><strong>Data location</strong><span>Local storage for labels and conversation metadata.</span></div><span className="path">%APPDATA%\ClaudePool</span></div>
        <div className="setting-row"><div><strong>Reset local data</strong><span>Clears sessions, conversations and preferences on this device.</span></div><button className="secondary-btn danger-btn" onClick={onReset}><Trash2 size={14} /> Reset</button></div>
      </div>
    </div>
  )
}

/* ───────────────────────── overlays ───────────────────────── */

function RegisterModal({ discovery, usageMap, onClose, onSubmit, onFocus }: { discovery: Discovery; usageMap: Record<string, string>; onClose: () => void; onSubmit: (label: string, browser: string, profile: string, tabIds: string[], tabLabels: Record<string, string>) => void; onFocus: (port: number, tab: Tab) => void }) {
  const [label, setLabel] = useState(''); const [browser, setBrowser] = useState('Chrome'); const [profile, setProfile] = useState('')
  const tabs = discovery.flatMap(item => item.tabs.map(tab => ({ port: item.port, tab })))
  const [selectedTabs, setSelectedTabs] = useState<string[]>(tabs[0] ? [`${tabs[0].port}:${tabs[0].tab.id}`] : [])
  const [tabLabels, setTabLabels] = useState<Record<string, string>>({})
  const toggleTab = (key: string) => setSelectedTabs(cur => cur.includes(key) ? cur.filter(x => x !== key) : [...cur, key])
  const submit = (e: React.FormEvent) => { e.preventDefault(); onSubmit(label || 'Claude session', browser, profile || 'Default', selectedTabs, tabLabels) }
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label="Register session">
        <div className="modal-head"><div><h2>Register session</h2></div><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        <p className="modal-copy">Choose an already-open Claude tab or register a browser profile. ClaudePool only stores your label; sign-ins stay in the browser.</p>
        {tabs.length > 0 && <label>Detected Claude tabs (select multiple)<div className="checkbox-list">{tabs.map(item => {
          const key = `${item.port}:${item.tab.id}`
          const checked = selectedTabs.includes(key)
          const usage = usageMap[key]
          return <label key={key} className="checkbox-item"><input type="checkbox" checked={checked} onChange={() => toggleTab(key)} /><span className="tab-label-fields"><input value={tabLabels[key] ?? item.tab.title ?? ''} onChange={e => setTabLabels(current => ({ ...current, [key]: e.target.value }))} placeholder="Name this tab" /><small>Port {item.port}{usage ? ` · ${usage}` : ''}</small></span></label>
        })}</div></label>}
        <label>Label<input autoFocus value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Work · Claude Pro" /></label>
        <label>Browser<select value={browser} onChange={e => setBrowser(e.target.value)}>{BROWSERS.map(b => <option key={b}>{b}</option>)}</select></label>
        <label>Profile name<input value={profile} onChange={e => setProfile(e.target.value)} placeholder="Default" /></label>
        <div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button type="submit" className="primary-btn"><Plus size={15} /> Register</button></div>
      </form>
    </div>
  )
}

function HelpModal({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [['Ctrl / ⌘ + K', 'Open command palette'], ['Enter', 'Send message (configurable)'], ['Shift + Enter', 'New line'], ['Esc', 'Close dialogs'], ['?', 'Show this help']]
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Help">
        <div className="modal-head"><div><h2>Keyboard shortcuts</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        <div className="shortcut-list">{rows.map(([k, d]) => <div key={k}><kbd>{k}</kbd><span>{d}</span></div>)}</div>
      </div>
    </div>
  )
}

function PaletteModal({ onClose, items }: { onClose: () => void; items: { id: string; label: string; hint: string; run: () => void }[] }) {
  const [q, setQ] = useState(''); const [idx, setIdx] = useState(0)
  const list = items.filter(i => i.label.toLowerCase().includes(q.toLowerCase()))
  const run = (i?: { run: () => void }) => { if (!i) return; onClose(); i.run() }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); run(list[idx]) }
  }
  return (
    <div className="modal-backdrop top" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-input"><Command size={16} /><input autoFocus value={q} onChange={e => { setQ(e.target.value); setIdx(0) }} onKeyDown={onKey} placeholder="Search sessions, views and actions…" /><kbd>Esc</kbd></div>
        <div className="palette-list">
          {list.length === 0 && <div className="popover-empty">No matches</div>}
          {list.map((i, n) => <button key={i.id} className={'palette-item' + (n === idx ? ' sel' : '')} onMouseEnter={() => setIdx(n)} onClick={() => run(i)}><span className="truncate">{i.label}</span><small>{i.hint}</small>{n === idx && <CornerDownLeft size={13} />}</button>)}
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
