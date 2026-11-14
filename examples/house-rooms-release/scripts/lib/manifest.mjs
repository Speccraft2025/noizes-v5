// BLACK TAPES— release manifest: the one place that says what the twenty tracks are and where their media lives.
// Pure functions (no file system access of their own) so they can be unit tested; callers pass `exists(path)`.
//
// release.json → tracks[] has exactly TRACK_COUNT entries, one per room, numbered 1..20:
//   {
//     "number": 1,                               required, 1..20, unique, in order
//     "title": "…" | null,                       null until supplied — never invented
//     "artist": "…" | null,                      falls back to release primary_artist
//     "audio": { "file": "x.mp3",                playback file in source-audio/, packaged byte for byte
//                "master": "x.wav",              optional lossless master in source-audio/
//                "package_master": false } | null  include the master in the .nz too (large; see README)
//     "art": "art/tracks/01.jpg" | null,         optional cover/room art
//     "lyrics": { "source": "lyrics/01.txt",     plain text, one lyric line per line, supplied by the artist
//                 "sync": "lyrics/01.sync.json" } | null   written by `npm run lyrics:sync -- --track 01`
//     "room": { "floor": 1, "door": 1 },         optional; default floor = ceil(n/5), door = ((n-1) % 5) + 1
//     "note": { "title": "…", "text": "…", "placeholder": true } | null
//     "video": { "provider": "youtube", "video_id": "<11 chars>", "label": "Watch the video" } | null
//     "visual": { "layout": "den|rain|eq|orb|court|bar|neon|fire|pool|terrace", "color": "#rrggbb" } | null
//   }
export const TRACK_COUNT = 20, DOORS_PER_FLOOR = 5, FLOORS = 4;
export const LAYOUTS = ['den', 'rain', 'eq', 'orb', 'court', 'bar', 'neon', 'fire', 'pool', 'terrace'];
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i;
export const two = (n) => String(n).padStart(2, '0');

export function defaultRoom(n) { return { floor: Math.floor((n - 1) / DOORS_PER_FLOOR) + 1, door: ((n - 1) % DOORS_PER_FLOOR) + 1 }; }
export const roomIndex = (room) => (room.floor - 1) * DOORS_PER_FLOOR + (room.door - 1);

/**
 * Normalise and check release.json.
 * @param {object} cfg parsed release.json
 * @param {{ exists?: (relPath: string) => boolean }} io  relPath is relative to the project root
 * @returns {{ slots: object[], playable: object[], errors: string[], warnings: string[], blockers: string[] }}
 *   errors   — the manifest is malformed; no build in any mode
 *   blockers — fine for a development build, but a production build/validation must fail
 */
export function resolveManifest(cfg, io = {}) {
  const exists = io.exists || (() => true), errors = [], warnings = [], blockers = [];
  const list = Array.isArray(cfg && cfg.tracks) ? cfg.tracks : null;
  if (!list) return { slots: [], playable: [], errors: ['release.json: "tracks" must be an array of ' + TRACK_COUNT + ' track slots'], warnings, blockers };
  if (list.length !== TRACK_COUNT) errors.push(`release.json: expected exactly ${TRACK_COUNT} track slots, found ${list.length} (keep a slot with "audio": null for every track not yet supplied)`);
  const seenNum = new Set(), seenRoom = new Map(), seenFile = new Map(), slots = [];
  list.forEach((t, i) => {
    const where = `track ${t && t.number != null ? two(t.number) : '#' + (i + 1)}`;
    if (!t || typeof t !== 'object') { errors.push(`${where}: must be an object`); return; }
    const n = t.number;
    if (!Number.isInteger(n) || n < 1 || n > TRACK_COUNT) errors.push(`${where}: "number" must be an integer 1..${TRACK_COUNT}`);
    else if (seenNum.has(n)) errors.push(`${where}: duplicate track number`);
    else if (n !== i + 1) errors.push(`${where}: slots must be listed in order (slot ${i + 1} holds track ${n})`);
    seenNum.add(n);
    const room = t.room == null ? defaultRoom(n) : t.room;
    if (!room || !Number.isInteger(room.floor) || room.floor < 1 || room.floor > FLOORS || !Number.isInteger(room.door) || room.door < 1 || room.door > DOORS_PER_FLOOR) errors.push(`${where}: "room" must be { floor: 1..${FLOORS}, door: 1..${DOORS_PER_FLOOR} }`);
    else { const k = roomIndex(room); if (seenRoom.has(k)) errors.push(`${where}: floor ${room.floor} door ${room.door} is already track ${two(seenRoom.get(k))}`); seenRoom.set(k, n); }
    const audio = t.audio || null; let usable = false;
    if (audio) {
      if (typeof audio.file !== 'string' || !AUDIO_EXT.test(audio.file)) errors.push(`${where}: audio.file must be an audio filename in source-audio/`);
      else if (seenFile.has(audio.file)) errors.push(`${where}: audio.file "${audio.file}" is already track ${two(seenFile.get(audio.file))} — one recording per track, never reused`);
      else if (!exists('source-audio/' + audio.file)) blockers.push(`${where}: source-audio/${audio.file} is missing`);
      else usable = true;
      if (audio.file) seenFile.set(audio.file, n);
      if (audio.master != null && (typeof audio.master !== 'string' || !AUDIO_EXT.test(audio.master))) errors.push(`${where}: audio.master must be an audio filename`);
      else if (audio.master && !exists('source-audio/' + audio.master)) warnings.push(`${where}: master source-audio/${audio.master} is missing`);
      if (!t.title) errors.push(`${where}: has audio but no title — the title must be supplied, it is never taken from a guess`);
    } else blockers.push(`${where}: no audio supplied`);
    if (t.lyrics) {
      if (!t.lyrics.source || !exists(t.lyrics.source)) blockers.push(`${where}: lyric text ${t.lyrics.source || '(no source)'} is missing`);
      if (!t.lyrics.sync || !exists(t.lyrics.sync)) blockers.push(`${where}: lyric sync ${t.lyrics.sync || '(no sync path)'} has not been made — run npm run lyrics:sync -- --track ${two(n)}`);
    }
    if (t.art && !exists(t.art)) warnings.push(`${where}: art ${t.art} is missing (room shows without it)`);
    if (t.note && t.note.placeholder) blockers.push(`${where}: note is a placeholder`);
    if (t.video && (t.video.provider !== 'youtube' || !/^[A-Za-z0-9_-]{11}$/.test(t.video.video_id || ''))) errors.push(`${where}: video must be { provider: "youtube", video_id: <11-character id> }`);
    if (t.visual && t.visual.layout && !LAYOUTS.includes(t.visual.layout)) errors.push(`${where}: visual.layout must be one of ${LAYOUTS.join(', ')}`);
    if (t.visual && t.visual.color && !/^#[0-9a-f]{6}$/i.test(t.visual.color)) errors.push(`${where}: visual.color must be #rrggbb`);
    slots.push({ number: n, title: t.title || null, artist: t.artist || null, audio, usable, room, roomIndex: room && room.floor ? roomIndex(room) : i, art: t.art || null, lyrics: t.lyrics || null, note: t.note || null, video: t.video || null, visual: t.visual || null });
  });
  const playable = slots.filter((s) => s.usable);
  if (playable.length !== TRACK_COUNT) blockers.unshift(`only ${playable.length} of ${TRACK_COUNT} tracks have usable audio — production needs exactly ${TRACK_COUNT}`);
  const cover = cfg.cover || {};
  if (!cover.source) blockers.push('no release cover art supplied (cover.source)');
  else if (!exists(cover.source)) blockers.push(`cover ${cover.source} is missing`);
  else if (cover.status !== 'approved') blockers.push(`cover ${cover.source} is marked "${cover.status || 'unapproved'}" — set cover.status to "approved" once the artist signs it off`);
  for (const e of cfg.eggs || []) if (e.sample) blockers.push(`hidden reward "${e.code}" is sample text`);
  for (const g of (cfg.gallery && cfg.gallery.items) || []) { if (g.placeholder) blockers.push(`gallery image ${g.source} is a placeholder`); if (!exists(g.source)) warnings.push(`gallery image ${g.source} is missing`); }
  if (!cfg.primary_artist && slots.some((s) => s.audio && !s.artist)) blockers.push('no primary_artist, and some tracks have no artist');
  return { slots, playable, errors, warnings, blockers };
}

/** Throws with every reason, one per line, when a build or validation must not continue. */
export function assertBuildable(result, mode) {
  const lines = [...result.errors];
  if (mode === 'production') lines.push(...result.blockers);
  if (lines.length) {
    const head = mode === 'production' ? `Production build blocked (${lines.length} issue${lines.length === 1 ? '' : 's'}). A development build (npm run build) still works.` : 'release.json is not valid:';
    const err = new Error(head + '\n  - ' + lines.join('\n  - ')); err.lines = lines; throw err;
  }
}

/**
 * Deterministic gallery placement: every approved surface gets an image, varied across neighbours,
 * identical on every build and every session (no Math.random). Each item may restrict where it goes:
 *   { source, kind: "still"|"gif", placements: ["corridor","room"], floors?: [1..4], tracks?: [1..20] }
 * surfaces: [{ id, kind: "corridor"|"room", floor, track? }]
 * Returns { [surfaceId]: itemIndex } (surfaces with no allowed item are left out).
 */
export function placeGallery(items, surfaces, seed = 'black-tapes') {
  const out = {}; if (!items || !items.length) return out;
  const h = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const allowed = (it, s) => (!it.placements || it.placements.includes(s.kind)) && (!it.floors || it.floors.includes(s.floor)) && (!it.tracks || s.track == null || it.tracks.includes(s.track));
  const uses = new Array(items.length).fill(0); let prev = -1;
  for (const s of surfaces) {
    const ok = items.map((it, i) => i).filter((i) => allowed(items[i], s)); if (!ok.length) continue;
    // least-used first, then a stable per-surface hash; never the same image twice in a row when there is a choice
    ok.sort((a, b) => uses[a] - uses[b] || (h(seed + s.id + a) - h(seed + s.id + b)));
    const pick = ok.length > 1 && ok[0] === prev ? ok[1] : ok[0];
    out[s.id] = pick; uses[pick]++; prev = pick;
  }
  return out;
}
