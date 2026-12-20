export interface AnalyticsEvent {
  id: string
  sessionId: string
  action: string
  durationMs: number
  success: boolean
  timestamp: number
}

export class SessionAnalytics {
  private events: AnalyticsEvent[] = []

  public track(event: Omit<AnalyticsEvent, 'id' | 'timestamp'> & { timestamp?: number }): string {
    const id = 'ev-' + Math.random().toString(36).slice(2, 9)
    const validDuration = typeof event.durationMs === 'number' && !isNaN(event.durationMs)
      ? Math.max(0, event.durationMs)
      : 0
    this.events.push({
      ...event,
      durationMs: validDuration,
      id,
      timestamp: event.timestamp ?? Date.now()
    })
    return id
  }

  public getEvents(sessionId?: string): AnalyticsEvent[] {
    if (!sessionId) return [...this.events]
    return this.events.filter(e => e.sessionId === sessionId)
  }

  public getMetrics(sessionId?: string) {
    const evs = this.getEvents(sessionId)
    const total = evs.length
    if (total === 0) {
      return { total: 0, successRate: 1.0, p95Latency: 0, avgDuration: 0 }
    }
    const successes = evs.filter(e => e.success).length
    const successRate = successes / total
    const durations = evs.map(e => e.durationMs).sort((a, b) => a - b)
    const sum = durations.reduce((acc, d) => acc + d, 0)
    const avgDuration = Math.round(sum / total)
    const p95Idx = Math.floor(total * 0.95)
    const p95Latency = durations[Math.min(p95Idx, total - 1)]

    return { total, successRate, p95Latency, avgDuration }
  }

  public clear(): void {
    this.events = []
  }
}

export const globalAnalytics = new SessionAnalytics()
