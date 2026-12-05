#!/usr/bin/env node
/**
 * Safe Cloudflare OpenNext Worker build wrapper.
 * 1. Runs `opennextjs-cloudflare build` (full Next.js + OpenNext build, no --skipNextBuild).
 * 2. Strips any non-NEXT_PUBLIC_ variables from `.open-next/cloudflare/next-env.mjs`
 *    so developer-local `.env.local` secrets are never bundled into Worker artifacts.
 * 3. Removes any `.env*` files copied into `.open-next/**`.
 * 4. Scans `.open-next/**` for private `.env.local` values and fails if any leak remains.
 */
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const cwd = process.cwd()
const openNextDir = path.join(cwd, '.open-next')

execSync('npx opennextjs-cloudflare build', { stdio: 'inherit', cwd })

// Scrub `.open-next/cloudflare/next-env.mjs` to retain ONLY NEXT_PUBLIC_* keys
const nextEnvPath = path.join(openNextDir, 'cloudflare', 'next-env.mjs')
if (fs.existsSync(nextEnvPath)) {
  const modUrl = new URL(`file://${nextEnvPath}?t=${Date.now()}`)
  const envMod = await import(modUrl.href)
  const filterPublic = (obj) => {
    if (!obj || typeof obj !== 'object') return {}
    return Object.fromEntries(
      Object.entries(obj).filter(([k]) => k.startsWith('NEXT_PUBLIC_'))
    )
  }
  const scrubbed = [
    `export const production = ${JSON.stringify(filterPublic(envMod.production))};`,
    `export const development = ${JSON.stringify(filterPublic(envMod.development))};`,
    `export const test = ${JSON.stringify(filterPublic(envMod.test))};`,
    '',
  ].join('\n')
  fs.writeFileSync(nextEnvPath, scrubbed, 'utf8')
}

// Collect private values from local env files (in-memory only, never logged)
const privateValues = []
for (const envFile of ['.env', '.env.local', '.env.production', '.env.production.local', '.dev.vars']) {
  const full = path.join(cwd, envFile)
  if (!fs.existsSync(full)) continue
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+?)\s*$/)
    if (!m) continue
    const [, key, rawVal] = m
    if (key.startsWith('NEXT_PUBLIC_')) continue
    const val = rawVal.replace(/^['"]|['"]$/g, '')
    if (val.length >= 8) privateValues.push({ key, val })
  }
}

// Remove any `.env*` / `.dev.vars*` accidentally placed inside `.open-next/**` and scan output
const leakedHits = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue
      walk(p)
    } else {
      if (entry.name.startsWith('.env') || entry.name.startsWith('.dev.vars')) {
        fs.unlinkSync(p)
        continue
      }
      if (!/\.(js|mjs|cjs|json|html|css|txt|map)$/.test(entry.name)) continue
      const content = fs.readFileSync(p, 'utf8')
      for (const { key, val } of privateValues) {
        if (content.includes(val)) {
          leakedHits.push({ file: path.relative(cwd, p), key })
        }
      }
    }
  }
}

if (fs.existsSync(openNextDir)) {
  walk(openNextDir)
}

if (leakedHits.length > 0) {
  console.error('❌ SECRET LEAK DETECTED IN .open-next OUTPUT:', leakedHits)
  process.exit(1)
}

console.log('✅ OpenNext build scrubbed and verified clean (0 private secret values in .open-next).')
