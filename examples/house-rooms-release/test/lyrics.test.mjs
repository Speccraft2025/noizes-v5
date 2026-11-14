import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLyricText, createSync, mergeSync, validateSync, serializeSync, toRuntime, lineAt, parseTime, fmtTime, textHash } from '../scripts/lib/lyrics.mjs';

// Fixture text only — never real lyrics.
const TEXT = '﻿line a\r\n\r\n  line b  \nline c\n';
const meta = { track: 1, audio: 'x.mp3', duration: 100 };

test('lyric text: trimmed, blank lines dropped, wording untouched', () => {
  assert.deepEqual(parseLyricText(TEXT), ['line a', 'line b', 'line c']);
  assert.deepEqual(parseLyricText(''), []);
});

test('a new sync has one untimed entry per line', () => {
  const s = createSync({ ...meta, lines: parseLyricText(TEXT) });
  assert.equal(s.lines.length, 3); assert.ok(s.lines.every((l) => l.t === null));
  const v = validateSync(s, meta); assert.equal(v.ok, true); assert.equal(v.complete, false); assert.equal(v.synced, 0);
});

test('timestamps must increase and sit inside the track', () => {
  const s = createSync({ ...meta, lines: ['a', 'b', 'c'] });
  s.lines[0].t = 5; s.lines[1].t = 9; s.lines[2].t = 12;
  assert.equal(validateSync(s, meta).complete, true);
  s.lines[2].t = 9; let v = validateSync(s, meta); assert.equal(v.ok, false); assert.deepEqual(v.bad, [2]); assert.match(v.errors[0], /must increase/);
  s.lines[2].t = 100; v = validateSync(s, meta); assert.equal(v.ok, false); assert.match(v.errors[0], /after the end of the track/);
  s.lines[2].t = -1; v = validateSync(s, meta); assert.equal(v.ok, false);
  s.lines[2].t = 'x'; v = validateSync(s, meta); assert.equal(v.ok, false);
});

test('a partial sync is valid but not complete', () => {
  const s = createSync({ ...meta, lines: ['a', 'b', 'c'] }); s.lines[0].t = 1;
  const v = validateSync(s, meta); assert.equal(v.ok, true); assert.equal(v.complete, false); assert.equal(v.synced, 1);
});

test('changed lyric text is detected', () => {
  const s = createSync({ ...meta, lines: ['a', 'b'] });
  assert.match(validateSync(s, { duration: 100, lines: ['a', 'B'] }).errors.join(), /lyric text has changed/);
});

test('serialise → parse round trip is lossless and stable', () => {
  const s = createSync({ ...meta, lines: ['say "it"', 'b\\c', 'ünï'] }); s.lines[0].t = 1.23456; s.updated_at = '2026-01-01T00:00:00.000Z';
  const out = serializeSync(s), back = JSON.parse(out);
  assert.deepEqual(back.lines, [{ text: 'say "it"', t: 1.235 }, { text: 'b\\c', t: null }, { text: 'ünï', t: null }]);
  assert.equal(serializeSync(back), out);
  assert.equal(back.text_sha1, textHash(['say "it"', 'b\\c', 'ünï']));
});

test('reopening keeps timestamps for unchanged lines, drops edited ones', () => {
  const s = createSync({ ...meta, lines: ['a', 'b', 'c', 'd'] }); s.lines[0].t = 1; s.lines[1].t = 2; s.lines[2].t = 3;
  const r = mergeSync(s, ['a', 'b-fixed', 'c', 'd'], meta);
  assert.deepEqual(r.sync.lines.map((l) => l.t), [1, null, 3, null]);
  assert.equal(r.kept, 2); assert.equal(r.dropped, 1); assert.equal(r.changed, true);
  const same = mergeSync(s, ['a', 'b', 'c', 'd'], meta); assert.equal(same.changed, false); assert.equal(same.kept, 3);
});

test('runtime lines and lookup', () => {
  const s = createSync({ ...meta, lines: ['a', 'b', 'c'] }); s.lines[0].t = 2; s.lines[2].t = 8;
  const L = toRuntime(s); assert.deepEqual(L, [{ t: 2, text: 'a' }, { t: 8, text: 'c' }]);
  assert.equal(lineAt(L, 1), -1); assert.equal(lineAt(L, 2), 0); assert.equal(lineAt(L, 7.9), 0); assert.equal(lineAt(L, 50), 1);
});

test('time input parsing', () => {
  assert.equal(parseTime('1:02.5'), 62.5); assert.equal(parseTime('62.5'), 62.5); assert.equal(parseTime('nope'), null);
  assert.equal(fmtTime(62.5), '1:02.50');
});
