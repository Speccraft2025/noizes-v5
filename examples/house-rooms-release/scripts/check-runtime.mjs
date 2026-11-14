// Runs the in-page self-test (src/selftest.js) of the last development build in headless Chrome and reports it.
//   npm run check:runtime            (needs Google Chrome; skips with a notice when it is not installed)
// Checks: one room per track, tour start, manual exit from autoplay, no surprise advance, sealed doors, 160 random
// navigation steps with never two songs at once and nothing stuck, lyric overlay, state saved on hide, one render loop.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.log('SKIP check:runtime — Google Chrome not found (set CHROME=/path/to/chrome).'); process.exit(0); }
const last = JSON.parse(readFileSync(join(ROOT, 'build', 'last-build.json'), 'utf8'));
if (last.mode === 'production') { console.log('SKIP check:runtime — the self-test ships in development builds only. Run npm run build first.'); process.exit(0); }
const PORT = 4399, server = spawn(process.execPath, [join(ROOT, 'scripts', 'serve.mjs'), String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const profile = mkdtempSync(join(tmpdir(), 'nz-selftest-')), DBG = 9333;
const chrome = spawn(CHROME, ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--mute-audio', `--user-data-dir=${profile}`, '--window-size=390,844', `--remote-debugging-port=${DBG}`, 'about:blank'], { stdio: 'ignore' });
const cleanup = () => { try { chrome.kill(); } catch (e) {} server.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch (e) {} };
let dom = '';
try {
  // a minimal DevTools-protocol client: open the page, poll for the verdict (Node's built-in fetch/WebSocket, no dependencies)
  let target = null;
  for (let i = 0; i < 50 && !target; i++) { await new Promise((r) => setTimeout(r, 200)); try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === 'page'); } catch (e) {} }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const call = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await call('Page.navigate', { url: `http://127.0.0.1:${PORT}/experience.html?selftest=1` });
  for (let i = 0; i < 240 && !dom; i++) { await new Promise((r) => setTimeout(r, 500)); const r = await call('Runtime.evaluate', { expression: "(document.getElementById('selftest-result')||{}).textContent||''", returnByValue: true }); dom = (r.result && r.result.result && r.result.result.value) || ''; }
  ws.close();
} finally { cleanup(); }
if (!dom) { console.error('INVALID — the self-test did not report within 2 minutes (page failed to boot?)'); process.exit(1); }
const r = JSON.parse(dom);
for (const c of r.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.info !== '' ? ' — ' + c.info : ''}`);
for (const e of r.errors) console.log('ERROR ' + e);
console.log(r.pass ? '\nRUNTIME SELF-TEST PASSED' : '\nRUNTIME SELF-TEST FAILED'); process.exit(r.pass ? 0 : 1);
