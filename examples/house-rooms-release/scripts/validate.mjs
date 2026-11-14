// Validates the last build (build/last-build.json) with the project's own validator and viewer preparation
// (studio/src/lib), then checks what is specific to BLACK TAPES—:
//   manifest validity · one distinct, byte-identical supplied recording per track · no duplicated audio ·
//   the twenty-track production gate · no network references · the creator-only lyric tool is not shipped.
//   npm run validate                    development: reports what is still missing, passes if the package itself is sound
//   npm run validate -- --production    fails unless this is a production build of exactly 20 usable tracks with no blockers
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveManifest, TRACK_COUNT } from './lib/manifest.mjs';
import { parseLyricText, validateSync } from './lib/lyrics.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), STUDIO = join(ROOT, '..', '..', 'studio');
const PRODUCTION = process.argv.includes('--production');
const LAST = join(ROOT, 'build', 'last-build.json');
if (!existsSync(LAST)) { console.error('No build found. Run npm run build first.'); process.exit(1); }
const last = JSON.parse(await readFile(LAST, 'utf8'));
const JSZip = createRequire(join(STUDIO, 'package.json'))('jszip');
const { validateNzArchive } = await import(pathToFileURL(join(STUDIO, 'src/lib/domain/package-validation.js')));
const { prepareNzForViewer } = await import(pathToFileURL(join(STUDIO, 'src/lib/utils/viewer.js')));
const bytes = await readFile(last.nz), zip = await JSZip.loadAsync(bytes), errors = [], notes = [];
console.log(`Validating ${last.nz} [${String(last.mode).toUpperCase()} build]\n`);
const result = await validateNzArchive(zip);
for (const c of result.checks) console.log(`${c.status.toUpperCase().padEnd(4)} ${c.label} — ${c.note}`);
if (!result.valid) errors.push('project validator reported failures');
const prepared = await prepareNzForViewer(bytes, { storage: null });
const cfg = JSON.parse(await readFile(join(ROOT, 'release.json'), 'utf8')), manifest = result.manifest;
const M = resolveManifest(cfg, { exists: (p) => existsSync(join(ROOT, p)) });
errors.push(...M.errors.map((e) => 'manifest: ' + e));
// every packaged track is the supplied file for its slot, and no recording appears twice
if (manifest.tracks.length !== M.playable.length) errors.push(`expected ${M.playable.length} packaged tracks (usable slots in release.json), found ${manifest.tracks.length}`);
const seen = new Map();
for (const t of manifest.tracks) {
  const comp = manifest.components.find((c) => c.component_id === t.primary_audio_component), slot = M.slots.find((s) => s.number === t.track_number);
  if (!slot || !slot.audio) { errors.push(`track ${t.track_number} is packaged but release.json has no audio for that slot`); continue; }
  if (slot.title !== t.title) errors.push(`track ${t.track_number}: packaged title "${t.title}" differs from release.json "${slot.title}"`);
  const source = await readFile(join(ROOT, 'source-audio', slot.audio.file)), h = createHash('sha256').update(source).digest('hex');
  if (h !== comp.sha256) errors.push(`${t.title}: packaged audio differs from the supplied file`);
  const packed = await zip.file(comp.path).async('nodebuffer'); if (createHash('sha256').update(packed).digest('hex') !== comp.sha256) errors.push(`${t.title}: archive bytes do not match the manifest hash`);
  if (seen.has(comp.sha256)) errors.push(`duplicate audio: track ${t.track_number} is the same recording as track ${seen.get(comp.sha256)}`); seen.set(comp.sha256, t.track_number);
  if (!prepared.resources.some((r) => r.path === comp.path && /^audio\//.test(r.mime))) errors.push(`${t.title}: viewer would not receive ${comp.path}`);
  if (!prepared.html.includes(`"${comp.path}"`)) errors.push(`${t.title}: experience does not reference ${comp.path}`);
  console.log(`TRACK ${String(t.track_number).padStart(2, '0')} ${t.title} · ${(t.duration_ms / 1000).toFixed(1)}s · ${comp.path} · identical to source`);
}
// lyric sync files: every declared sync is valid against the current text and the real duration; production needs every line timed
for (const slot of M.playable) {
  if (!slot.lyrics || !existsSync(join(ROOT, slot.lyrics.source)) || !existsSync(join(ROOT, slot.lyrics.sync))) continue;
  const t = manifest.tracks.find((q) => q.track_number === slot.number), lines = parseLyricText(await readFile(join(ROOT, slot.lyrics.source), 'utf8'));
  let sync; try { sync = JSON.parse(await readFile(join(ROOT, slot.lyrics.sync), 'utf8')); } catch (e) { errors.push(`track ${slot.number}: ${slot.lyrics.sync} is not valid JSON`); continue; }
  const v = validateSync(sync, { duration: t ? t.duration_ms / 1000 : undefined, lines });
  if (!v.ok) errors.push(...v.errors.map((e) => `track ${slot.number} lyrics: ${e}`));
  else if (!v.complete) notes.push(`track ${slot.number} lyrics: ${v.synced} of ${v.total} lines timed`);
  if (PRODUCTION && !v.complete) errors.push(`production: track ${slot.number} lyrics are not fully synced (${v.synced}/${v.total})`);
  const comp = manifest.components.find((c) => c.type === 'lyrics' && c.track_id === (t && t.track_id));
  if (!comp) errors.push(`track ${slot.number}: synced lyrics are declared but not packaged — rebuild`);
  else console.log(`LYRICS ${String(slot.number).padStart(2, '0')} ${v.synced}/${v.total} lines timed · ${comp.path}`);
}
const html = await zip.file('experience.html').async('string');
const cfgMatch = html.match(/window\.NZ_CONFIG = (\{.*?\});<\/script>/s), rt = cfgMatch ? JSON.parse(cfgMatch[1]) : null;
if (!rt) errors.push('runtime config not found in experience.html');
else {
  if (rt.mode !== last.mode) errors.push(`runtime says ${rt.mode} but the build says ${last.mode}`);
  if (!Array.isArray(rt.rooms) || rt.rooms.length !== TRACK_COUNT) errors.push(`runtime must have ${TRACK_COUNT} rooms, has ${rt.rooms && rt.rooms.length}`);
  const used = rt.rooms.filter((r) => r && r.track >= 0).map((r) => r.track);
  if (new Set(used).size !== used.length) errors.push('two rooms play the same track (strictly one room per track)');
  if (used.length !== rt.tracks.length) errors.push(`${rt.tracks.length} tracks but ${used.length} rooms with audio`);
  if (rt.mode !== 'production' && !/development build/i.test(html)) errors.push('development build is not labelled as such in the page');
}
if (/data-tool=["']lyric-sync["']|lyric-sync-editor/.test(html)) errors.push('the creator-only lyric sync tool must not ship in the package');
const urls = [...html.matchAll(/["'(](https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^"')\s]*/gi)].map((m) => m[0]).filter((u) => !/w3\.org|threejs\.org|github\.com|mozilla\.org|khronos\.org|wikipedia\.org|jcgt\.org|example\.com|youtube-nocookie\.com/i.test(u));
if (/<(?:script|link|img|audio|video|iframe)\b[^>]+(?:src|href)=["'](?:https?:)?\/\//i.test(html)) errors.push('experience.html loads a remote resource');
if (/\bfetch\s*\(\s*["']https?:|XMLHttpRequest\(\)\.open\(["'][A-Z]+["'],\s*["']https?:|navigator\.sendBeacon/.test(html)) errors.push('experience.html makes a network request');
if (/@import|fonts\.googleapis|@font-face[^}]*url\(\s*["']?https?:/i.test(html)) errors.push('experience.html requests a web font');
if (!/connect-src 'none'/.test(html)) errors.push('missing connect-src none policy');
const frames = [...html.matchAll(/frame-src ([^;"]+)/g)].map((m) => m[1].trim());
if (frames.some((f) => f !== 'https://www.youtube-nocookie.com')) errors.push(`unexpected frame-src: ${frames.join(', ')}`);
if (frames.length) console.log(`online video: frame-src limited to ${frames[0]} (tap-to-play only; songs and rooms stay offline)`);
if (urls.length) notes.push(`${urls.length} URL-like string(s) inside the bundled runtime (comments/namespaces, never requested): ${[...new Set(urls)].slice(0, 4).join(' ')}`);
// the twenty-track gate
const gate = [];
if (last.mode !== 'production') gate.push(`this is a ${last.mode} build — run npm run build -- --production`);
gate.push(...M.blockers);
if (PRODUCTION) errors.push(...gate.map((g) => 'production: ' + g));
for (const n of notes) console.log('note: ' + n);
if (errors.length) { console.error('\nINVALID\n  - ' + errors.join('\n  - ')); process.exit(1); }
console.log(`\nVALID ${String(last.mode).toUpperCase()} PACKAGE · ${result.summary.passed} passed · ${result.summary.warned} warnings · ${result.summary.failed} failed · viewer resources: ${prepared.resources.length} · ${(bytes.length / 1048576).toFixed(1)} MB`);
if (!PRODUCTION && gate.length) console.log(`\nNot releasable yet — ${gate.length} item(s) block production (npm run validate -- --production):\n  - ${gate.slice(0, 8).join('\n  - ')}${gate.length > 8 ? `\n  - … and ${gate.length - 8} more` : ''}`);
