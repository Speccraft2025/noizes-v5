// Builds build/BLACK-TAPES/ and the .nz from src/, release.json (see scripts/lib/manifest.mjs), source-audio/, lyrics/ and analysis/.
//   npm run build                    development build: whatever is supplied so far, clearly labelled in the UI and metadata
//   npm run build -- --production    refuses to build unless all 20 tracks (and everything else marked as a blocker) are ready
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
import { parseLyricText, validateSync, toRuntime } from './lib/lyrics.mjs';
import { resolveManifest, assertBuildable, placeGallery, two, TRACK_COUNT, DOORS_PER_FLOOR, FLOORS } from './lib/manifest.mjs';
const MODE = process.argv.includes('--production') || process.env.NZ_BUILD_MODE === 'production' ? 'production' : 'development';
const NAME = 'BLACK-TAPES';
const PKG = join(ROOT, 'build', NAME), OUT = join(ROOT, 'dist', MODE === 'production' ? `${NAME}.nz` : `${NAME}-DEVELOPMENT.nz`);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const json = (v) => JSON.stringify(v, null, 2) + '\n';
const put = async (p, v) => { await mkdir(dirname(p), { recursive: true }); await writeFile(p, v); };
const cfg = JSON.parse(await readFile(join(ROOT, 'release.json'), 'utf8'));
const M = resolveManifest(cfg, { exists: (p) => existsSync(join(ROOT, p)) });
try { assertBuildable(M, MODE); } catch (e) { console.error(e.message); process.exit(1); }
for (const w of M.warnings) console.warn('warning: ' + w);
const ANALYSIS = join(ROOT, 'analysis', 'analysis.json');
let analysis = existsSync(ANALYSIS) ? JSON.parse(await readFile(ANALYSIS, 'utf8')) : {};
if (M.playable.some((s) => !analysis[s.audio.file])) { execFileSync('node', [join(ROOT, 'scripts', 'analyze.mjs')], { stdio: 'inherit' }); analysis = JSON.parse(await readFile(ANALYSIS, 'utf8')); }
const ffprobe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg' };
// stills → small JPEG data URIs (they must load inside the sandboxed viewer, over http and from file://)
const tmpJpg = async (args) => { const tmp = join(ROOT, 'build', `tmp-${process.pid}-${Math.random().toString(36).slice(2)}.jpg`); execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, tmp]); const b = await readFile(tmp); await rm(tmp); return 'data:image/jpeg;base64,' + b.toString('base64'); };

await rm(PKG, { recursive: true, force: true }); await mkdir(join(PKG, 'audio'), { recursive: true });

// --- Three.js: converted from the repository's local ESM build to an inline global (same approach as the reference album) ---
const threeDir = join(ROOT, '..', '..', 'studio', 'node_modules', 'three');
const threeVersion = JSON.parse(await readFile(join(threeDir, 'package.json'), 'utf8')).version;
const exportObject = (source) => { const m = source.match(/export\{([^}]*)\};?\s*$/); if (!m) throw new Error('Unable to convert local Three.js export'); const object = m[1].split(',').map((e) => { const p = e.trim().split(/\s+as\s+/); return `${JSON.stringify(p[1] || p[0])}:${p[0]}`; }).join(','); return { body: source.slice(0, m.index), object }; };
let core = await readFile(join(threeDir, 'build', 'three.core.min.js'), 'utf8'), three = await readFile(join(threeDir, 'build', 'three.module.min.js'), 'utf8');
const coreExport = exportObject(core); core = `(()=>{${coreExport.body}window.__THREE_CORE__={${coreExport.object}};})();`;
const coreImport = three.match(/import\{([^}]*)\}from"\.\/three\.core\.min\.js";/); if (!coreImport) throw new Error('Unable to convert local Three.js core import');
const destructured = coreImport[1].split(',').map((e) => { const p = e.trim().split(/\s+as\s+/); return p.length === 2 ? `${p[0]}:${p[1]}` : p[0]; }).join(',');
three = three.replace(coreImport[0], `const{${destructured}}=window.__THREE_CORE__;`).replace(/export\{[^}]*\}from"\.\/three\.core\.min\.js";/, '');
const threeExport = exportObject(three);
const threeRuntime = (core + `(()=>{${threeExport.body}window.THREE=Object.assign(window.__THREE_CORE__,{${threeExport.object}});delete window.__THREE_CORE__;})();`).replace(/<\/script/gi, '<\\/script');

// --- tracks: one per room, strictly. Only supplied audio is packaged, byte for byte. ---
const tracks = [], components = [], runtimeTracks = [], media = []; let n = 0;
const component = async (fields, path) => { const b = await readFile(join(PKG, path)); const c = { component_id: `component-${++n}`, ...fields, path, size: b.length, sha256: sha(b) }; components.push(c); return c; };
for (const s of M.playable) {
  const id = `track-${two(s.number)}`, file = s.audio.file, ext = file.split('.').pop().toLowerCase(), path = `audio/${id}.${ext}`;
  await cp(join(ROOT, 'source-audio', file), join(PKG, path));
  const a = analysis[file]; if (!a) throw new Error(`No analysis for ${file}; run npm run analyze`);
  const duration = ffprobe(join(PKG, path));
  const audio = await component({ scope: 'track', track_id: id, type: 'audio', role: 'primary_master', mime: MIME[ext] }, path);
  const row = { file, packaged: path, bytes: audio.size, kbps: Math.round(audio.size * 8 / duration / 1000) };
  if (s.audio.master && s.audio.package_master && existsSync(join(ROOT, 'source-audio', s.audio.master))) { // optional lossless master: archived, never loaded by the player
    const mext = s.audio.master.split('.').pop().toLowerCase(), mpath = `audio/masters/${id}.${mext}`; await mkdir(join(PKG, 'audio', 'masters'), { recursive: true });
    await cp(join(ROOT, 'source-audio', s.audio.master), join(PKG, mpath)); const m = await component({ scope: 'track', track_id: id, type: 'audio', role: 'lossless_master', mime: MIME[mext] }, mpath); row.master = { file: s.audio.master, bytes: m.size };
  } else if (s.audio.master) row.master = { file: s.audio.master, packaged: false };
  media.push(row);
  const artist = s.artist || cfg.primary_artist || '';
  tracks.push({ track_id: id, disc_number: 1, track_number: s.number, position: s.number, title: s.title, primary_artist: artist, primary_audio_component: audio.component_id, duration_ms: Math.round(duration * 1000), hidden: false, bonus: false });
  // synced lyrics: the artist's text + the tap-sync file; partial syncs are allowed in development, production needs every line timed
  let lyrics = null;
  if (s.lyrics && existsSync(join(ROOT, s.lyrics.source)) && existsSync(join(ROOT, s.lyrics.sync))) {
    const lines = parseLyricText(await readFile(join(ROOT, s.lyrics.source), 'utf8')), sync = JSON.parse(await readFile(join(ROOT, s.lyrics.sync), 'utf8'));
    const v = validateSync(sync, { duration, lines });
    if (!v.ok) { console.error(`track ${two(s.number)}: ${s.lyrics.sync} is invalid:\n  - ${v.errors.join('\n  - ')}`); process.exit(1); }
    if (MODE === 'production' && !v.complete) { console.error(`track ${two(s.number)}: only ${v.synced} of ${v.total} lyric lines are timed — finish with npm run lyrics:sync -- --track ${two(s.number)}`); process.exit(1); }
    v.warnings.forEach((w) => console.warn(`warning: track ${two(s.number)} lyrics: ${w}`));
    lyrics = toRuntime(sync);
    await put(join(PKG, 'lyrics', `${id}.json`), json({ track_id: id, source: 'tap-synced by the creator (noizes-lyric-sync v1)', complete: v.complete, lines: sync.lines }));
    await component({ scope: 'track', track_id: id, type: 'lyrics', role: 'synced_lyrics', mime: 'application/json' }, `lyrics/${id}.json`);
  }
  runtimeTracks.push({ id, n: s.number, room: s.roomIndex, key: `${id}:${audio.sha256.slice(0, 8)}`, screen: s.video || null, title: s.title, artist, src: path, duration: Math.round(duration * 100) / 100, bpm: a.bpm_estimate, onset: a.percussion_onset_s || 0, rises: a.energy_rises.map((r) => r.t), drops: a.energy_drops.map((r) => r.t), energy: a.energy_1s.map((v) => Math.round(v * 100) / 100), lyrics });
}
await put(join(PKG, 'analysis', 'analysis.json'), json(Object.fromEntries(M.playable.map((s, i) => [tracks[i].track_id, { source_file: s.audio.file, room: { floor: s.room.floor, door: s.room.door }, ...analysis[s.audio.file] }]))));
await component({ scope: 'release', type: 'analysis', role: 'audio_analysis' }, 'analysis/analysis.json');
const cover = cfg.cover && cfg.cover.source && existsSync(join(ROOT, cfg.cover.source)) ? cfg.cover : null;
if (cover) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(ROOT, cover.source), '-vf', 'crop=ih:ih,scale=1000:1000', '-q:v', '3', join(PKG, 'cover.jpg')]);
  await component({ scope: 'release', type: 'image', role: 'cover_artwork', mime: 'image/jpeg' }, 'cover.jpg');
}

// --- runtime config ---
const read = (f) => readFile(join(ROOT, 'src', f), 'utf8');
const intro = await read('intro.js');
// selftest.js (driven by npm run check:runtime) ships in development builds only
const runtime = (await Promise.all(['textures.js', 'world.js', 'post.js', 'matte.js', 'audio.js', 'app.js', ...(MODE === 'production' ? [] : ['selftest.js'])].map(read))).join('\n');
const resumeKey = `nz-release-resume:${cfg.release_id}:${cfg.edition_id}:${cfg.copy_id}`;
// the splash shows the supplied cover full screen
const coverData = cover ? await tmpJpg(['-i', join(ROOT, cover.source), '-vf', "scale='min(1400,iw)':-2", '-q:v', '4']) : null;
// images: gallery items and per-track art share one list; GIFs (or an 'animate' stand-in) become a 4x4 sheet the runtime steps through
const images = [];
const addImage = async (it) => {
  const src = join(ROOT, it.source), isGif = /\.gif$/i.test(it.source);
  if (it.animate || isGif) {
    const vf = isGif ? 'fps=6,scale=256:192:force_original_aspect_ratio=increase,crop=256:192,tile=4x4' : "zoompan=z='1+0.018*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=16:s=256x192:fps=6,tile=4x4";
    images.push({ src: await tmpJpg(['-i', src, '-vf', vf, '-frames:v', '1', '-q:v', '4']), anim: { cols: 4, rows: 4, n: 16, fps: 6 } });
  } else images.push({ src: await tmpJpg(['-i', src, '-vf', `${it.crop ? `crop=${it.crop},` : ''}scale=640:480:force_original_aspect_ratio=increase,crop=640:480`, '-q:v', '4']) });
  return images.length - 1;
};
const galleryItems = ((cfg.gallery && cfg.gallery.items) || []).filter((g) => existsSync(join(ROOT, g.source)));
const galleryImg = []; for (const g of galleryItems) galleryImg.push(await addImage(g));
// approved surfaces: four framed pictures per corridor floor, one poster wall per room
const surfaces = [];
for (let f = 1; f <= FLOORS; f++) for (let k = 0; k < 4; k++) surfaces.push({ id: `c${f}-${k}`, kind: 'corridor', floor: f });
for (const s of M.slots) surfaces.push({ id: `r${s.number}`, kind: 'room', floor: s.room.floor, track: s.number });
const placed = placeGallery(galleryItems, surfaces, cfg.release_id);
const corridorArt = Array.from({ length: FLOORS }, (_, f) => [0, 1, 2, 3].map((k) => (placed[`c${f + 1}-${k}`] != null ? galleryImg[placed[`c${f + 1}-${k}`]] : null)));
const rooms = new Array(TRACK_COUNT).fill(null), notes = {};
for (const s of M.slots) {
  const ti = runtimeTracks.findIndex((t) => t.n === s.number);
  const art = s.art && existsSync(join(ROOT, s.art)) ? await addImage({ source: s.art }) : placed[`r${s.number}`] != null ? galleryImg[placed[`r${s.number}`]] : null;
  rooms[s.roomIndex] = { n: s.number, track: ti, title: ti >= 0 ? s.title : null, layout: (s.visual && s.visual.layout) || null, color: (s.visual && s.visual.color) || null, art, ownArt: !!s.art };
  if (s.note && s.note.text) notes[s.roomIndex] = { title: s.note.title || 'Note from the artist', text: s.note.text, placeholder: !!s.note.placeholder };
}
let mascot = null;
if (cfg.mascot && cfg.mascot.dir && Array.isArray(cfg.mascot.poses)) { // named poses: <dir>/<pose>.png, each a transparent PNG
  const poses = {}; for (const p of cfg.mascot.poses) { const f = join(ROOT, cfg.mascot.dir, p + '.png'); if (existsSync(f)) poses[p] = 'data:image/png;base64,' + (await readFile(f)).toString('base64'); else console.warn(`mascot pose ${p} missing (${f})`); }
  if (Object.keys(poses).length) mascot = { name: cfg.mascot.name || '', poses };
} else if (cfg.mascot && cfg.mascot.source && existsSync(join(ROOT, cfg.mascot.source))) mascot ={ src: 'data:image/png;base64,' + (await readFile(join(ROOT, cfg.mascot.source))).toString('base64'), frames: cfg.mascot.frames || 1, fps: cfg.mascot.fps || 4 };
const eggs = (cfg.eggs || []).map((e) => { const o = { ...e }; if (o.track != null) { const s = M.slots.find((q) => q.number === o.track); o.room = s ? s.roomIndex : null; } delete o.track; return o; });
const progress = { playable: M.playable.length, total: TRACK_COUNT, blockers: M.blockers.length };
const config = { mode: MODE, progress, release: { id: cfg.release_id, title: cfg.title, artist: cfg.primary_artist || '' }, cover: coverData, mascot, resumeKey, tracks: runtimeTracks, rooms, perFloor: DOORS_PER_FLOOR, notes, eggs, images, corridorArt, npcs: cfg.npcs || null };
for (const [stop, m] of Object.entries(cfg.mattes || {})) (config.mattes ||= {})[stop] = await tmpJpg(['-i', join(ROOT, m.source), '-q:v', '3']);
const css = await read('styles.css');
let html = await read('experience.html');
html = html.replace('/* NZ_CSS */', () => css).replace('/* NZ_CONFIG */', () => JSON.stringify(config).replace(/</g, '\\u003c')).replace('/* NZ_INTRO */', () => intro.replace(/<\/script/gi, '<\\/script')).replace('/* THREE_RUNTIME */', () => threeRuntime).replace('/* NZ_RUNTIME */', () => runtime.replace(/<\/script/gi, '<\\/script'));
if (MODE !== 'production') html = html.replace('<title>BLACK TAPES—</title>', '<title>BLACK TAPES— (development build)</title>');
if (/<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//i.test(html)) throw new Error('external runtime dependency');
await put(join(PKG, 'experience.html'), html);
await component({ scope: 'release', type: 'experience', role: 'tape_rooms_runtime', mime: 'text/html' }, 'experience.html');

// --- release documents ---
const now = new Date().toISOString(), total = tracks.reduce((s, t) => s + t.duration_ms, 0), dev = MODE !== 'production';
const release = { release_id: cfg.release_id, release_type: 'album', title: cfg.title, primary_artist: cfg.primary_artist || '', year: cfg.year, genre: ['Hip-Hop/Rap'], language: [], track_count: tracks.length, disc_count: 1, total_duration_ms: total, description: cfg.description + (dev ? ` Development build: ${tracks.length} of ${TRACK_COUNT} tracks supplied.` : '') };
const inventory = components.map((c) => `${c.path}:${c.sha256}:${c.size}`).sort().join('\n');
const roomsDoc = M.slots.map((s) => ({ track_number: s.number, track_id: runtimeTracks.find((t) => t.n === s.number) ? `track-${two(s.number)}` : null, floor: s.room.floor, door: s.room.door, status: s.usable ? 'ready' : 'awaiting-audio' }));
await put(join(PKG, 'experience.json'), json({ schema_version: '4.0.0', type: 'tape-rooms', build_mode: MODE, entry: 'experience.html', release_id: cfg.release_id, default_mode: 'rooms', fallback_mode: 'simple-player', reduced_motion_supported: true, navigation: 'first-person, guided between stations', rooms: roomsDoc, analysis: 'analysis/analysis.json', interaction: { start: 'cover, then the start screen; "Enter experience" unlocks audio in one gesture', movement: 'tap or click a door; drag or arrow keys to look', keyboard: '1-5 doors on this floor, 0/H corridor, PageUp/PageDown or L lift, A guided tour, N next track, R resume tour, Space play/pause, T track list, Esc back' } }));
await put(join(PKG, 'edition.json'), json({ edition_id: cfg.edition_id, name: dev ? 'BLACK TAPES— development edition' : 'BLACK TAPES—', copy: '001 / 001', purpose: dev ? `Development build of BLACK TAPES— (${tracks.length} of ${TRACK_COUNT} tracks supplied; one room per track)` : 'BLACK TAPES— release package', transferable: false, demo_only: dev, commercial_clearance: dev ? 'Development build. Not cleared for distribution.' : 'See rights.json.' }));
await put(join(PKG, 'rights.json'), json({ status: dev ? 'unreleased-test' : 'unreleased', statement: 'Recordings supplied by the release owner. No licence is granted by this package.', credit_line: '' }));
await put(join(PKG, 'credits.json'), json({ records: [], tracks: tracks.map((t) => ({ track_id: t.track_id, linked_release_credit_ids: [] })), note: 'No credits were supplied with the audio files; none have been invented.' }));
await put(join(PKG, 'authenticity.json'), json({ method: 'sha256-component-inventory', hash: sha(Buffer.from(inventory)), signed: false, release_id: cfg.release_id, edition_id: cfg.edition_id, development_signature: { status: 'placeholder', statement: 'This build is unsigned. The component inventory hash above is the only integrity claim made.' } }));
await put(join(PKG, 'technical.json'), json({ packager: 'black-tapes builder 2.0.0', build_mode: MODE, track_slots: TRACK_COUNT, tracks_supplied: tracks.length, built_at: now, offline: true, network_capable: 'optional-video', online_media: M.playable.filter((s) => s.video).map((s) => ({ track: s.title, provider: s.video.provider, video_id: s.video.video_id, loaded: 'only when the listener taps the screen', host: 'Noizes viewer media overlay, or the experience overlay when served directly' })), content_security_policy: "default-src 'none'; frame-src https://www.youtube-nocookie.com; connect-src 'none'", runtime_dependencies: [{ name: 'Three.js', version: threeVersion, licence: 'MIT', delivery: 'converted from the local ESM distribution to an inline package-local global' }], renderer: 'WebGL via Three.js; surface textures are generated on canvas at start-up; supplied stills are inlined as small JPEGs', fonts: 'system font stacks only; none bundled, none fetched', audio: media.map((m, i) => ({ track_id: tracks[i].track_id, path: m.packaged, source_file: m.file, delivery: 'supplied file, unmodified', approx_kbps: m.kbps, lossless_master: m.master || null })), fallback: 'Simple player: native audio elements, one at a time' }));
await put(join(PKG, 'history.json'), json({ copy: { copy_id: cfg.copy_id, copy_number: 1 }, scope: 'release_copy', simulation: true }));
await put(join(PKG, 'archive.json'), json({ release, package_contents: components.map(({ component_id, type, role, path }) => ({ component_id, type, role, path })) }));
await put(join(PKG, 'manifest.json'), json({
  noizes_version: '1.0.0', format: 'noizes', format_version: '5.0', package_type: 'music_release', release,
  tracks, components: components.map((c) => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined))),
  experience: { entry: 'experience.html', schema: '4.0.0', type: 'tape-rooms', build_mode: MODE, default_mode: 'rooms', fallback_mode: 'simple-player', reduced_motion_supported: true, navigation: 'first-person-guided' },
  edition: { path: 'edition.json', edition_id: cfg.edition_id, applies_to: 'release' }, authenticity: { path: 'authenticity.json', method: 'sha256-component-inventory' }, rights: { path: 'rights.json' }, archive: { path: 'archive.json', schema: '1.0.0' }, history: { path: 'history.json', scope: 'release_copy' },
  created_at: now, artist: cfg.primary_artist || '', title: cfg.title, release_id: cfg.release_id, year: cfg.year,
}));
await put(join(PKG, 'README-OFFLINE.txt'), `BLACK TAPES—${dev ? ` — DEVELOPMENT BUILD (${tracks.length} of ${TRACK_COUNT} tracks)` : ''}\n\nOpen this .nz in the Noizes viewer (/open), or unzip it, serve the folder with any static server and open experience.html.\nEverything needed is inside this package. Nothing is fetched from the network except a music video, and only when the listener taps play on it.\n`);
await mkdir(dirname(OUT), { recursive: true }); await rm(OUT, { force: true });
execFileSync('zip', ['-q', '-r', '-X', OUT, '.', '-x', '.DS_Store'], { cwd: PKG });
const size = (await readFile(OUT)).length;
await put(join(ROOT, 'build', 'last-build.json'), json({ mode: MODE, nz: OUT, dir: PKG, built_at: now, tracks: tracks.length }));
console.log(`BUILT ${OUT}  [${MODE.toUpperCase()}]\n${tracks.length} of ${TRACK_COUNT} tracks · ${components.length} components · experience.html ${(html.length / 1024).toFixed(0)} KB · package ${(size / 1048576).toFixed(1)} MB`);
for (const m of media) console.log(`  ${m.packaged.padEnd(20)} ${(m.bytes / 1048576).toFixed(1).padStart(5)} MB ~${m.kbps} kbps  ← ${m.file}${m.master ? (m.master.packaged === false ? `  (master ${m.master.file} not packaged)` : `  + master ${m.master.file}`) : ''}${m.kbps > 400 ? '  ⚠ lossless/very high bitrate: heavy on phones (see README › Media)' : ''}`);
if (dev && M.blockers.length) console.log(`\nDEVELOPMENT BUILD — not releasable yet (${M.blockers.length} item${M.blockers.length === 1 ? '' : 's'}; npm run validate -- --production lists them).`);
