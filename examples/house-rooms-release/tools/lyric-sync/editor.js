// Lyric tap-sync editor. Every timestamp is the real <audio> playhead at the moment of the key press.
import { validateSync, serializeSync, fmtTime, parseTime, lineAt } from '/lib/lyrics.mjs';
const $ = (id) => document.getElementById(id), audio = $('audio');
let S = null, sync = null, cursor = 0, dirty = false, history = [], playingIdx = -1, duration = 0;

const status = (text, kind) => { $('status').textContent = text; $('status').className = kind || ''; };
const timed = () => sync.lines.filter((l) => l.t != null).length;
function firstUntimed() { const i = sync.lines.findIndex((l) => l.t == null); return i < 0 ? sync.lines.length : i; }

async function load() {
  const r = await fetch('/api/state'); S = await r.json(); sync = S.sync; duration = S.duration;
  $('title').textContent = `${String(S.track).padStart(2, '0')} — ${S.title}`;
  $('meta').textContent = `${S.audio} · ${fmtTime(S.duration)} · ${S.textPath} → ${S.syncPath}`;
  cursor = firstUntimed(); build(); report();
  const t = timed();
  if (S.exists) {
    const ro = S.reopened; status(`Reopened · ${t} of ${sync.lines.length} lines timed`, 'saved');
    if (ro.changed) note(`The lyric text changed since the last save: ${ro.kept} timestamps carried over, ${ro.dropped} need re-tapping.`, 'warn');
    // continue a partial sync a little before the last stamped line
    const last = sync.lines.slice(0, cursor).reverse().find((l) => l.t != null); if (last) audio.currentTime = Math.max(0, last.t - 3);
  } else status('New — nothing saved yet', 'dirty');
}

function build() {
  const ol = $('lines'); ol.replaceChildren();
  sync.lines.forEach((l, i) => {
    const li = document.createElement('li'), n = document.createElement('span'), inp = document.createElement('input'), txt = document.createElement('span');
    n.className = 'n'; n.textContent = String(i + 1).padStart(2, '0'); txt.className = 'txt'; txt.textContent = l.text;
    inp.value = l.t == null ? '' : fmtTime(l.t); inp.placeholder = '—'; inp.setAttribute('aria-label', `Time for line ${i + 1}`);
    inp.addEventListener('change', () => { const v = inp.value.trim() === '' ? null : parseTime(inp.value); if (inp.value.trim() !== '' && v == null) { inp.value = l.t == null ? '' : fmtTime(l.t); note(`Could not read "${inp.value}" — use m:ss.cc`, 'err'); return; } history.push({ i, prev: l.t, cursor }); l.t = v; changed(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); e.stopPropagation(); });
    li.addEventListener('click', (e) => { if (e.target === inp) return; cursor = i; paint(); });
    li.append(n, inp, txt); ol.appendChild(li);
  });
  paint();
}
function paint() {
  const v = validateSync(sync, { duration }), bad = new Set(v.bad), items = $('lines').children;
  for (let i = 0; i < items.length; i++) { const li = items[i], l = sync.lines[i]; li.classList.toggle('timed', l.t != null); li.classList.toggle('cursor', i === cursor); li.classList.toggle('bad', bad.has(i)); li.classList.toggle('playing', i === playingIdx); const inp = li.children[1]; if (document.activeElement !== inp) inp.value = l.t == null ? '' : fmtTime(l.t); }
  $('next-text').textContent = cursor < sync.lines.length ? `${cursor + 1}. ${sync.lines[cursor].text}` : 'all lines are timed';
  const cur = items[cursor]; if (cur && !audio.paused) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function report() {
  const v = validateSync(sync, { duration }), r = $('report'); r.replaceChildren();
  const add = (t, c) => { const s = document.createElement('span'); s.textContent = t; if (c) s.className = c; r.append(s, document.createElement('br')); };
  add(`${v.synced} of ${v.total} lines timed${v.complete ? ' — complete' : ''}.`);
  v.errors.slice(0, 4).forEach((e) => add(e, 'err')); v.warnings.filter((w) => !/not tapped yet/.test(w)).forEach((w) => add(w, 'warn'));
  $('save').disabled = !v.ok; return v;
}
function note(t, kind) { const r = $('report'), s = document.createElement('span'); s.textContent = t; s.className = kind || ''; r.prepend(s, document.createElement('br')); }
function changed() { dirty = true; status('Unsaved changes', 'dirty'); paint(); report(); }

function tap() {
  if (audio.paused) { play(); return; } // first press starts playback, it does not stamp
  if (cursor >= sync.lines.length) { note('Every line is already timed. Click a line to re-time it.', 'warn'); return; }
  const t = Math.round(audio.currentTime * 1000) / 1000;
  history.push({ i: cursor, prev: sync.lines[cursor].t, cursor }); sync.lines[cursor].t = t;
  cursor = Math.min(sync.lines.length, cursor + 1); changed();
}
function undo() { const h = history.pop(); if (!h) { note('Nothing to undo.', 'warn'); return; } sync.lines[h.i].t = h.prev; cursor = h.cursor; changed(); }
function replay() { const i = Math.max(0, cursor - 1), l = sync.lines.slice(0, i + 1).reverse().find((q) => q.t != null); audio.currentTime = l ? Math.max(0, l.t - 0.4) : 0; play(); }
function play() { const p = audio.play(); if (p && p.catch) p.catch(() => note('The browser blocked playback — press Play.', 'err')); }
async function save() {
  const v = report(); if (!v.ok) { status('Not saved — fix the marked times', 'error'); return; }
  status('Saving…', 'dirty');
  try {
    const r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sync) }), j = await r.json();
    if (!r.ok || !j.ok) { status('Not saved — ' + ((j.validation && j.validation.errors[0]) || j.error || r.status), 'error'); return; }
    dirty = false; sync.updated_at = j.saved_at;
    status(`Saved ✓ ${j.validation.synced}/${j.validation.total} lines · ${j.path} · ${new Date(j.saved_at).toLocaleTimeString()}`, 'saved');
    if (j.manifestUpdated) note(`release.json now points this track at ${j.path}.`, '');
  } catch (e) { status('Not saved — the sync server is not running', 'error'); }
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const two = (n) => String(n).padStart(2, '0');
$('export').addEventListener('click', () => download(`${two(S.track)}.sync.json`, serializeSync(sync), 'application/json'));
$('export-lrc').addEventListener('click', () => download(`${two(S.track)}.lrc`, `[ti:${S.title}]\n` + sync.lines.filter((l) => l.t != null).map((l) => { const m = Math.floor(l.t / 60), s = (l.t - m * 60).toFixed(2).padStart(5, '0'); return `[${two(m)}:${s}]${l.text}`; }).join('\n') + '\n', 'text/plain'));

$('play').addEventListener('click', () => (audio.paused ? play() : audio.pause()));
$('back5').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
$('fwd5').addEventListener('click', () => { audio.currentTime = Math.min(duration - 0.1, audio.currentTime + 5); });
$('undo').addEventListener('click', undo); $('replay').addEventListener('click', replay); $('save').addEventListener('click', save);
$('rate').addEventListener('change', (e) => { audio.playbackRate = +e.target.value; audio.preservesPitch = true; });
let seeking = false;
$('seek').addEventListener('input', () => { seeking = true; $('time').textContent = `${fmtTime($('seek').value / 1000 * duration)} / ${fmtTime(duration)}`; });
$('seek').addEventListener('change', () => { audio.currentTime = $('seek').value / 1000 * duration; seeking = false; });
audio.addEventListener('play', () => { $('play').firstChild.textContent = 'Pause'; });
audio.addEventListener('pause', () => { $('play').firstChild.textContent = 'Play'; });
audio.addEventListener('loadedmetadata', () => { if (Math.abs(audio.duration - duration) > 0.6) note(`The browser reads ${fmtTime(audio.duration)} but ffprobe reads ${fmtTime(duration)}.`, 'warn'); });
(function loop() {
  requestAnimationFrame(loop); if (!sync) return;
  if (!seeking) { $('seek').value = Math.round(audio.currentTime / (duration || 1) * 1000); $('time').textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(duration)}`; }
  const timedLines = sync.lines.map((l, i) => ({ t: l.t, i })).filter((l) => l.t != null), k = lineAt(timedLines, audio.currentTime), p = k >= 0 ? timedLines[k].i : -1;
  if (p !== playingIdx) { playingIdx = p; paint(); }
})();
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' && e.target.type !== 'range' || e.target.tagName === 'SELECT')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); tap(); }
  else if (e.key === 'p' || e.key === 'P' || e.key === 'k' || e.key === 'K') { e.preventDefault(); audio.paused ? play() : audio.pause(); }
  else if (e.key === 'Backspace' || e.key === 'z' || e.key === 'Z') { e.preventDefault(); undo(); }
  else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); replay(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - (e.shiftKey ? 1 : 5)); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); audio.currentTime = Math.min(duration - 0.1, audio.currentTime + (e.shiftKey ? 1 : 5)); }
});
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
load().catch((e) => status('Could not load: ' + e.message, 'error'));
