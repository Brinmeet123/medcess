#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')

/**
 * Load .env then .env.local when the shell has not already set a key.
 * Next.js reads these for `next dev`; Prisma CLI does not.
 */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return
  const text = fs.readFileSync(file, 'utf8')
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] == null || process.env[key] === '') process.env[key] = value
  }
}

loadEnvFile(path.join(process.cwd(), '.env'))
loadEnvFile(path.join(process.cwd(), '.env.local'))

/**
 * Prisma migrate reads DIRECT_URL from the schema. If you only set DATABASE_URL
 * (e.g. Vercel / Neon), default DIRECT_URL so deploys work.
 * When DIRECT_URL is set explicitly, it is left unchanged.
 */
if (!process.env.DIRECT_URL && process.env.DATABASE_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL
}

const { spawnSync } = require('node:child_process')
const args = process.argv.slice(2)
if (args.length === 0) {
  console.error('Usage: node scripts/with-database-env.cjs <command> [...args]')
  process.exit(1)
}

const [cmd, ...cmdArgs] = args
const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env: process.env })
process.exit(r.status != null ? r.status : 1)
