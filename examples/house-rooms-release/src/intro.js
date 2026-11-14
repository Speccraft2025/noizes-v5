/* BLACK TAPES— — opening sequence.
   1. the supplied cover, full screen   2. it holds, then fades cleanly to black
   3. the minimal start screen fades in 4. "Enter experience" is the audio-unlock gesture (app.js).
   Pure DOM + CSS classes; runs before the 3D scene is built so the cover is the first thing painted.
   Skippable at any moment (button, Escape/Enter/Space, a tap on the cover). Under reduced motion there are
   no fades: the cover is shown still for a moment and then cut to the start screen.
   Exposes window.NZ_INTRO = { done: Promise, skip(), skipped } */
// errors anywhere on the page are collected for the self-test and the perf HUD (never sent anywhere)
window.__errs = []; window.addEventListener('error', (e) => { window.__errs.push(String(e.message || e)); });
window.addEventListener('unhandledrejection', (e) => { const m = String(e.reason && e.reason.message || e.reason); if (!/play\(\)|NotAllowed|AbortError|interrupted/i.test(m)) window.__errs.push('unhandled: ' + m); });
(function () {
  const CFG = window.NZ_CONFIG || {}, $ = (id) => document.getElementById(id), QS = new URLSearchParams(location.search);
  const splash = $('splash'), cover = $('splash-cover'), word = $('splash-word'), skipBtn = $('skip-intro'), start = $('start');
  let resolve, finished = false; const timers = [];
  const intro = (window.NZ_INTRO = { done: new Promise((r) => { resolve = r; }), skipped: false, skip });
  const reduced = (() => { try { const s = JSON.parse(localStorage.getItem(CFG.resumeKey) || '{}'); if (s && s.reduced != null) return !!s.reduced; } catch (e) {} return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); })();
  // stills, captures and the self-test never show the intro
  const bypass = QS.get('intro') === '0' || QS.has('view') || QS.has('selftest');

  function finish() {
    if (finished) return; finished = true; timers.forEach(clearTimeout);
    splash.classList.add('gone'); skipBtn.hidden = true;
    start.hidden = false;
    // next frame, so the start screen's fade-in transition actually runs
    requestAnimationFrame(() => requestAnimationFrame(() => { start.classList.add('in'); document.body.classList.add('intro-done'); }));
    const enter = $('enter-btn'); if (enter && !document.body.classList.contains('still')) enter.focus({ preventScroll: true });
    resolve();
  }
  function skip() { intro.skipped = true; finish(); }
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));

  if (bypass) { splash.classList.add('gone'); skipBtn.hidden = true; finished = true; start.hidden = false; start.classList.add('in'); resolve(); return; }

  const run = () => {
    if (reduced) { splash.classList.add('still', 'show'); at(1400, finish); return; }
    splash.classList.add('show');                 // cover fades up (0.7 s)
    at(700 + 1900, () => splash.classList.add('black')); // holds ~1.9 s, then fades to black (0.9 s)
    at(700 + 1900 + 900 + 350, finish);           // a beat of black, then the start screen fades in
  };
  if (CFG.cover) {
    let go = false; const once = () => { if (go) return; go = true; run(); };
    cover.onload = once; cover.onerror = () => { cover.hidden = true; word.hidden = false; once(); };
    cover.src = CFG.cover; if (cover.complete && cover.naturalWidth) once();
    at(1500, () => { if (!go) { cover.hidden = true; word.hidden = false; once(); } }); // never wait long for a slow decode
  } else { cover.hidden = true; word.hidden = false; run(); } // no cover supplied yet: the wordmark stands in (see README)

  skipBtn.addEventListener('click', skip);
  splash.addEventListener('pointerdown', skip);
  window.addEventListener('keydown', function onKey(e) {
    if (finished) { window.removeEventListener('keydown', onKey); return; }
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); skip(); }
  }, true);
  // put keyboard focus on the one control that matters during the intro
  try { skipBtn.focus({ preventScroll: true }); } catch (e) {}
})();
