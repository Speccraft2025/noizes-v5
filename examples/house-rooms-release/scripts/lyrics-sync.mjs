// Creator-only lyric tap-sync tool. Local only: binds to 127.0.0.1, never ships in the .nz.
//   npm run lyrics:sync -- --track 01 [--port 4320]
// Loads source-audio/<file> and lyrics/NN.txt for that track slot, serves the editor in tools/lyric-sync/, and writes
// lyrics/NN.sync.json when you press Save. If release.json has no "lyrics" entry for the track yet, Save adds one.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile, rename, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLyricText, mergeSync, validateSync, serializeSync, createSync } from './lib/lyrics.mjs';
import { two } from './lib/manifest.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const N = parseInt(arg('track', ''), 10), PORT = Number(arg('port', 4320));
if (!(N >= 1 && N <= 20)) { console.error('Usage: npm run lyrics:sync -- --track 01   (a track slot number 1..20)'); process.exit(1); }
const RELEASE = join(ROOT, 'release.json');
const cfg = JSON.parse(await readFile(RELEASE, 'utf8')), slot = (cfg.tracks || []).find((t) => t.number === N);
if (!slot) { console.error(`release.json has no slot ${two(N)}`); process.exit(1); }
if (!slot.audio || !slot.audio.file) { console.error(`Track ${two(N)} has no audio in release.json yet. Add tracks[${N - 1}].audio.file first.`); process.exit(1); }
const AUDIO = join(ROOT, 'source-audio', slot.audio.file);
if (!existsSync(AUDIO)) { console.error(`Missing ${AUDIO}`); process.exit(1); }
// --dir <folder> reads NN.txt and writes NN.sync.json there instead (rehearsal/testing; release.json is then left alone)
const DIR = arg('dir', null);
const TEXT_REL = DIR ? join(DIR, `${two(N)}.txt`) : (slot.lyrics && slot.lyrics.source) || `lyrics/${two(N)}.txt`, SYNC_REL = DIR ? join(DIR, `${two(N)}.sync.json`) : (slot.lyrics && slot.lyrics.sync) || `lyrics/${two(N)}.sync.json`;
const TEXT = DIR ? TEXT_REL : join(ROOT, TEXT_REL), SYNC = DIR ? SYNC_REL : join(ROOT, SYNC_REL);
if (!existsSync(TEXT)) {
  console.error(`No lyric text for track ${two(N)} (${slot.title}).\nCreate ${TEXT_REL}: plain text, one lyric line per line, exactly as the artist supplied it. Blank lines separate verses.\nThe tool never writes or guesses lyric text.`);
  process.exit(1);
}
const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', AUDIO]).toString().trim());
const TOOL = join(ROOT, 'tools', 'lyric-sync');

async function state() {
  const lines = parseLyricText(await readFile(TEXT, 'utf8'));
  let existing = null; if (existsSync(SYNC)) { try { existing = JSON.parse(await readFile(SYNC, 'utf8')); } catch (e) { existing = null; } }
  const merged = existing ? mergeSync(existing, lines, { track: N, audio: slot.audio.file, duration }) : { sync: createSync({ track: N, audio: slot.audio.file, duration, lines }), kept: 0, dropped: 0, changed: false };
  return { track: N, title: slot.title, artist: slot.artist || cfg.primary_artist || '', audio: slot.audio.file, duration, textPath: TEXT_REL, syncPath: SYNC_REL, exists: !!existing, reopened: merged, sync: merged.sync, validation: validateSync(merged.sync, { duration, lines }) };
}

async function save(body) {
  const lines = parseLyricText(await readFile(TEXT, 'utf8'));
  const sync = { ...body, track: N, audio: slot.audio.file, duration };
  const v = validateSync(sync, { duration, lines });
  if (!v.ok) return { status: 422, body: { ok: false, validation: v } };
  sync.updated_at = new Date().toISOString();
  await mkdir(dirname(SYNC), { recursive: true });
  const tmp = SYNC + '.tmp'; await writeFile(tmp, serializeSync(sync)); await rename(tmp, SYNC); // atomic: never a half-written file
  // re-read what is on disk, so "saved" means it really is there
  const back = JSON.parse(await readFile(SYNC, 'utf8')), check = validateSync(back, { duration, lines });
  let manifestUpdated = false;
  const fresh = JSON.parse(await readFile(RELEASE, 'utf8')), s = fresh.tracks.find((t) => t.number === N);
  if (!DIR && !s.lyrics) { s.lyrics = { source: TEXT_REL, sync: SYNC_REL }; await writeFile(RELEASE, JSON.stringify(fresh, null, 2) + '\n'); manifestUpdated = true; }
  return { status: 200, body: { ok: check.ok, path: SYNC_REL, saved_at: back.updated_at, validation: check, manifestUpdated } };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg' };
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
createServer(async (req, res) => {
  try {
    // local tool: refuse anything that is not addressed to this machine (DNS-rebinding guard)
    const host = String(req.headers.host || '').replace(/:\d+$/, '');
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) return send(res, 403, 'local only', 'text/plain');
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    if (p === '/' || p === '/index.html') return send(res, 200, await readFile(join(TOOL, 'index.html')), TYPES['.html']);
    if (p === '/editor.js') return send(res, 200, await readFile(join(TOOL, 'editor.js')), TYPES['.js']);
    if (p === '/lib/lyrics.mjs') return send(res, 200, await readFile(join(ROOT, 'scripts', 'lib', 'lyrics.mjs')), TYPES['.mjs']);
    if (p === '/api/state' && req.method === 'GET') return send(res, 200, await state());
    if (p === '/api/save' && req.method === 'POST') {
      if (req.headers.origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin)) return send(res, 403, { ok: false, error: 'cross-origin save refused' });
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 2e6) return send(res, 413, { ok: false, error: 'too large' }); }
      let body; try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { ok: false, error: 'invalid JSON' }); }
      const r = await save(body); return send(res, r.status, r.body);
    }
    if (p === '/audio') { // the supplied file, with Range support so seeking works
      const st = statSync(AUDIO), head = { 'Content-Type': TYPES[extname(AUDIO).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m) { const start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; } res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 }); createReadStream(AUDIO, { start, end }).pipe(res); }
      else { res.writeHead(200, { ...head, 'Content-Length': st.size }); createReadStream(AUDIO).pipe(res); }
      return;
    }
    send(res, 404, 'Not found', 'text/plain');
  } catch (e) { send(res, 500, { ok: false, error: String(e && e.message || e) }); }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Lyric sync — track ${two(N)} "${slot.title}" (${duration.toFixed(1)} s)\n  text  ${TEXT_REL}\n  sync  ${SYNC_REL}${existsSync(SYNC) ? ' (exists — continuing where you left off)' : ' (new)'}\nOpen http://127.0.0.1:${PORT}/  ·  Ctrl+C to stop`);
});
