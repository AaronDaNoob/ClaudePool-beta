import { describe, it, expect, beforeEach } from 'vitest'
import { PerformanceProfiler } from '../../src/profiler/perf.js'

describe('PerformanceProfiler', () => {
  let profiler: PerformanceProfiler

  beforeEach(() => {
    profiler = new PerformanceProfiler()
  })

  it('measures execution duration correctly', () => {
    profiler.mark('start')
    profiler.measure('render', 'start')
    const stats = profiler.getStats('render')
    expect(stats.count).toBe(1)
    expect(stats.avg).toBeGreaterThanOrEqual(0)
  })

  it('handles missing start marks gracefully', () => {
    const duration = profiler.measure('render', 'invalid-mark')
    expect(duration).toBe(0)
    expect(profiler.getStats('render').count).toBe(0)
  })
})

  it('returns 0 for missing start mark', () => {
    const duration = profiler.measure('test', 'nonexistent')
    expect(duration).toBe(0)
  })

  it('handles invalid measurements gracefully', () => {
    const stats = profiler.getStats('none')
    expect(stats.count).toBe(0)
    expect(stats.avg).toBe(0)
  })
})

  it('returns 0 when start mark is missing', () => {
    const duration = profiler.measure('unknown', 'nonexistent-mark')
    expect(duration).toBe(0)
    const stats = profiler.getStats('unknown')
    expect(stats.count).toBe(0)
  })

  it('returns empty stats for unmeasured operations', () => {
    const stats = profiler.getStats('never-measured')
    expect(stats).toEqual({ count: 0, avg: 0, min: 0, max: 0 })
  })

  it('clears all marks and measurements', () => {
    profiler.mark('m1')
    profiler.measure('op', 'm1')
    expect(profiler.getStats('op').count).toBe(1)
    profiler.clear()
    expect(profiler.getStats('op').count).toBe(0)
  })
})
