import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const mockCreateClient = vi.fn().mockReturnValue({ auth: {}, from: vi.fn() })

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}))

import { createAdminClient } from '@/lib/supabase/admin'
import { signVaultSession, verifyVaultSession } from '@/lib/security/vault'

describe('Phase 3.6 — Cloudflare Secret Hygiene & Runtime Resolution', () => {
  const origEnv = { ...process.env }

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...origEnv }
  })

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('resolves SUPABASE_SERVICE_ROLE_KEY dynamically at call time (Cloudflare populateProcessEnv)', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'runtime-injected-key-1'

    createAdminClient()
    expect(mockCreateClient).toHaveBeenLastCalledWith(
      'https://example.supabase.co',
      'runtime-injected-key-1',
      expect.any(Object)
    )

    // Simulate updated runtime secret without re-importing module
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'runtime-injected-key-2'
    createAdminClient()
    expect(mockCreateClient).toHaveBeenLastCalledWith(
      'https://example.supabase.co',
      'runtime-injected-key-2',
      expect.any(Object)
    )
  })

  it('does not read .env.local from disk when NODE_ENV is production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    createAdminClient()
    expect(mockCreateClient).toHaveBeenCalledWith(
      'https://placeholder.supabase.co',
      'placeholder-key',
      expect.any(Object)
    )
    vi.unstubAllEnvs()
  })

  it('resolves vault HMAC secret lazily per request instead of freezing at module load', () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'runtime-vault-secret-A'
    const tokenA = signVaultSession('client-123', 10)
    expect(verifyVaultSession(tokenA, 'client-123')).toBe(true)

    // Changing runtime secret invalidates tokens signed under old secret
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'runtime-vault-secret-B'
    expect(verifyVaultSession(tokenA, 'client-123')).toBe(false)
    const tokenB = signVaultSession('client-123', 10)
    expect(verifyVaultSession(tokenB, 'client-123')).toBe(true)
  })

  it('keeps .env* and .dev.vars excluded in .gitignore and .wranglerignore and absent from client components', () => {
    const repoRoot = process.cwd()
    const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8')
    const wranglerignore = fs.readFileSync(path.join(repoRoot, '.wranglerignore'), 'utf8')

    expect(gitignore).toContain('.env*')
    expect(gitignore).toContain('.dev.vars')
    expect(wranglerignore).toContain('.env*')
    expect(wranglerignore).toContain('.dev.vars*')

    // Verify no 'use client' file references SUPABASE_SERVICE_ROLE_KEY
    const clientFilesWithSecret: string[] = []
    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8')
          if (
            (content.startsWith("'use client'") || content.startsWith('"use client"')) &&
            content.includes('SUPABASE_SERVICE_ROLE_KEY')
          ) {
            clientFilesWithSecret.push(full)
          }
        }
      }
    }
    walk(path.join(repoRoot, 'src'))
    expect(clientFilesWithSecret).toEqual([])
  })
})
