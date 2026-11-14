import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveManifest, assertBuildable, placeGallery, defaultRoom, TRACK_COUNT } from '../scripts/lib/manifest.mjs';

const slot = (n, extra = {}) => ({ number: n, title: null, audio: null, ...extra });
const full = () => ({ primary_artist: 'A', cover: { source: 'c.jpg', status: 'approved' }, tracks: Array.from({ length: TRACK_COUNT }, (_, i) => slot(i + 1, { title: 'T' + (i + 1), audio: { file: `t${i + 1}.mp3` } })) });
const all = { exists: () => true };

test('default room layout: five doors per floor, four floors', () => {
  assert.deepEqual(defaultRoom(1), { floor: 1, door: 1 });
  assert.deepEqual(defaultRoom(5), { floor: 1, door: 5 });
  assert.deepEqual(defaultRoom(6), { floor: 2, door: 1 });
  assert.deepEqual(defaultRoom(20), { floor: 4, door: 5 });
});

test('twenty supplied tracks pass the production gate', () => {
  const r = resolveManifest(full(), all);
  assert.equal(r.errors.length, 0); assert.equal(r.blockers.length, 0); assert.equal(r.playable.length, 20);
  assert.doesNotThrow(() => assertBuildable(r, 'production'));
});

test('fewer than twenty: development builds, production fails with a useful message', () => {
  const cfg = full(); for (let i = 4; i < 20; i++) cfg.tracks[i] = slot(i + 1);
  const r = resolveManifest(cfg, all);
  assert.equal(r.playable.length, 4);
  assert.doesNotThrow(() => assertBuildable(r, 'development'));
  assert.throws(() => assertBuildable(r, 'production'), /only 4 of 20 tracks have usable audio/);
});

test('a missing audio file is a blocker, not a silent skip', () => {
  const r = resolveManifest(full(), { exists: (p) => p !== 'source-audio/t7.mp3' });
  assert.equal(r.playable.length, 19);
  assert.ok(r.blockers.some((b) => /track 07: source-audio\/t7\.mp3 is missing/.test(b)));
});

test('reusing a recording to fill slots is rejected in every mode', () => {
  const cfg = full(); cfg.tracks[5].audio = { file: 't1.mp3' };
  const r = resolveManifest(cfg, all);
  assert.ok(r.errors.some((e) => /already track 01/.test(e)));
  assert.throws(() => assertBuildable(r, 'development'));
});

test('slot count, order, room clashes and titles are checked', () => {
  const short = full(); short.tracks.pop();
  assert.ok(resolveManifest(short, all).errors.some((e) => /exactly 20 track slots, found 19/.test(e)));
  const order = full(); [order.tracks[0], order.tracks[1]] = [order.tracks[1], order.tracks[0]];
  assert.ok(resolveManifest(order, all).errors.some((e) => /in order/.test(e)));
  const clash = full(); clash.tracks[1].room = { floor: 1, door: 1 };
  assert.ok(resolveManifest(clash, all).errors.some((e) => /already track 01/.test(e)));
  const untitled = full(); untitled.tracks[2].title = null;
  assert.ok(resolveManifest(untitled, all).errors.some((e) => /no title/.test(e)));
});

test('placeholder cover, notes and sample rewards block production only', () => {
  const cfg = full(); cfg.cover.status = 'placeholder'; cfg.tracks[0].note = { text: 'x', placeholder: true }; cfg.eggs = [{ code: 'X', sample: true }];
  const r = resolveManifest(cfg, all);
  assert.equal(r.errors.length, 0); assert.equal(r.blockers.length, 3);
});

test('declared lyrics must have their text and sync file before production', () => {
  const cfg = full(); cfg.tracks[0].lyrics = { source: 'lyrics/01.txt', sync: 'lyrics/01.sync.json' };
  const r = resolveManifest(cfg, { exists: (p) => p !== 'lyrics/01.sync.json' });
  assert.ok(r.blockers.some((b) => /npm run lyrics:sync -- --track 01/.test(b)));
});

test('gallery placement is deterministic, varied, and respects constraints', () => {
  const items = [{ source: 'a', placements: ['corridor'] }, { source: 'b', placements: ['corridor', 'room'] }, { source: 'c', placements: ['room'], tracks: [3] }];
  const surfaces = [];
  for (let f = 1; f <= 4; f++) for (let k = 0; k < 4; k++) surfaces.push({ id: `c${f}-${k}`, kind: 'corridor', floor: f });
  for (let n = 1; n <= 20; n++) surfaces.push({ id: `r${n}`, kind: 'room', floor: Math.ceil(n / 5), track: n });
  const a = placeGallery(items, surfaces, 'seed'), b = placeGallery(items, surfaces, 'seed');
  assert.deepEqual(a, b);
  for (let f = 1; f <= 4; f++) for (let k = 0; k < 4; k++) assert.ok([0, 1].includes(a[`c${f}-${k}`]));
  for (let k = 1; k < 4; k++) assert.notEqual(a['c1-' + k], a['c1-' + (k - 1)], 'neighbours differ when there is a choice');
  assert.equal(a.r3 != null, true); for (let n = 1; n <= 20; n++) if (n !== 3) assert.notEqual(a['r' + n], 2, 'item c only in room 3');
  assert.deepEqual(placeGallery([], surfaces), {});
});
