export class PerformanceProfiler {
  private marks = new Map<string, number>()
  private measurements: Record<string, number[]> = {}

  public mark(name: string): void {
    this.marks.set(name, performance.now())
  }

  public measure(name: string, startMark: string): number {
    const start = this.marks.get(startMark)
    if (start === undefined) return 0
    const rawDuration = performance.now() - start
    const duration = isNaN(rawDuration) || rawDuration < 0 ? 0 : rawDuration
    if (!this.measurements[name]) {
      this.measurements[name] = []
    }
    this.measurements[name].push(duration)
    return duration
  }

  public getStats(name: string) {
    const list = this.measurements[name] || []
    if (list.length === 0) return { count: 0, avg: 0, min: 0, max: 0 }
    const sum = list.reduce((a, b) => a + b, 0)
    return {
      count: list.length,
      avg: Math.round(sum / list.length),
      min: Math.min(...list),
      max: Math.max(...list)
    }
  }

  public clear(): void {
    this.marks.clear()
    this.measurements = {}
  }
}

export const globalProfiler = new PerformanceProfiler()
