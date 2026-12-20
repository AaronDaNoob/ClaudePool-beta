import { describe, it, expect, beforeEach } from 'vitest'
import { AccessControlManager } from '../../src/security/rbac.js'

describe('AccessControlManager', () => {
  let rbac: AccessControlManager

  beforeEach(() => {
    rbac = new AccessControlManager()
  })

  it('enforces roles and session permissions', () => {
    rbac.setPolicy('user-1', {
      userId: 'user-1',
      roles: ['editor'],
      allowedSessionIds: ['work', 'personal'],
      isLocked: false
    })

    expect(rbac.canAccessSession('user-1', 'work', 'viewer')).toBe(true)
    expect(rbac.canAccessSession('user-1', 'work', 'editor')).toBe(true)
    expect(rbac.canAccessSession('user-1', 'work', 'admin')).toBe(false)
    expect(rbac.canAccessSession('user-1', 'research', 'viewer')).toBe(false)
  })

  it('blocks access when user is locked', () => {
    rbac.setPolicy('user-2', {
      userId: 'user-2',
      roles: ['admin'],
      allowedSessionIds: ['*'],
      isLocked: true
    })

    expect(rbac.canAccessSession('user-2', 'work', 'admin')).toBe(false)
  })

  it('handles wildcard session access', () => {
    rbac.setPolicy('user-wildcard', {
      userId: 'user-wildcard',
      roles: ['admin'],
      allowedSessionIds: ['*'],
      isLocked: false
    })

    expect(rbac.canAccessSession('user-wildcard', 'any-session-id', 'admin')).toBe(true)
    expect(rbac.canAccessSession('user-wildcard', 'random-session', 'viewer')).toBe(true)
  })

  it('fails closed for missing or empty policies', () => {
    expect(rbac.canAccessSession('nonexistent-user', 'work', 'viewer')).toBe(false)
    expect(rbac.canAccessSession('', 'work', 'viewer')).toBe(false)
    expect(rbac.canAccessSession('user-1', '', 'viewer')).toBe(false)

    rbac.setPolicy('empty-policy-user', {
      userId: 'empty-policy-user',
      roles: [],
      allowedSessionIds: [],
      isLocked: false
    })
    expect(rbac.canAccessSession('empty-policy-user', 'work', 'viewer')).toBe(false)
  })
})
