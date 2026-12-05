import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

// Node 20 has no native WebSocket (supabase-js touches it on import).
;(globalThis as unknown as { WebSocket?: unknown }).WebSocket ||= class {}

afterEach(() => {
  cleanup()
})
