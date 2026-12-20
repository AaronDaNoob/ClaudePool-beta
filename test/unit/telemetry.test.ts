import { describe, it, expect, beforeEach } from 'vitest'
import { TelemetryTracker } from '../../src/telemetry/metrics.js'

describe('TelemetryTracker', () => {
  let tracker: TelemetryTracker

  beforeEach(() => {
    tracker = new TelemetryTracker()
  })

  it('handles empty and zero states gracefully', () => {
    expect(tracker.getRecords()).toEqual([])
    expect(tracker.getSummary()).toEqual([])
    const summary = tracker.getSummary('work')
    expect(summary).toEqual([])
  })

  it('records metrics and aggregates correctly', () => {
    tracker.record({ sessionId: 'work', tokensIn: 100, tokensOut: 50, latencyMs: 200, timestamp: 1000 })
    tracker.record({ sessionId: 'work', tokensIn: 200, tokensOut: 150, latencyMs: 400, timestamp: 2000 })
    tracker.record({ sessionId: 'personal', tokensIn: 50, tokensOut: 25, latencyMs: 100, timestamp: 1500 })

    const summaries = tracker.getSummary()
    expect(summaries).toHaveLength(2)

    const workSummary = summaries.find(s => s.sessionId === 'work')
    expect(workSummary).toBeDefined()
    expect(workSummary?.totalRequests).toBe(2)
    expect(workSummary?.totalTokensIn).toBe(300)
    expect(workSummary?.totalTokensOut).toBe(200)
    expect(workSummary?.avgLatencyMs).toBe(300)
    expect(workSummary?.lastRequestTime).toBe(2000)
  })

  it('filters by rolling time windows', () => {
    const now = Date.now()
    tracker.record({ sessionId: 'work', tokensIn: 100, tokensOut: 50, latencyMs: 200, timestamp: now - 10000 }) // 10s ago
    tracker.record({ sessionId: 'work', tokensIn: 300, tokensOut: 100, latencyMs: 300, timestamp: now - 1000 }) // 1s ago

    const recent = tracker.getSummary('work', 5000) // last 5 seconds
    expect(recent).toHaveLength(1)
    expect(recent[0].totalTokensIn).toBe(300)
  })

  it('tracks rate limit reset timestamps', () => {
    const future = Date.now() + 60000
    tracker.record({ sessionId: 'work', tokensIn: 10, tokensOut: 10, latencyMs: 100, rateLimitResetAt: future })

    const summaries = tracker.getSummary('work')
    expect(summaries[0].rateLimitResetAt).toBe(future)
  })
})
