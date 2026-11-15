/* BLACK TAPES— runtime self-test (development builds only; runs with ?selftest=1).
   Drives the real app through its test hooks and writes a JSON verdict into <pre id="selftest-result">,
   which scripts/check-runtime.mjs reads from headless Chrome. */
(function () {
  if (!new URLSearchParams(location.search).has('selftest')) return;
  const out = { pass: false, checks: [], errors: [] }, ok = (name, cond, info) => out.checks.push({ name, ok: !!cond, info: info === undefined ? '' : info });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const write = () => { let pre = document.getElementById('selftest-result'); if (!pre) { pre = document.createElement('pre'); pre.id = 'selftest-result'; document.body.appendChild(pre); } out.pass = out.checks.every((c) => c.ok) && !out.errors.length; pre.textContent = JSON.stringify(out); document.title = 'SELFTEST ' + (out.pass ? 'PASS' : 'FAIL'); };
  async function run() {
    const H = window.__nz; if (!H) { out.errors.push('test hooks missing (3D did not start?)'); return write(); }
    const CFG = window.NZ_CONFIG, rooms = CFG.rooms, open = rooms.map((r, i) => (r && r.track >= 0 ? i : -1)).filter((i) => i >= 0), sealed = rooms.map((r, i) => (r && r.track < 0 ? i : -1)).filter((i) => i >= 0);
    const audible = () => H.state().playing.filter(Boolean).length;
    ok('twenty rooms, one per track', rooms.length === 20 && new Set(open.map((i) => rooms[i].track)).size === open.length, `${open.length} open, ${sealed.length} sealed`);
    document.getElementById('enter-btn').click(); await wait(1500); H.step(0.5);
    ok('enter starts the experience', document.body.classList.contains('started'));
    // the guided tour walks into the first open room
    H.travel('hall'); H.step(7); H.step(10); await wait(200); H.step(0.5);
    ok('tour walks into the first track', H.state().loc === open[0], H.state().loc);
    // manual navigation exits autoplay and shows the helper
    H.go(open[Math.min(2, open.length - 1)]);
    ok('manual door exits autoplay', H.state().auto === false && /exited autoplay/.test(H.state().guide || ''), H.state().guide);
    H.step(16); await wait(300); H.step(0.5);
    // a song ending while navigating manually does not move you anywhere
    const here = H.state().loc, d = H.engine.deck(rooms[here].track); d.el.currentTime = Math.max(0, d.el.duration - 0.3); await wait(1200); H.step(5);
    ok('song end in manual mode stays put', H.state().loc === here, H.state().loc);
    // sealed doors cannot be entered
    if (sealed.length) { H.travel(sealed[0]); H.step(8); ok('sealed door refuses entry', H.state().loc !== sealed[0]); }
    // stress: random doors, lift, corridor, tour on/off, next — never two songs, never stuck
    let seed = 99, worst = 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 160; i++) {
      const r = rnd();
      if (r < 0.35) H.go(Math.floor(rnd() * 20)); else if (r < 0.45) H.travel('hall'); else if (r < 0.55) H.toFloor(Math.floor(rnd() * 4));
      else if (r < 0.65) H.nextTrack(); else if (r < 0.72) H.resumeTour(); else if (r < 0.8) H.manual(); else if (r < 0.86) H.setAuto(rnd() < 0.5);
      H.step(rnd() * 1.4); if (i % 8 === 0) await wait(15);
      worst = Math.max(worst, audible()); const l = H.state().loc; if (typeof l === 'number' && !open.includes(l)) { ok('never inside a sealed room', false, l); break; }
    }
    ok('stress: never more than one song playing', worst <= 1, 'max ' + worst);
    H.setAuto(false); H.travel('hall'); H.step(40); await wait(300); H.step(2);
    const s = H.state();
    ok('stress: settles with no transition stuck', !s.moving && !s.lift && !s.overlay && document.getElementById('fade').style.opacity !== '1', JSON.stringify({ moving: s.moving, lift: s.lift, overlay: s.overlay }));
    ok('stress: exactly one song or silence after settling', audible() <= 1, s.playing.join());
    // lyrics overlay picks the right line
    H.go(open[0]); H.step(16); await wait(200); H.setLyrics(rooms[open[0]].track, ['A', 'B', 'C', 'D', 'E', 'F'].map((x, i) => ({ t: i, text: 'SELFTEST ' + x })));
    H.engine.deck(rooms[open[0]].track).el.currentTime = 2.5; H.step(0.2);
    const ly = [...document.querySelectorAll('#lyrics p')].map((p) => p.textContent);
    ok('lyric reel: two before / current / two after', ly.join('|') === 'SELFTEST A|SELFTEST B|SELFTEST C|SELFTEST D|SELFTEST E', ly.join('|'));
    const lyR = H.world.rooms[open[0]]; ok('lyric panel hung in the room', !!(lyR && lyR.ly && lyR.ly.grp.visible), lyR && lyR.ly ? 'present' : 'missing');
    // state persisted on hide; loops never stack across hide/show
    const loops0 = H.loops(), desc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
    const sv = H.saved(); ok('hide saves route, position and tour state', sv && sv.route && sv.route.loc === open[0] && sv.positions && typeof sv.auto === 'boolean', sv && JSON.stringify(sv.route));
    await wait(120);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    delete document.hidden; if (desc) Object.defineProperty(Document.prototype, 'hidden', desc);
    await wait(120); ok('one render loop after hide/show/pageshow', H.loops() - loops0 <= 1, `${H.loops() - loops0} restart(s)`);
    out.errors.push(...(window.__errs || [])); write();
  }
  window.addEventListener('load', () => setTimeout(() => run().catch((e) => { out.errors.push('selftest crashed: ' + e.message); write(); }), 300));
})();
