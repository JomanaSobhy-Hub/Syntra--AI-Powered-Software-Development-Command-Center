import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(here, '..');

// Minimal .env support with no dependency, so `cp .env.example .env` works on
// Node 18 as well as 22. backend/.env is read first, then the repo-root .env
// (used when the whole project is started with `npm run dev` from the root).
// Variables already present in the real environment always win.
function loadEnvFile(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return true;
}

export const envFiles = [path.join(rootDir, '.env'), path.join(rootDir, '..', '.env')].filter(loadEnvFile);

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function providerName(baseUrl) {
  const b = baseUrl.toLowerCase();
  if (b.includes('openai.com')) return 'openai';
  if (b.includes('generativelanguage') || b.includes('googleapis')) return 'gemini';
  if (b.includes('openrouter')) return 'openrouter';
  if (b.includes('groq')) return 'groq';
  if (b.includes('localhost') || b.includes('127.0.0.1')) return 'local';
  return 'openai-compatible';
}

const baseUrl = (process.env.NEXUS_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
// The public container always passes the flag. A stray key cannot enable live calls.
const publicDemo = process.argv.includes('--public-demo') || process.env.NEXUS_PUBLIC_DEMO === '1';
const apiKey = publicDemo ? '' : (process.env.NEXUS_API_KEY || '').trim();
const dataDir = process.env.NEXUS_DATA_DIR || path.join(rootDir, 'data');

export const config = {
  rootDir,
  publicDemo,
  publicDemoHttps: process.env.NEXUS_DEMO_HTTPS === '1',
  port: num(process.env.PORT || process.env.NEXUS_PORT, 4000),
  apiKey,
  baseUrl,
  model: (process.env.NEXUS_MODEL || 'gpt-4o-mini').trim(),
  mode: apiKey ? 'live' : 'mock',
  provider: providerName(baseUrl),
  mockDelayMs: num(process.env.NEXUS_MOCK_DELAY_MS, 700),
  logLimit: Math.max(20, num(process.env.NEXUS_LOG_LIMIT, 250)),
  requestTimeoutMs: num(process.env.NEXUS_REQUEST_TIMEOUT_MS, 60000),
  maxTokens: num(process.env.NEXUS_MAX_TOKENS, 1200),
  dataDir: path.isAbsolute(dataDir) ? dataDir : path.join(rootDir, dataDir),
  corsOrigin: process.env.NEXUS_CORS_ORIGIN || 'http://localhost:5173'
};
