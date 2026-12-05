import {
  deriveClientVaultPassword,
  verifyDeterministicVaultPassword,
  signVaultSession,
} from '@/lib/security/vault'
import { getClientById } from './clients'

export interface ClientVaultStatus {
  isConfigured: boolean
  isLocked: boolean
  lockedUntil: string | null
  failedAttempts: number
}

// In-memory rate limiting and lockout state
interface ClientLockoutState {
  failedAttempts: number
  lockedUntil: number | null
}
const lockoutTracker = new Map<string, ClientLockoutState>()

/**
 * Get the Vault security status for a client.
 * In the deterministic strategy, every CRM client with a valid first name is automatically configured.
 */
export async function getClientVaultStatus(clientId: string): Promise<ClientVaultStatus> {
  const normId = clientId.trim()

  const client = await getClientById(normId).catch(() => null)
  if (!client) {
    return {
      isConfigured: false,
      isLocked: true,
      lockedUntil: null,
      failedAttempts: 0,
    }
  }

  const expectedPassword = deriveClientVaultPassword(client.first_name)
  const isConfigured = Boolean(expectedPassword)

  const lockState = lockoutTracker.get(normId)
  const isLockedOut = Boolean(lockState?.lockedUntil && lockState.lockedUntil > Date.now())

  return {
    isConfigured,
    isLocked: true,
    lockedUntil: isLockedOut && lockState?.lockedUntil ? new Date(lockState.lockedUntil).toISOString() : null,
    failedAttempts: lockState?.failedAttempts || 0,
  }
}

/**
 * Unlock a Client Vault using deterministic first-name password verification & brute-force rate limiting.
 */
export async function unlockClientVault(
  clientId: string,
  passwordAttempt: string
): Promise<{
  success: boolean
  sessionToken?: string
  error?: string
  remainingAttempts?: number
  lockedUntil?: string
}> {
  const normId = clientId.trim()
  const cleanPassword = (passwordAttempt || '').trim()

  const client = await getClientById(normId).catch(() => null)
  if (!client) {
    return { success: false, error: 'Clientul nu a fost găsit în sistem.' }
  }

  const lockState = lockoutTracker.get(normId) || { failedAttempts: 0, lockedUntil: null }

  // 1. Check Brute-Force Lockout
  if (lockState.lockedUntil && lockState.lockedUntil > Date.now()) {
    const minutesLeft = Math.ceil((lockState.lockedUntil - Date.now()) / (60 * 1000))
    const lockedUntilIso = new Date(lockState.lockedUntil).toISOString()
    return {
      success: false,
      error: `Vault-ul este blocat temporar din motive de securitate. Încercați din nou peste ${minutesLeft} minute.`,
      lockedUntil: lockedUntilIso,
    }
  }

  // 2. Deterministic Verification
  const isMatch = verifyDeterministicVaultPassword(cleanPassword, client.first_name)

  if (isMatch) {
    // Reset failed attempts on success
    lockoutTracker.delete(normId)
    const sessionToken = signVaultSession(normId, 30) // 30-minute signed session
    return { success: true, sessionToken }
  } else {
    // Increment failed attempts
    const newFailed = lockState.failedAttempts + 1
    let newLockedUntil: number | null = null

    // 5 failed attempts -> 15 minute lockout
    if (newFailed >= 5) {
      newLockedUntil = Date.now() + 15 * 60 * 1000
    }

    lockoutTracker.set(normId, {
      failedAttempts: newFailed,
      lockedUntil: newLockedUntil,
    })

    if (newLockedUntil) {
      const lockedUntilIso = new Date(newLockedUntil).toISOString()
      return {
        success: false,
        error: 'Ați depășit numărul maxim de încercări (5). Vault-ul a fost blocat pentru 15 minute.',
        lockedUntil: lockedUntilIso,
      }
    }

    const remaining = 5 - newFailed
    return {
      success: false,
      error: 'Parolă incorectă.',
      remainingAttempts: remaining,
    }
  }
}

/**
 * Lock a Client Vault session.
 */
export async function lockClientVault(_clientId: string): Promise<{ success: boolean }> {
  return { success: true }
}

/**
 * Reset lockout state for a specific client.
 */
export function resetClientVaultLockout(clientId: string): void {
  lockoutTracker.delete(clientId.trim())
}

