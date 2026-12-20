import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export interface StoreOptions {
  secret?: string
}

export interface StoreInstance {
  load(): Promise<any | null>
  save(state: any): Promise<boolean>
  flush(): Promise<void>
}

function encryptPayload(data: any, secret: string): string {
  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const key = crypto.scryptSync(secret, salt, 32)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const plaintext = JSON.stringify(data)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return JSON.stringify({
    encrypted: true,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex')
  })
}

function decryptPayload(raw: string, secret: string): any {
  const envelope = JSON.parse(raw)
  if (!envelope.encrypted) {
    return envelope.state || envelope
  }
  const salt = Buffer.from(envelope.salt, 'hex')
  const iv = Buffer.from(envelope.iv, 'hex')
  const tag = Buffer.from(envelope.tag, 'hex')
  const ciphertext = Buffer.from(envelope.data, 'hex')
  const key = crypto.scryptSync(secret, salt, 32)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  return JSON.parse(decrypted.toString('utf8'))
}

export function createStore(userDataDir: string, options?: StoreOptions): StoreInstance {
  const stateFilePath = path.join(userDataDir, 'state.json')
  const secret = options?.secret || process.env.CLAUDEPOOL_STORE_SECRET || 'claudepool-default-tenant-secret-key-32b'
  let saveTimer: NodeJS.Timeout | null = null
  let pendingState: any = null
  let isSaving = false

  async function load(): Promise<any | null> {
    try {
      if (!fsSync.existsSync(stateFilePath)) {
        return null
      }
      const raw = await fs.readFile(stateFilePath, 'utf8')
      let parsed: any
      try {
        parsed = decryptPayload(raw, secret)
      } catch {
        parsed = JSON.parse(raw)
      }
      if (parsed && typeof parsed === 'object' && 'state' in parsed) {
        return parsed.state
      }
      return parsed
    } catch (err) {
      try {
        if (fsSync.existsSync(stateFilePath)) {
          const corruptPath = path.join(userDataDir, `state.corrupt-${Date.now()}.json`)
          await fs.rename(stateFilePath, corruptPath)
        }
      } catch {}
      return null
    }
  }

  async function writeNow(stateToSave: any): Promise<boolean> {
    if (isSaving) {
      pendingState = stateToSave
      return true
    }
    isSaving = true
    try {
      await fs.mkdir(userDataDir, { recursive: true })
      const tmpPath = `${stateFilePath}.${process.pid}.${Date.now()}.tmp`
      const innerEnvelope = { version: 1, state: stateToSave }
      const payload = encryptPayload(innerEnvelope, secret)
      await fs.writeFile(tmpPath, payload, 'utf8')
      await fs.rename(tmpPath, stateFilePath)
      isSaving = false
      if (pendingState !== null) {
        const next = pendingState
        pendingState = null
        return await writeNow(next)
      }
      return true
    } catch {
      isSaving = false
      return false
    }
  }

  async function save(state: any): Promise<boolean> {
    pendingState = state
    return new Promise((resolve) => {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(async () => {
        const s = pendingState
        pendingState = null
        const ok = await writeNow(s)
        resolve(ok)
      }, 400)
    })
  }

  async function flush(): Promise<void> {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    if (pendingState !== null) {
      const s = pendingState
      pendingState = null
      await writeNow(s)
    }
  }

  return { load, save, flush }
}
