export type Role = 'admin' | 'editor' | 'viewer'

export interface UserAccessPolicy {
  userId: string
  roles: Role[]
  allowedSessionIds: string[]
  isLocked: boolean
}

export class AccessControlManager {
  private policies = new Map<string, UserAccessPolicy>()

  public setPolicy(userId: string, policy: UserAccessPolicy): void {
    this.policies.set(userId, policy)
  }

  public getPolicy(userId: string): UserAccessPolicy | undefined {
    return this.policies.get(userId)
  }

  public canAccessSession(userId: string, sessionId: string, requiredRole: Role = 'viewer'): boolean {
    if (!userId || !sessionId) return false
    const policy = this.policies.get(userId)
    if (!policy || policy.isLocked) return false
    if (!Array.isArray(policy.allowedSessionIds) || policy.allowedSessionIds.length === 0) return false
    if (!policy.allowedSessionIds.includes('*') && !policy.allowedSessionIds.includes(sessionId)) {
      return false
    }

    const roleHierarchy: Record<Role, number> = { viewer: 1, editor: 2, admin: 3 }
    if (!Array.isArray(policy.roles) || policy.roles.length === 0) return false
    const userMaxLevel = Math.max(...policy.roles.map(r => roleHierarchy[r] || 0), 0)
    const requiredLevel = roleHierarchy[requiredRole] || 1

    return userMaxLevel >= requiredLevel
  }
}

export const globalRBAC = new AccessControlManager()
