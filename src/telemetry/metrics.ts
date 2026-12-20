export interface MetricRecord {
  sessionId: string
  tokensIn: number
  tokensOut: number
  latencyMs: number
  timestamp: number
  rateLimitResetAt?: number
}

export interface SessionMetricsSummary {
  sessionId: string
  totalRequests: number
  totalTokensIn: number
  totalTokensOut: number
  avgLatencyMs: number
  lastRequestTime: number | null
  rateLimitResetAt: number | null
  estimatedCostUsd: number
  rateLimitSafetyStatus: 'Safe' | 'Warning' | 'Rate Limited'
}

export class TelemetryTracker {
  private records: MetricRecord[] = []
  private maxRecords = 1000

  public record(record: Omit<MetricRecord, 'timestamp'> & { timestamp?: number }): void {
    const entry: MetricRecord = {
      ...record,
      timestamp: record.timestamp ?? Date.now()
    }
    this.records.push(entry)
    if (this.records.length > this.maxRecords) {
      this.records.shift()
    }
  }

  public getRecords(sessionId?: string): MetricRecord[] {
    if (!sessionId) return [...this.records]
    return this.records.filter(r => r.sessionId === sessionId)
  }

  public getSummary(sessionId?: string, windowMs?: number): SessionMetricsSummary[] {
    const now = Date.now()
    const filtered = windowMs
      ? this.records.filter(r => now - r.timestamp <= windowMs)
      : this.records

    const sessionMap = new Map<string, MetricRecord[]>()
    for (const r of filtered) {
      if (sessionId && r.sessionId !== sessionId) continue
      const list = sessionMap.get(r.sessionId) || []
      list.push(r)
      sessionMap.set(r.sessionId, list)
    }

    const summaries: SessionMetricsSummary[] = []
    for (const [sId, recs] of sessionMap.entries()) {
      if (recs.length === 0) continue
      const totalRequests = recs.length
      const totalTokensIn = recs.reduce((sum, r) => sum + r.tokensIn, 0)
      const totalTokensOut = recs.reduce((sum, r) => sum + r.tokensOut, 0)
      const totalLatency = recs.reduce((sum, r) => sum + r.latencyMs, 0)
      const avgLatencyMs = Math.round(totalLatency / totalRequests)
      const lastRequestTime = Math.max(...recs.map(r => r.timestamp))
      const resets = recs.map(r => r.rateLimitResetAt).filter((t): t is number => typeof t === 'number' && t > now)
      const rateLimitResetAt = resets.length > 0 ? Math.max(...resets) : null

      const estimatedCostUsd = Number(((totalTokensIn * 0.000003) + (totalTokensOut * 0.000015)).toFixed(4))
      const rateLimitSafetyStatus: 'Safe' | 'Warning' | 'Rate Limited' = rateLimitResetAt
        ? 'Rate Limited'
        : totalRequests > 40
        ? 'Warning'
        : 'Safe'

      summaries.push({
        sessionId: sId,
        totalRequests,
        totalTokensIn,
        totalTokensOut,
        avgLatencyMs,
        lastRequestTime,
        rateLimitResetAt,
        estimatedCostUsd,
        rateLimitSafetyStatus
      })
    }

    return summaries
  }

  public clear(): void {
    this.records = []
  }
}

export const globalTelemetry = new TelemetryTracker()
