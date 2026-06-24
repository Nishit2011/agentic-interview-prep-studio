// ────────────────────────────────────────────────────────────────────────────
// Interview Prep Studio — local cache + Anthropic proxy server (port 8787)
//
// Why this exists:
//  - Holds the API key SERVER-SIDE so the browser never sees it.
//  - Caches every generation to a plain JSON file using deterministic keys, so
//    identical inputs are served free from disk on repeat views.
//  - A `bypass:true` flag forces fresh generation (powers Regenerate buttons).
//
// Plain JSON store is used deliberately: better-sqlite3 needs native compilation
// and node:sqlite needs an experimental flag. JSON works on any Node 18+.
// ────────────────────────────────────────────────────────────────────────────
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = join(__dirname, 'cache.json');
const PORT = 8787;
const MODEL = 'claude-sonnet-4-20250514';
const API_URL = 'https://api.anthropic.com/v1/messages';

// ── Minimal .env parser (a bare `node` process does NOT read .env on its own) ──
function loadEnv() {
  const envPath = join(__dirname, '..', '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!m) continue;
    const key = m[1];
    let val = (m[2] || '').trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadEnv();

const API_KEY = process.env.ANTHROPIC_API_KEY;
if (!API_KEY) {
  console.error('\n  ✗ ANTHROPIC_API_KEY missing. Copy .env.example to .env and paste your key.\n');
}

// ── Cache file helpers ────────────────────────────────────────────────────────
function readCache() {
  try { return JSON.parse(readFileSync(CACHE_PATH, 'utf8')); } catch { return {}; }
}
function writeCache(obj) {
  try { writeFileSync(CACHE_PATH, JSON.stringify(obj, null, 2)); } catch (e) { console.error('cache write failed', e); }
}

// ── Truncation-tolerant JSON salvage ──────────────────────────────────────────
// Model responses can be cut off mid-array. This recovers every COMPLETE object
// from a partial JSON array so a single dropped item never kills the whole batch.
function salvageJsonArray(text) {
  const clean = text.replace(/```json|```/g, '').trim();
  try { const p = JSON.parse(clean); if (Array.isArray(p)) return p; } catch { /* fall through */ }
  const objs = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}') {
      depth--;
      if (depth === 0 && start !== -1) {
        try { objs.push(JSON.parse(clean.slice(start, i + 1))); } catch { /* skip */ }
        start = -1;
      }
    }
  }
  return objs;
}

// ── Anthropic call ────────────────────────────────────────────────────────────
async function callAnthropic({ system, user, maxTokens = 4096 }) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anthropic ${res.status}: ${body}`);
  }
  const data = await res.json();
  return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
}

// ── HTTP body reader ──────────────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => (raw += c));
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function send(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
}

// ── Routes ────────────────────────────────────────────────────────────────────
const server = createServer(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });

  let body;
  try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad json' }); }

  // /api/generate — cached question+answer generation
  if (req.url === '/api/generate') {
    const { cacheKey, system, user, bypass, expectArray, maxTokens } = body;
    if (!cacheKey || !system || !user) return send(res, 400, { error: 'cacheKey, system, user required' });

    const cache = readCache();
    if (!bypass && cache[cacheKey]) {
      return send(res, 200, { result: cache[cacheKey], cached: true });
    }
    try {
      const text = await callAnthropic({ system, user, maxTokens });
      const result = expectArray ? salvageJsonArray(text) : text;
      cache[cacheKey] = result;
      writeCache(cache);
      return send(res, 200, { result, cached: false });
    } catch (e) {
      return send(res, 500, { error: String(e.message || e) });
    }
  }

  // /api/raw — uncached one-off call (used by resume/document analysis)
  if (req.url === '/api/raw') {
    const { system, user, expectArray, maxTokens } = body;
    if (!system || !user) return send(res, 400, { error: 'system, user required' });
    try {
      const text = await callAnthropic({ system, user, maxTokens: maxTokens || 4096 });
      const result = expectArray ? salvageJsonArray(text) : text;
      return send(res, 200, { result });
    } catch (e) {
      return send(res, 500, { error: String(e.message || e) });
    }
  }

  return send(res, 404, { error: 'unknown route' });
});

server.listen(PORT, () => {
  console.log(`\n  ▸ Cache server on http://localhost:${PORT}  (model: ${MODEL})`);
  console.log(`  ▸ Cache file: ${CACHE_PATH}\n`);
});
