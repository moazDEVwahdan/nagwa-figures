#!/usr/bin/env node
// Figure Studio AI bridge.
// A tiny local server (127.0.0.1 only) that lets the Figure Studio page ask the user's OWN Claude
// account (through the Claude Code CLI, `claude -p`) to turn a drawing note into a figure spec.
// No dependencies. Needs Node 18+ and the `claude` CLI, already logged in.
//
//   GET  /health -> { ok, bridge, claude: { found, version, loggedIn, email? } }
//   POST /ask    -> { prompt, system?, model? }  =>  { ok, text, costUsd?, ms }
//
// Safety: it listens on 127.0.0.1 only, answers only to the Figure Studio origins below, runs the CLI
// with every tool turned off (the model can only return text), and in an empty temp folder.

import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const VERSION = '0.2.0';
const PORT = Number(process.env.FIGURE_STUDIO_PORT || 8787);
const HOST = '127.0.0.1';
const TIMEOUT_MS = Number(process.env.FIGURE_STUDIO_TIMEOUT_MS || 180000);
const MAX_BODY = 1024 * 1024;

const ALLOWED = [
  'https://moazdevwahdan.github.io',
  'https://moazwahdan.github.io',
  ...(process.env.FIGURE_STUDIO_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
];
const originOk = (o) => !!o && (ALLOWED.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));

function findClaude() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
  const home = os.homedir();
  const extra = [path.join(home, '.local', 'bin', exe), path.join(home, '.claude', 'local', exe), '/usr/local/bin/claude', '/opt/homebrew/bin/claude'];
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude'];
  for (const d of dirs) for (const n of names) { const p = path.join(d, n); if (fs.existsSync(p)) return p; }
  for (const p of extra) if (fs.existsSync(p)) return p;
  return null;
}

const run = (bin, args, opts = {}) => spawnSync(bin, args, { encoding: 'utf8', timeout: 20000, shell: process.platform === 'win32' && /\.cmd$/i.test(bin), ...opts });

function claudeInfo() {
  const bin = findClaude();
  if (!bin) return { found: false, loggedIn: false };
  const v = run(bin, ['--version']);
  if (v.error || v.status !== 0) return { found: false, loggedIn: false, error: String(v.error || v.stderr).slice(0, 200) };
  const info = { found: true, version: v.stdout.trim().slice(0, 60), loggedIn: false };
  const a = run(bin, ['auth', 'status', '--json']);
  try {
    const j = JSON.parse(a.stdout);
    info.loggedIn = !!j.loggedIn;
    if (j.email) info.email = j.email;
  } catch { /* old CLI: leave loggedIn false, the first request will tell */ }
  return info;
}

let busy = false;

function ask({ prompt, system, model }) {
  return new Promise((resolve, reject) => {
    const bin = findClaude();
    if (!bin) return reject(Object.assign(new Error('Claude CLI was not found. Run the start command again.'), { code: 'no-claude' }));
    const args = ['-p', '--output-format', 'json', '--tools', '', '--no-session-persistence', '--disable-slash-commands'];
    if (model && /^[a-z0-9][a-z0-9.\-\[\]]{1,40}$/i.test(model)) args.push('--model', model);
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'figure-studio-'));
    const t0 = Date.now();
    const child = spawn(bin, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], shell: process.platform === 'win32' && /\.cmd$/i.test(bin), env: { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(Object.assign(new Error('Claude took too long (over ' + Math.round(TIMEOUT_MS / 1000) + ' s).'), { code: 'timeout' })); }, TIMEOUT_MS);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      fs.rmSync(cwd, { recursive: true, force: true });
      let j;
      try { j = JSON.parse(out); } catch { return reject(Object.assign(new Error('Claude returned something that is not JSON: ' + (out || err).slice(0, 300)), { code: 'bad-output' })); }
      if (j.is_error || j.subtype === 'error' || j.terminal_reason === 'api_error') {
        const msg = String(j.result || err || 'Claude returned an error').slice(0, 400);
        const login = /log ?in|auth|credential|401|api key/i.test(msg + err) || j.terminal_reason === 'api_error';
        return reject(Object.assign(new Error(msg), { code: login ? 'not-logged-in' : 'claude-error' }));
      }
      resolve({ ok: true, text: String(j.result ?? ''), costUsd: j.total_cost_usd, ms: Date.now() - t0 });
    });
    // The long instructions travel on stdin with the request (a command line is limited to ~32k characters on Windows).
    child.stdin.end((system ? '<instructions>\n' + String(system).slice(0, 120000) + '\n</instructions>\n\n' : '') + prompt);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const send = (code, body) => {
    const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    if (originOk(origin)) { h['Access-Control-Allow-Origin'] = origin; h['Vary'] = 'Origin'; }
    res.writeHead(code, h); res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') {
    if (!originOk(origin)) { res.writeHead(403); return res.end(); }
    const h = {
      'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, x-figure-studio',
      'Access-Control-Max-Age': '600',
    };
    // Chrome asks permission to reach a local server from a public page (Private/Local Network Access).
    if (req.headers['access-control-request-private-network']) h['Access-Control-Allow-Private-Network'] = 'true';
    res.writeHead(204, h); return res.end();
  }
  if (!originOk(origin)) return send(403, { ok: false, error: 'This page is not allowed to use the bridge.' });
  const url = (req.url || '').split('?')[0];
  if (req.method === 'GET' && url === '/health') return send(200, { ok: true, bridge: VERSION, claude: claudeInfo() });
  if (req.method === 'POST' && url === '/ask') {
    if (req.headers['x-figure-studio'] !== '1') return send(400, { ok: false, error: 'Missing x-figure-studio header.' });
    if (busy) return send(409, { ok: false, error: 'Another drawing is still running. Wait for it to finish.' });
    let body = ''; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) return send(413, { ok: false, error: 'Request too large.' }); body += chunk; }
    let payload;
    try { payload = JSON.parse(body); } catch { return send(400, { ok: false, error: 'Body is not JSON.' }); }
    if (typeof payload.prompt !== 'string' || !payload.prompt.trim()) return send(400, { ok: false, error: 'prompt is required.' });
    busy = true;
    try {
      const r = await ask(payload);
      return send(200, r);
    } catch (e) {
      return send(502, { ok: false, code: e.code || 'error', error: String(e.message || e).slice(0, 500) });
    } finally { busy = false; }
  }
  send(404, { ok: false, error: 'Not found.' });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.error(`\nPort ${PORT} is already in use. Figure Studio AI may already be running in another window.`); process.exit(1); }
  console.error(e); process.exit(1);
});
server.listen(PORT, HOST, () => {
  const info = claudeInfo();
  console.log(`\nFigure Studio AI bridge ${VERSION} is running on http://${HOST}:${PORT}`);
  console.log(info.found ? `Claude CLI ${info.version}${info.loggedIn ? ' (logged in' + (info.email ? ' as ' + info.email : '') + ')' : ' (NOT logged in: run  claude auth login )'}` : 'Claude CLI NOT found.');
  console.log('Keep this window open while you use Figure Studio. Press Ctrl+C to stop.\n');
});
