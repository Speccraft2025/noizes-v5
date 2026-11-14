// Lyric text + tap-sync timing: parsing, merging, validation and serialisation.
// Pure ESM with no Node imports — used by the build, the validator, the local sync server AND the sync editor in the browser.
//
// lyrics/NN.txt        plain text supplied by the artist: one lyric line per line; blank lines separate verses and are not timed.
// lyrics/NN.sync.json  one file per track, written by the sync tool:
//   {
//     "format": "noizes-lyric-sync", "version": 1,
//     "track": 1, "audio": "Ipo siku.mp3", "duration": 125.2,
//     "text_sha1": "<hash of the normalised lyric lines>",
//     "lines": [ { "text": "first line", "t": 12.34 }, { "text": "second line", "t": null }, … ],   t in seconds, null = not tapped yet
//     "updated_at": "2026-11-14T12:00:00.000Z"
//   }
export const FORMAT = 'noizes-lyric-sync', VERSION = 1;

/** Lyric lines from the supplied text: trimmed, blank lines dropped. Never edits wording. */
export function parseLyricText(text) {
  return String(text || '').replace(/^﻿/, '').split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => l.length > 0);
}

/** Small stable hash (FNV-1a, hex) of the line list, so a sync file knows which version of the text it was made for. */
export function textHash(lines) {
  let h = 2166136261; const s = lines.join('\n');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function createSync({ track, audio, duration, lines }) {
  return { format: FORMAT, version: VERSION, track, audio, duration: round(duration), text_sha1: textHash(lines), lines: lines.map((text) => ({ text, t: null })), updated_at: null };
}

/**
 * Re-open a sync against the (possibly edited) lyric text. Timestamps carry over for lines whose text is unchanged,
 * matched in order, so an artist can fix a typo without re-tapping the whole song.
 * @returns {{ sync, kept: number, dropped: number, changed: boolean }}
 */
export function mergeSync(existing, lines, meta = {}) {
  const fresh = createSync({ track: meta.track ?? existing?.track, audio: meta.audio ?? existing?.audio, duration: meta.duration ?? existing?.duration, lines });
  if (!existing || !Array.isArray(existing.lines)) return { sync: fresh, kept: 0, dropped: 0, changed: false };
  const old = existing.lines; let j = 0, kept = 0;
  for (let i = 0; i < lines.length; i++) {
    // same position, same words: keep; otherwise look ahead in the old list for the next unchanged line
    let k = -1;
    for (let q = j; q < old.length; q++) if (old[q].text === lines[i]) { k = q; break; }
    if (k >= 0) { fresh.lines[i].t = num(old[k].t); if (fresh.lines[i].t != null) kept++; j = k + 1; }
  }
  const before = old.filter((l) => num(l.t) != null).length;
  fresh.updated_at = existing.updated_at || null;
  // a carried-over timestamp that now breaks the order is cleared rather than trusted
  let last = -Infinity; for (const l of fresh.lines) { if (l.t == null) continue; if (l.t <= last) { l.t = null; kept--; } else last = l.t; }
  return { sync: fresh, kept, dropped: before - kept, changed: existing.text_sha1 !== fresh.text_sha1 };
}

/**
 * @param {object} sync
 * @param {{ duration?: number, lines?: string[] }} against  the real track duration and the current lyric text
 * @returns {{ ok: boolean, complete: boolean, synced: number, total: number, errors: string[], warnings: string[], bad: number[] }}
 *   ok        — structurally sound and every timestamp present is in order and inside the track
 *   complete  — ok, and every line has a timestamp
 */
export function validateSync(sync, against = {}) {
  const errors = [], warnings = [], bad = [];
  if (!sync || typeof sync !== 'object') return { ok: false, complete: false, synced: 0, total: 0, errors: ['not a JSON object'], warnings, bad };
  if (sync.format !== FORMAT) errors.push(`format must be "${FORMAT}"`);
  if (sync.version !== VERSION) errors.push(`version must be ${VERSION}`);
  if (!Array.isArray(sync.lines)) return { ok: false, complete: false, synced: 0, total: 0, errors: errors.concat('lines must be an array'), warnings, bad };
  const duration = num(against.duration) ?? num(sync.duration);
  if (duration == null || duration <= 0) errors.push('track duration is unknown');
  let last = -Infinity, lastI = -1, synced = 0;
  sync.lines.forEach((l, i) => {
    if (!l || typeof l.text !== 'string' || !l.text.trim()) { errors.push(`line ${i + 1}: text is missing`); bad.push(i); return; }
    if (l.t === null || l.t === undefined) return;
    if (typeof l.t !== 'number' || !Number.isFinite(l.t)) { errors.push(`line ${i + 1}: timestamp must be a number of seconds or null`); bad.push(i); return; }
    if (l.t < 0) { errors.push(`line ${i + 1}: timestamp ${fmtTime(l.t)} is before the start of the track`); bad.push(i); }
    else if (duration != null && l.t >= duration) { errors.push(`line ${i + 1}: timestamp ${fmtTime(l.t)} is at or after the end of the track (${fmtTime(duration)})`); bad.push(i); }
    if (l.t <= last) { errors.push(`line ${i + 1}: ${fmtTime(l.t)} is not after line ${lastI + 1} (${fmtTime(last)}) — timestamps must increase`); bad.push(i); }
    else { last = l.t; lastI = i; }
    synced++;
  });
  if (Array.isArray(against.lines)) {
    if (against.lines.length !== sync.lines.length || against.lines.some((t, i) => sync.lines[i] && sync.lines[i].text !== t)) errors.push('the lyric text has changed since this sync was made — reopen it in the sync tool to carry timestamps over');
  }
  if (duration != null && num(sync.duration) != null && Math.abs(num(sync.duration) - duration) > 0.6) warnings.push(`sync was made against a ${fmtTime(sync.duration)} file but the track is ${fmtTime(duration)} — was the audio replaced?`);
  const total = sync.lines.length, ok = errors.length === 0;
  if (ok && synced < total) warnings.push(`${total - synced} of ${total} lines are not tapped yet`);
  return { ok, complete: ok && synced === total && total > 0, synced, total, errors, warnings, bad };
}

/** Stable, diff-friendly JSON: one lyric line per row. */
export function serializeSync(sync) {
  const head = { format: sync.format, version: sync.version, track: sync.track, audio: sync.audio, duration: round(sync.duration), text_sha1: sync.text_sha1, updated_at: sync.updated_at };
  const body = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  const rows = sync.lines.map((l) => `    { "text": ${JSON.stringify(l.text)}, "t": ${l.t == null ? 'null' : JSON.stringify(round(l.t))} }`);
  return body + ',\n  "lines": [\n' + rows.join(',\n') + '\n  ]\n}\n';
}

/** The timed lines the player needs: [{ t, text }] in order (untapped lines are left out). */
export function toRuntime(sync) { return sync.lines.filter((l) => l.t != null).map((l) => ({ t: round(l.t), text: l.text })); }

/** Index of the line sounding at time t in a sorted [{ t }] list, or -1 before the first. */
export function lineAt(lines, t) { let lo = 0, hi = lines.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }

export function fmtTime(s) { if (s == null || !Number.isFinite(+s)) return '—'; s = +s; const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + r.toFixed(2).padStart(5, '0'); }
/** "1:02.50", "62.5", "1:02" → seconds; null when it cannot be read. */
export function parseTime(v) { const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(String(v)); if (!m) return null; return round((m[1] ? +m[1] * 60 : 0) + +m[2]); }
function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function round(v) { return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v; }
