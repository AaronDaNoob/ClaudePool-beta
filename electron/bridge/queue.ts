export interface QueuedMessage {
  id: string
  payload: any
  attempts: number
  maxAttempts: number
  createdAt: number
  nextAttemptAt: number
}

export class WebSocketMessageQueue {
  private queue: QueuedMessage[] = []
  private isProcessing = false
  private baseDelayMs: number
  private maxDelayMs: number

  constructor(baseDelayMs = 100, maxDelayMs = 5000) {
    this.baseDelayMs = baseDelayMs
    this.maxDelayMs = maxDelayMs
  }

  public enqueue(payload: any, maxAttempts = 5): string {
    const id = 'msg-' + Math.random().toString(36).slice(2, 9)
    const item: QueuedMessage = {
      id,
      payload,
      attempts: 0,
      maxAttempts,
      createdAt: Date.now(),
      nextAttemptAt: Date.now()
    }
    this.queue.push(item)
    return id
  }

  public getQueue(): QueuedMessage[] {
    return [...this.queue]
  }

  public size(): number {
    return this.queue.length
  }

  public clear(): void {
    this.queue = []
  }

  public async processQueue(sendFn: (payload: any) => Promise<boolean>): Promise<number> {
    if (this.isProcessing) return 0
    this.isProcessing = true
    let processedCount = 0
    const now = Date.now()

    try {
      const remaining: QueuedMessage[] = []
      for (const item of this.queue) {
        if (item.nextAttemptAt <= now) {
          let success = false
          try {
            success = await sendFn(item.payload)
          } catch {
            success = false
          }

          if (success) {
            processedCount++
            continue
          }

          item.attempts++
          if (item.attempts < item.maxAttempts) {
            const backoff = Math.min(
              this.maxDelayMs,
              this.baseDelayMs * Math.pow(2, item.attempts - 1) + Math.random() * 50
            )
            item.nextAttemptAt = Date.now() + backoff
            remaining.push(item)
          }
        } else {
          remaining.push(item)
        }
      }
      this.queue = remaining
    } finally {
      this.isProcessing = false
    }

    return processedCount
  }
}
