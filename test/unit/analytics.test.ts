import { describe, it, expect, beforeEach } from 'vitest'
import { SessionAnalytics } from '../../src/analytics/events.js'

describe('SessionAnalytics', () => {
  let analytics: SessionAnalytics

  beforeEach(() => {
    analytics = new SessionAnalytics()
  })

  it('tracks events and computes metrics', () => {
    analytics.track({ sessionId: 's1', action: 'message', durationMs: 100, success: true })
    analytics.track({ sessionId: 's1', action: 'message', durationMs: 200, success: false })
    const metrics = analytics.getMetrics('s1')
    expect(metrics.total).toBe(2)
    expect(metrics.successRate).toBe(0.5)
    expect(metrics.avgDuration).toBe(150)
  })

  it('handles negative or NaN durations', () => {
    analytics.track({ sessionId: 's1', action: 'message', durationMs: -50, success: true })
    analytics.track({ sessionId: 's1', action: 'message', durationMs: NaN, success: true })
    const metrics = analytics.getMetrics('s1')
    expect(metrics.avgDuration).toBe(0)
  })

  it('handles empty states gracefully', () => {
    const metrics = analytics.getMetrics('nonexistent')
    expect(metrics.total).toBe(0)
    expect(metrics.successRate).toBe(1.0)
  })

  it('assertions for boundary cases', () => {
    analytics.track({ sessionId: 's2', action: 'test', durationMs: -50, success: true })
    const metrics = analytics.getMetrics('s2')
    expect(metrics.avgDuration).toBe(0)
  })
})

  it('sanitizes negative or NaN durationMs values', () => {
    analytics.track({ sessionId: 's2', action: 'negative', durationMs: -50, success: true })
    analytics.track({ sessionId: 's2', action: 'nan', durationMs: NaN, success: true })
    const evs = analytics.getEvents('s2')
    expect(evs[0].durationMs).toBe(0)
    expect(evs[1].durationMs).toBe(0)
    const metrics = analytics.getMetrics('s2')
    expect(metrics.avgDuration).toBe(0)
  })

  it('clears tracked events', () => {
    analytics.track({ sessionId: 's3', action: 'test', durationMs: 40, success: true })
    expect(analytics.getEvents('s3').length).toBe(1)
    analytics.clear()
    expect(analytics.getEvents('s3').length).toBe(0)
  })
})
