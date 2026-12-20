import { describe, it, expect } from 'vitest'
import { WebSocketMessageQueue } from '../../electron/bridge/queue.js'

describe('WebSocketMessageQueue', () => {
  it('enqueues and processes messages successfully', async () => {
    const q = new WebSocketMessageQueue(10, 100)
    q.enqueue({ type: 'chat', text: 'hello' })
    expect(q.size()).toBe(1)

    let sent = false
    const count = await q.processQueue(async (payload) => {
      expect(payload.text).toBe('hello')
      sent = true
      return true
    })

    expect(count).toBe(1)
    expect(sent).toBe(true)
    expect(q.size()).toBe(0)
  })

  it('retries with backoff on failure up to maxAttempts', async () => {
    const q = new WebSocketMessageQueue(5, 50)
    q.enqueue({ type: 'ping' }, 3)

    let attempts = 0
    const sendFn = async () => {
      attempts++
      return false // always fail
    }

    // First attempt
    let processed = await q.processQueue(sendFn)
    expect(processed).toBe(0)
    expect(attempts).toBe(1)
    expect(q.size()).toBe(1)

    // Force next attempt time to now for testing backoff progression
    const queueItems = q.getQueue()
    queueItems[0].nextAttemptAt = Date.now() - 1

    processed = await q.processQueue(sendFn)
    expect(processed).toBe(0)
    expect(attempts).toBe(2)

    queueItems[0].nextAttemptAt = Date.now() - 1
    processed = await q.processQueue(sendFn)
    expect(processed).toBe(0)
    expect(attempts).toBe(3)

    // Max attempts reached (3), should be dropped from queue
    expect(q.size()).toBe(0)
  })
})
