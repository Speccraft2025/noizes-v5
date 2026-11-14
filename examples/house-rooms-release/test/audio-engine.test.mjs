// The one rule of the audio engine: never two songs at once, however fast the listener moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class FakeAudio {
  constructor() { this.paused = true; this.currentTime = 0; this.duration = 200; this.readyState = 4; this.volume = 1; this.muted = false; this.preload = ''; this.src = ''; this.l = {}; this.refuse = false; }
  addEventListener(t, f) { (this.l[t] ||= []).push(f); }
  removeAttribute() {}
  play() { if (this.refuse) return Promise.reject(new Error('NotAllowedError')); this.paused = false; (this.l.play || []).forEach((f) => f()); return Promise.resolve(); }
  pause() { this.paused = true; (this.l.pause || []).forEach((f) => f()); }
}
function engine(n = 20) {
  const ctx = { window: {}, location: { protocol: 'http:' }, Audio: FakeAudio, Math, Promise, Uint8Array, Float32Array };
  vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8'), ctx);
  const tracks = Array.from({ length: n }, (_, i) => ({ id: 't' + i, key: 't' + i, src: `a${i}.mp3` }));
  const E = ctx.createAudioEngine(tracks, {}); E.init(); E.enabled = true; return E;
}
const audible = (E) => E.decks.filter((d) => !d.el.paused).length;

test('engine has no Web Audio graph in this harness (element path), and twenty idle decks preload metadata only', () => {
  const E = engine(); assert.equal(E.graph(), false);
  assert.ok(E.decks.every((d) => d.el.preload === 'metadata'));
});

test('rapid random wishes never leave two decks playing', async () => {
  const E = engine(); let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 4000; i++) {
    if (rnd() < 0.15) E.wish = { track: rnd() < 0.1 ? -1 : Math.floor(rnd() * 20), clarity: rnd() < 0.5 ? 1 : rnd() };
    E.update(1 / 30); if (i % 3 === 0) await Promise.resolve();
    assert.ok(audible(E) <= 1, `step ${i}: ${audible(E)} decks playing`);
  }
});

test('a new song starts only after the previous one has faded out and paused', async () => {
  const E = engine(), run = async (n) => { for (let i = 0; i < n; i++) { E.update(1 / 30); await Promise.resolve(); await Promise.resolve(); } };
  E.wish = { track: 0, clarity: 1 }; await run(60);
  assert.equal(E.decks[0].el.paused, false); assert.ok(E.decks[0].cur > 0.9);
  E.wish = { track: 1, clarity: 1 }; await run(1);
  assert.equal(E.decks[1].el.paused, true, 'waits for deck 0 to fade');
  await run(30);
  assert.equal(E.decks[0].el.paused, true); assert.equal(E.decks[1].el.paused, false); assert.equal(audible(E), 1);
});

test('a refused play() is not retried every frame and is reported as stalled until resumed', async () => {
  const E = engine(); const d = E.decks[3]; d.el.refuse = true; let tries = 0; const orig = d.el.play.bind(d.el); d.el.play = () => { tries++; return orig(); };
  E.wish = { track: 3, clarity: 1 }; E.update(1 / 30); await Promise.resolve(); await Promise.resolve();
  for (let i = 0; i < 30; i++) E.update(1 / 30);
  assert.equal(tries, 1); assert.equal(E.stalled(), true);
  d.el.refuse = false; assert.equal(await E.resume(), true); E.update(1 / 30); assert.equal(E.stalled(), false);
});

test('user pause holds; positions are kept per track', () => {
  const E = engine(); E.wish = { track: 2, clarity: 1 }; for (let i = 0; i < 20; i++) E.update(1 / 30);
  E.decks[2].el.currentTime = 42; E.update(1 / 30); E.toggle(2); for (let i = 0; i < 20; i++) E.update(1 / 30);
  assert.equal(E.decks[2].el.paused, true); assert.equal(E.positions().t2, 42);
});
