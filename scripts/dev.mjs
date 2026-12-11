// Start the backend and the frontend together.
//
//   node scripts/dev.mjs           frontend in mock mode (its own local engine)
//   node scripts/dev.mjs --live    frontend in live mode (talks to the backend)
//
// Both children inherit this process's environment, plus anything in the repo-root
// .env. Only the VITE_* keys from that file are handed to the frontend, and in
// --live mode VITE_NEXUS_API is forced to "live" so the UI talks to the backend
// that this script just started.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const live = process.argv.includes('--live')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function readEnvFile(file) {
  const out = {}
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch {
    return out
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

const rootEnv = readEnvFile(path.join(root, '.env'))
const port = process.env.PORT || rootEnv.PORT || '4000'

const backendEnv = { ...rootEnv, ...process.env }
const frontendEnv = { ...process.env }
for (const [key, value] of Object.entries(rootEnv)) {
  if (key.startsWith('VITE_')) frontendEnv[key] = value
}
frontendEnv.VITE_NEXUS_API = live ? 'live' : process.env.VITE_NEXUS_API || frontendEnv.VITE_NEXUS_API || 'mock'
if (live) {
  frontendEnv.VITE_NEXUS_BASE_URL = process.env.VITE_NEXUS_BASE_URL || frontendEnv.VITE_NEXUS_BASE_URL || `http://localhost:${port}`
}

const children = []
let closing = false

function launch(name, command, args, cwd, env) {
  const useShell = process.platform === 'win32' && command !== process.execPath
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], shell: useShell })
  const prefix = `[${name}] `
  const pipe = (stream, target) => {
    stream.setEncoding('utf8')
    let buffer = ''
    stream.on('data', (chunk) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) target.write(prefix + line + '\n')
    })
  }
  pipe(child.stdout, process.stdout)
  pipe(child.stderr, process.stderr)
  child.on('exit', (code) => {
    if (closing) return
    closing = true
    process.stdout.write(`${prefix}exited with code ${code}. Stopping the other process.\n`)
    stopAll(code ?? 1)
  })
  children.push(child)
  return child
}

function stopAll(code = 0) {
  closing = true
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM')
  }
  setTimeout(() => process.exit(code), 300)
}

process.on('SIGINT', () => {
  process.stdout.write('\n[dev] stopping both processes.\n')
  stopAll(0)
})
process.on('SIGTERM', () => stopAll(0))

console.log('')
console.log('  SYNTRA - starting both halves')
console.log(`  frontend   http://localhost:5173   (${frontendEnv.VITE_NEXUS_API} mode)`)
console.log(`  backend    http://localhost:${port}    (mock mode until NEXUS_API_KEY is set)`)
console.log('  Ctrl+C stops both.')
console.log('')

launch('backend', process.execPath, ['server.js'], path.join(root, 'backend'), backendEnv)
launch('frontend', npm, ['run', 'dev'], path.join(root, 'frontend'), frontendEnv)
