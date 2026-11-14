# BLACK TAPES—

A Noizes release experience for a twenty-track hip-hop/rap album: four floors, five numbered doors per floor, one room per track. It is an offline Three.js / vanilla-JS release builder that emits a `.nz` archive. It is a release-specific experience, not a Studio template. The folder is still named `house-rooms-release` so existing paths (`.claude/launch.json`, specs) keep working.

**Status: development build. 20 of 20 tracks supplied** (Black People Muziq), with the cover, BT boy, lyric text for 18 tracks and the hidden reward (`BLKTPS001`, 30% off at streetlegal.shop and the ticketing site, floor 1). `npm run validate -- --production` lists everything still blocking a release (27 items today: mostly lyric syncs). The list is under "What the artist still has to supply".

## Commands

| Command | What it does |
|---|---|
| `npm run analyze` | Offline audio analysis (energy, tempo, onsets) into `analysis/analysis.json`. The build runs it on its own when a new file appears. |
| `npm run build` | **Development** build: `dist/BLACK-TAPES-DEVELOPMENT.nz`. Unsupplied slots become sealed doors, and the page, title and metadata all say "development build". |
| `npm run build:production` | **Production** build: `dist/BLACK-TAPES.nz`. Refuses to build, listing every reason, until all 20 tracks and every other blocker are done. |
| `npm run validate` | Validates the last build with the Studio validator and viewer preparation, plus checks specific to this release (below). Lists what still blocks production. |
| `npm run validate:production` | Same, but exits 1 unless this is a production build of exactly 20 usable tracks with nothing blocking. |
| `npm run serve` | Serves the last build at `http://127.0.0.1:4311/experience.html` (and the `.nz` at `/package.nz`). |
| `npm test` | Unit tests: manifest rules, lyric sync serialisation and validation, and the audio engine's one-song-at-a-time rule (23 tests, Node built-ins only). |
| `npm run check:runtime` | Runs the in-page self-test of the development build in headless Chrome (12 checks, about 9 s). Skips if Chrome is not installed. |
| `npm run check` | All of the above in order. |
| `npm run lyrics:sync -- --track 01` | Creator-only lyric tap-sync tool (see "Lyrics"). |

`?perf=1` on the page shows a performance HUD: FPS, worst frame, CPU per frame, DPR, quality tier, draw calls, triangles, active scene and object count, rooms alive, GPU memory counts, audio decks playing and render loops started. It is off unless that flag is in the URL. `?intro=0` skips the opening. `?quality=low` starts in low-power mode.

## Architecture

```
release.json ──▶ scripts/lib/manifest.mjs ──▶ scripts/build.mjs ──▶ build/BLACK-TAPES/ ──zip──▶ dist/*.nz
lyrics/NN.txt + lyrics/NN.sync.json ──▶ scripts/lib/lyrics.mjs ─┘          │
source-audio/ (masters, byte for byte) ────────────────────────────────────┘
src/experience.html  shell + CSP; build inlines CSS, config, intro.js, Three.js and the runtime below
src/intro.js         cover → black → start screen (runs before Three.js is parsed)
src/textures.js      every scene surface drawn on canvas at boot (door numbers, signs, silhouettes…)
src/world.js         corridor (one model, re-dressed per floor) + 10 room layouts; only the corridor and the room you are in exist
src/post.js          bloom + grade + grain (dropped in low-power mode / on slow devices)
src/audio.js         one deck per track; the app states a wish, the engine enforces "one song at a time"
src/app.js           navigation, tour, guide, lyrics, lifecycle, settings, test hooks
src/selftest.js      development builds only: ?selftest=1 (driven by npm run check:runtime)
tools/lyric-sync/    the creator tool (served by scripts/lyrics-sync.mjs; never packaged)
```

The archive schema is unchanged: `manifest.json` (format 5.0, `music_release`), `archive.json`, `experience.json`, `edition.json`, `rights.json`, `credits.json`, `authenticity.json`, `technical.json`, `history.json`, components with sha256. New values: experience `type: "tape-rooms"`, `build_mode`, a `rooms` status list, and `lyrics/track-NN.json` components (`type: "lyrics"`, `role: "synced_lyrics"`) when lyrics are synced. `build/last-build.json` tells `serve` and `validate` which package was built last.

## The release manifest (`release.json`)

`tracks` holds **exactly 20 slots**, in order, one per room. A slot with nothing supplied yet keeps `"audio": null`. Never fill a slot by reusing another recording: the manifest rejects a reused file in every mode, and the validator rejects two packaged tracks with the same hash.

```jsonc
{
  "number": 7,                                   // 1..20
  "title": "…",                                  // required once audio is set; never taken from a filename or a guess
  "artist": "…",                                 // optional; falls back to primary_artist
  "audio": { "file": "x.mp3",                    // playback file in source-audio/ (packaged byte for byte)
             "master": "x.wav",                  // optional lossless master
             "package_master": false },          // true = also archive the master in the .nz (see "Media")
  "art": "art/tracks/07.jpg",                    // optional room art (else a gallery still is placed)
  "lyrics": { "source": "lyrics/07.txt", "sync": "lyrics/07.sync.json" },
  "room": { "floor": 2, "door": 2 },             // optional; default floor = ceil(n/5), door = ((n-1) % 5) + 1
  "note": { "title": "…", "text": "…" },         // the artist's words, pinned in the room; "placeholder": true blocks production
  "video": { "provider": "youtube", "video_id": "<11 chars>", "label": "Watch the video" },
  "visual": { "layout": "den|rain|eq|orb|court|bar|neon|fire|pool|terrace", "color": "#rrggbb" }
}
```

Release-level entries: `cover` (`source` plus `status`, which must be `"approved"` for production), `mascot` (`name`, `dir` and `poses`: one transparent PNG per pose, `<dir>/<pose>.png`; the older single `source` PNG or sprite sheet still works), `gallery.items` (stills and GIFs with placement constraints), `npcs` (`room` is a track number, `max` is at most 4), `eggs` (hidden reward; `floor` or `track`), `mattes` (the entrance image).

**Development vs production.** A development build packages whatever audio is usable and labels itself everywhere: page title, start screen badge, top-bar chip, `edition.json`, `technical.json`, the `.nz` filename and `README-OFFLINE.txt`. A production build fails, with one line per problem, while any of these are true: fewer than 20 usable recordings, a missing file, a placeholder cover, note, reward or gallery image, a missing artist, or lyrics that are declared but not fully synced.

### 20-track ingestion checklist

For each track 01–20:

1. Put the supplied audio file in `source-audio/`. It is never re-encoded.
2. In its slot, set `title`, `artist` (or the release `primary_artist`) and `audio.file`. Add `audio.master` and set `package_master` if a lossless master should be archived.
3. Optional: add `art`, `note`, `video` and `visual`, and `room` if it should not sit behind its default door.
4. If there are lyrics: save the artist's text as `lyrics/NN.txt`, then run `npm run lyrics:sync -- --track NN` and sync it.
5. Run `npm run build` and `npm run validate`, then listen to it with `npm run serve`.

When all 20 are in: set `cover.source` to the real cover with `"status": "approved"`, replace the placeholder notes, reward and gallery stills, set `primary_artist`, then run `npm run build:production && npm run validate:production`.

## Asset folders

| Folder | Contents | Status |
|---|---|---|
| `source-audio/` | supplied recordings (not committed) | **20 of 20.** Four earlier supplied files (Ujuzi ft Fello, Ipo siku, Nadai Kurap + WAV master, Nakili) and 16 from `black-tapes-mp3-demos.zip` in `source-audio/demos/`, byte for byte |
| `source-art/black-tapes-cover.jpg` | the supplied cover (Black People Muziq · produced by Dboy) | **approved**: the splash and the packaged cover |
| `source-art/mascot/` | BT boy: the two supplied sheets and the ten poses cut from them | supplied |
| `source-art/1–3.webp` | `1.webp` is still the entrance (house steps) image; `2.webp` and `3.webp` are gallery stills | gallery stills are **placeholders** from the earlier test build |
| `art/` (create) | `art/tracks/NN.*` room art, gallery stills and GIFs | **nothing supplied yet** |
| `lyrics/` | `NN.txt` (artist text, extracted from `black tapes lyrics.zip`), `NN.sync.json` (timings, made by the tool) | text for 18 tracks; **nothing synced yet** |

**Tracklist.** Primary artist **Black People Muziq** on every track; features are written into the track's `artist` (01 Ujuzi and 16 Beezwax Freestyle ft Fello Mjufy, 15 Nadai Kurap ft Rix Protoje). The four tracks that were already in the build keep the files supplied earlier, which differ from the demo versions in the zip (different lengths and, for Ipo Siku, bitrate). Each records its demo as `audio.alternate`; to switch, swap `audio.file` and `audio.alternate` and rebuild.

**Lyric text.** Extracted from each PDF with `pdftotext` and nothing reworded. Three things were removed: the PDF's title line where it had one, section labels on their own line (`Lyrics`, `Chorus`), and repeated blank lines. The PDFs set verses as wrapped paragraphs, so a long "line" is a line of the page, not necessarily a bar; re-break `lyrics/NN.txt` before syncing if you want shorter lines. Not matched to a track: `Nadai kurapt.pdf` (headed "Rap IV ft Fello Mjufy") and `Dreamer.pdf` ("Dreamer 3.0"). Tracks 16 Beezwax Freestyle and 18 Boombox Freestyle therefore have no lyrics; if either PDF belongs to one of them, say which.

**Gallery placement** is deterministic: the same image lands on the same surface on every build and in every session (a seeded hash, the least-used image first, and never the same image twice in a row when there is a choice). There is no per-render randomness. Approved surfaces are the four framed pictures on each corridor floor (16) and one framed wall per room (20; open-air rooms skip it). Each item can be limited with `placements` (`corridor`, `room`), `floors` and `tracks`. GIFs become a 4×4 frame sheet stepped at 6 fps.

**Mascot: BT boy.** Ten poses cut from the two supplied sheets (their transparency kept, trimmed, 200 px tall): `wave`, `point`, `shrug`, `salute`, `lean`, `thumbs`, `roll`, `light`, `smoke`, `exhale`. He stands beside the guide panel with a thin light outline so his black limbs read on the dark panel. Each moment picks a pose: wave on the steps, point for doors, the lift, the screen and notes, lean for the hidden-reward hint, shrug for "you exited autoplay" and sealed doors, salute at the last track, thumbs up after finding the reward, exhale when the tour ends. In a room while a song plays, roll → light → smoke → exhale loops every 1.6 s (held on one frame under reduced motion or low-power).

**06—BRASS BAR crowd.** Up to four flat silhouette sprites, generic shapes drawn on canvas (one canvas texture shared by all four). A bartender stands behind the counter so one is visible even on an upright phone. They appear only in track 06's room, only when its audio exists, and never in low-power mode. Track 06 is Ipo Siku.

## Lyrics

The tool is local, for the creator only, and never ships: it binds to 127.0.0.1, refuses other hosts, and the validator fails any package that contains it. It never writes or guesses lyric text.

1. Save the artist's lyrics as `lyrics/NN.txt`: one line per lyric line, blank lines between verses (blank lines are not timed).
2. `npm run lyrics:sync -- --track NN`, then open `http://127.0.0.1:4320/`.
3. Press **Play** (or `P`). Press **Space** exactly as each line begins. The timestamp is the real audio playhead, and the cursor moves to the next line. Space while paused starts playback instead of stamping.
4. Fix mistakes: **Undo tap** (`⌫`/`Z`), **Replay line** (`R`, back to the last stamped line), `←`/`→` seek 5 s (Shift for 1 s), the seek bar, the speed menu (0.5×–1×), clicking a line to re-time from there, or typing a time (`m:ss.cc`) into a line.
5. **Save** (`⌘S`/`Ctrl+S`). The status shows `Saved ✓ n/m lines · lyrics/NN.sync.json · time` after the file has been written atomically and read back. Save is disabled while any time is invalid: times must increase and fall inside the track. The first save adds the `lyrics` entry to `release.json`.
6. Reopen any time to continue. Timestamps carry over for unchanged lines even if the text was edited. **Export JSON** and **Export LRC** download copies.
7. `npm run build` packages the sync. Development builds accept a partial sync; production requires every line timed.

Format of `lyrics/NN.sync.json` (`format: "noizes-lyric-sync"`, `version: 1`): `track`, `audio`, `duration`, `text_sha1`, `updated_at`, and `lines: [{ "text", "t" }]`, with `t` in seconds or `null`. Rehearse without touching the project by adding `--dir <folder>` (it reads and writes `NN.txt` and `NN.sync.json` there).

In the room, lyrics sit on a tape-label strip above the transport: the current line large in condensed caps, the next line queued below, the previous line faded above. The **Lyrics** button turns them off, and the choice is remembered. The page only changes text when the line changes.

## Experience behaviour

- **Opening.** The supplied cover is shown whole on black (letterboxed on a phone, never cropped) for about 2.6 s, fades to black, then the house steps scene fades in with the start panel along the bottom: the wordmark, Black People Muziq, and "Enter experience", which is the audio-unlock gesture. The **Skip intro** button is focused and labelled; Escape, Enter, Space or a tap also skips. Under reduced motion the cover is shown still, then cuts. When a previous visit was saved, the start screen also offers **Resume NN—TITLE at m:ss**.
- **Corridor.** Darker and simpler: no bench, plants or front sconces, one brass ceiling line, lacquer doors. Every door carries its number (01–20) on both faces, and sealed doors read SEALED. On entering a floor the numbers light up one after another, and the labels follow in the same order. This is a few colour writes over about 2.6 s, with no per-frame layout.
- **Guided tour (autoplay).** On by default. It walks into the first track, moves on when each song ends, and takes the lift between floors. **Any deliberate navigation exits it at once**: a door, the track list, the lift, Back, `0`/`H`, `1`–`5`, `PageUp`/`PageDown`, `L`, `Esc`/`Backspace`. Looking around by dragging does not count. The current song keeps its state, and a speech panel says *"You exited autoplay. Resume returns to the guided sequence; Next continues with the next track."* with **Resume tour**, **Next track** and dismiss (×). Nothing auto-plays afterwards: a song that ends stays ended, and the corridor only lets you overhear a door you point at or tab to (it used to play whichever door you faced).
- **Keys.** `1`–`5` doors · `0`/`H` corridor · `L` lift · `PageUp`/`PageDown` floors · `N` next track · `R` resume tour · `A` tour on/off · `Space` play/pause · `T` tracks · `Esc` back. They are listed in the Tracks panel.
- **Settings (Tracks panel).** Guided tour, Reduce motion, **Low-power mode** (lower resolution, no glow pass, 30 fps, no bar crowd), and **Keep screen awake while listening** (opt-in, explains the battery cost; see "Lifecycle").

## Mobile performance strategy

Measured before (the previous build) and after, in the same desktop Chrome pane on the development Mac, using the page's own test hooks. These are relative numbers from one fast machine, **not phone numbers**.

| | Before | After |
|---|---|---|
| Corridor draw calls (incl. post passes) | 147 | 102 |
| Corridor meshes in scene | 192 | 136 |
| Geometries in memory, room 01 | 203 | 146 |
| Worst frame when returning to the corridor | 912 ms | 33 ms |
| Worst frame walking into a newly built room | — | 9 ms |
| Audio: convolvers running | one per deck (4, would be 20) | 1 shared |
| Audio: automation events queued per frame (20 decks) | ~60 | only on change |
| Audio files fetched up front | all decks (`preload=auto`) | metadata only; the deck being walked to loads |
| Render loop while the tab is hidden | rAF (browser-paused) | stopped explicitly, one guarded restart |
| Package size | 81.5 MB (4 tracks) | 27.4 MB with 4 tracks; **120 MB with all 20** (see "Media") |

What does the work: only the corridor and the current (or next) room exist; corridor static geometry is merged into one mesh per material; new rooms compile their shaders asynchronously while hidden (shown after compilation or 700 ms at most); DPR is capped at 1.25 on touch devices and 1.5 elsewhere; shadows are off on touch devices; textures are drawn once and cached (door numbers, floor signs); door labels are measured once per text change and moved only when they actually move; the screen canvas redraws at 15 fps; the audio watchdog checks four times a second into a reused buffer; the quality tier steps down by itself (resolution, then the post pass, then resolution again) if a device averages under ~42 fps; low-power mode is available by hand.

## Media

All audio is the supplied files, byte for byte; the validator checks every packaged track against its source hash. Nothing is transcoded, silently or otherwise. For mobile distribution, Nadai Kurap now plays from the **supplied MP3** (9.6 MB, ~320 kbps). The supplied 24-bit WAV (66 MB) stays declared as its `master` but is **not packaged** (`package_master: false`). The viewer loads every packaged file into memory, so archiving the WAV would cost a phone 66 MB for audio it never plays. The trade-off: listeners hear the supplied MP3 rather than the lossless master. Set `package_master: true` to archive the WAV in the `.nz` (it is still never streamed). The build prints each file's size and bitrate and warns above ~400 kbps.

**All 20 tracks make a 120 MB package** (17 files at ~320 kbps, three demos at 128 kbps). Because the viewer holds every packaged file in memory, that is the main open risk on phones, and it has not been tried on one. If it proves too heavy, the options are smaller supplied files from the artist or an explicitly approved, labelled 256 kbps playback copy per track. Nothing is transcoded until that is decided.

## Lifecycle, lock screen and browser limits

- **Hidden or locked:** the route (corridor or room, floor), the exact playhead, play/pause state, tour state and settings are saved; drawing stops; the wake lock is released. **We do not pause the audio**: if the platform keeps playing behind the lock screen, the song continues. The tour does not advance while hidden, because nothing runs; it carries on when you return.
- **Back, or `pageshow` from the back-forward cache:** the single render loop restarts (it cannot be doubled), the wake lock is taken again if wanted, and if the current song should be playing but the platform stopped it or refuses `play()`, a **Resume playback** button appears. Audio is never started without a user gesture where the platform requires one.
- **Reload or closed tab:** the start screen offers **Resume NN—TITLE at m:ss**, which goes straight to that room at that position.
- **Wake lock:** used only after the listener turns it on, held only while a track plays in a room, released on pause, leaving, hiding or pagehide, and taken again on return. Unsupported browsers show "not available"; a refusal (for example inside the viewer's sandboxed frame, which does not grant `screen-wake-lock`, or in battery saver) is explained in the panel.
- **What a web page cannot do:** force playback through iOS or Android lock-screen and audio-session policy, survive the OS killing the tab, or keep the screen on inside a frame that does not allow it. The design is reliable save-and-resume, not a bypass.

## Automated checks

- `npm test`: manifest (20 slots, order, room clashes, reused audio, missing files, the production gate, deterministic gallery placement), lyrics (parse, increasing and in-range times, partial vs complete, changed text, lossless round trip, reopen merge, lookup), and the audio engine (4,000 random wishes never leave two decks playing; crossfade order; a refused `play()` is not retried every frame and reports "stalled").
- `npm run validate`: the Studio validator and viewer preparation; release.json validity; every packaged track is its slot's supplied file and the archive bytes match; **no duplicate recordings**; 20 rooms with no track in two rooms; the development label is present; lyric syncs valid against the current text and duration; the creator tool is not shipped; no remote scripts, fetches, beacons or web fonts; `connect-src 'none'`; `frame-src` limited to youtube-nocookie. `validate:production` adds the 20-track gate.
- `npm run check:runtime`: twenty rooms one per track; Enter starts; the tour enters track 01; a manual door exits autoplay and shows the helper; a song ending in manual mode stays put; sealed doors refuse entry; 160 random doors, lifts, tour toggles and next/resume steps never leave two songs playing and settle with nothing stuck; lyric overlay lines; state saved on hide; one render loop after hide/show/pageshow.

## Checks run (2026-11-14, after the 20-track ingest)

- `npm test`: 23 passed, 0 failed.
- `npm run build`: development build, 20 of 20 tracks, 120.0 MB. Production is still refused (27 blockers: lyric syncs, placeholder notes and gallery stills).
- `npm run validate`: valid development package, 40 passed, 1 warning (unsigned local build), 0 failed. All 20 packaged tracks are identical to their source files.
- `npm run check:runtime`: passed 8 of 8 runs after a fix. The first run failed with `Cannot read properties of undefined (reading 'isReady')`: a room left while Three.js was still compiling its shaders in the background was disposed mid-compile. A room now waits for its compile to settle before it is disposed. This is probably the unexplained failure seen earlier.
- Direct preview at 375×812 emulation: the cover splash shows the whole cover, the start panel sits over the house steps scene, Enter works, BT boy waves on the steps, shrugs on the autoplay prompt, and loops the session poses in room 01.

**Not checked:** any physical phone or tablet, iPhone Safari, how a phone copes with the 120 MB package, lock-screen behaviour and the wake lock on a real device, and every song played to its end in real time.

## What the artist still has to supply

- [ ] Sync lyrics for the 18 tracks with text (`npm run lyrics:sync -- --track NN`).
- [ ] Say whether `Rap IV ft Fello Mjufy` or `Dreamer 3.0` are the lyrics for 16 Beezwax Freestyle or 18 Boombox Freestyle.
- [ ] Confirm the earlier versions of Ujuzi, Ipo Siku, Nadai Kurap and Nakili, not the zip's demos, should be used.
- [ ] Artist notes for the rooms (01 Ujuzi, 06 Ipo Siku and 15 Nadai Kurap hold placeholders; remove them or write them).
- [ ] Gallery stills and GIFs, plus optional per-track room art (the current stills are placeholders from the earlier build).
- [ ] A decision on archiving the Nadai Kurap WAV master (`package_master`).
- [ ] Videos for any other tracks (YouTube ids).
- [ ] Test the 120 MB package on a real iPhone.
