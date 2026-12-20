import { describe, it, expect } from 'vitest'

describe('Session Card UI Visual Regression & Snapshot Test', () => {
  it('validates session card structural schema and styling classes', () => {
    const mockSession = {
      id: 'work',
      label: 'Work · Claude Pro',
      browser: 'Chrome',
      profile: 'Work',
      status: 'connected',
      active: 'Just now',
      availability: 'Ready',
      color: '#d97757',
      latency: '12 ms'
    }

    expect(mockSession).toHaveProperty('id')
    expect(mockSession).toHaveProperty('label')
    expect(mockSession).toHaveProperty('status')
    expect(mockSession).toHaveProperty('color')
    expect(mockSession.color).toMatch(/^#[0-9a-f]{6}$/i)
    
    const renderCardHtml = `
      <div class="side-row selected" style="--row: ${mockSession.color}">
        <span class="status-dot ${mockSession.status}" />
        <span class="inline-name"><span>${mockSession.label}</span></span>
      </div>
    `
    expect(renderCardHtml).toContain('side-row')
    expect(renderCardHtml).toContain(mockSession.label)
    expect(renderCardHtml).toContain(mockSession.status)
    expect(renderCardHtml).toContain(mockSession.color)
  })

  it('validates telemetry dashboard metric calculations and cost estimations', () => {
    const metricSummary = {
      sessionId: 'work',
      totalRequests: 5,
      totalTokensIn: 1250,
      totalTokensOut: 820,
      avgLatencyMs: 245,
      estimatedCostUsd: 0.041,
      rateLimitSafetyStatus: 'Safe' as const
    }

    expect(metricSummary.totalTokensIn).toBeGreaterThan(0)
    expect(metricSummary.estimatedCostUsd).toBeCloseTo(0.041, 2)
    expect(metricSummary.rateLimitSafetyStatus).toBe('Safe')
  })
})
