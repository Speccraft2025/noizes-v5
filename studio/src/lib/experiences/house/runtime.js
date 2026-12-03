(() => {
  const config = window.HOUSE_CONFIG || {};
  const experience = document.querySelector('#experience');
  const audio = document.querySelector('#audio-player');
  const video = document.querySelector('#music-video');
  const roomIndex = document.querySelector('#room-index');
  const roomIndexContent = document.querySelector('#room-index-content');
  const corridorRooms = document.querySelector('#corridor-rooms');
  const screenLyrics = document.querySelector('#screen-lyrics');
  const videoContent = document.querySelector('#video-content');
  const lyricsLines = document.querySelector('#lyric-lines');
  const lyricsStatus = document.querySelector('#lyrics-status');
  const screenModeLabel = document.querySelector('#screen-mode-label');
  const screenRoomLabel = document.querySelector('#screen-room-label');
  const screenTime = document.querySelector('#screen-time');
  const videoEmpty = document.querySelector('#video-empty');
  const screenAction = document.querySelector('#screen-action');
  const lyricsAction = document.querySelector('#lyrics-action');
  const playButton = document.querySelector('#play');
  const seek = document.querySelector('#seek');
  const playbackStatus = document.querySelector('#playback-status');
  const roomTitle = document.querySelector('#room-track-title');
  const roomArtist = document.querySelector('#room-artist');
  const roomFloorLabel = document.querySelector('#room-floor-label');
  const trackTitle = document.querySelector('#track-title');
  const artistName = document.querySelector('#artist-name');
  const sceneLabel = document.querySelector('#scene-label');
  const cabinetLabel = document.querySelector('#cabinet-label');

  const tracks = Array.isArray(config.tracks) ? config.tracks : [];
  const floorCount = Math.min(4, Math.max(1, Number(config.floor_count) || 4));
  let playableTracks = tracks.filter((track) => !track.hidden);
  if (!playableTracks.length) playableTracks = tracks;
  let activeTrackIndex = 0;
  let lyricEntries = [];
  let currentLyricIndex = -1;
  let loadRequest = 0;

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds)) return '--:--';
    const wholeSeconds = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(wholeSeconds / 60)).padStart(2, '0')}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  };

  function setPlaybackStatus(message) {
    playbackStatus.textContent = message;
    window.clearTimeout(setPlaybackStatus.timer);
    if (message) setPlaybackStatus.timer = window.setTimeout(() => { playbackStatus.textContent = ''; }, 4200);
  }

  function lyricTime(line) {
    const raw = Number(line?.t ?? line?.time_ms ?? line?.time ?? 0);
    return raw > 10000 ? raw / 1000 : raw / 1000;
  }

  function renderLyrics() {
    lyricsLines.replaceChildren();
    currentLyricIndex = -1;
    if (!lyricEntries.length) {
      const empty = document.createElement('p');
      empty.className = 'lyrics-empty';
      empty.textContent = 'Add timed lyrics in Studio to show them here.';
      lyricsLines.append(empty);
      lyricsStatus.textContent = 'NO TIMED LYRICS';
      return;
    }

    lyricEntries.forEach((entry, index) => {
      const line = document.createElement('button');
      line.type = 'button';
      line.className = 'lyric-line';
      line.textContent = entry.text;
      line.setAttribute('aria-label', `Seek to ${formatTime(entry.time)}: ${entry.text}`);
      line.addEventListener('click', () => {
        if (!audio.currentSrc) {
          setPlaybackStatus('This room has no packaged audio master.');
          return;
        }
        audio.currentTime = entry.time;
        if (audio.paused) audio.play().catch(() => {});
      });
      lyricsLines.append(line);
    });
    lyricsStatus.textContent = 'LYRICS / SYNCED TO TRACK';
    updateLyricAt(audio.currentTime || 0, true);
  }

  function updateLyricAt(time, force = false) {
    if (!lyricEntries.length) return;
    let nextIndex = -1;
    for (let index = 0; index < lyricEntries.length; index += 1) {
      if (lyricEntries[index].time > time) break;
      nextIndex = index;
    }
    if (nextIndex === currentLyricIndex && !force) return;
    currentLyricIndex = nextIndex;
    const lineNodes = [...lyricsLines.querySelectorAll('.lyric-line')];
    lineNodes.forEach((line, index) => {
      const active = index === currentLyricIndex;
      line.classList.toggle('active', active);
      if (active) line.setAttribute('aria-current', 'true');
      else line.removeAttribute('aria-current');
    });
    const activeLine = lineNodes[currentLyricIndex];
    if (activeLine) activeLine.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function setScreenMode(mode) {
    const showVideo = mode === 'video';
    screenLyrics.hidden = showVideo;
    videoContent.hidden = !showVideo;
    screenAction.hidden = showVideo;
    lyricsAction.hidden = !showVideo;
    screenModeLabel.textContent = showVideo ? 'ROOM VIEW / VIDEO' : 'OPEN SYNC / LYRICS';
    if (showVideo && video.currentSrc) video.play().catch(() => {});
    else video.pause();
  }

  async function loadTrack(track) {
    const request = ++loadRequest;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    video.pause();
    video.removeAttribute('src');
    video.load();
    videoEmpty.hidden = Boolean(track.video_src);
    videoEmpty.querySelector('span').textContent = track.video_src ? '' : 'VIDEO / NOT ADDED';
    videoEmpty.querySelector('small').textContent = track.video_src ? '' : 'Add a music video to this track in Studio.';
    playButton.setAttribute('aria-label', 'Play');
    experience.classList.remove('is-playing');
    seek.value = '0';
    document.querySelector('#current-time').textContent = '00:00';
    document.querySelector('#duration').textContent = '--:--';
    screenTime.textContent = '00:00';

    if (track.audio_src) {
      audio.src = track.audio_src;
      audio.load();
    }
    if (track.video_src) {
      video.src = track.video_src;
      video.load();
    }
    setScreenMode('lyrics');
    lyricEntries = (Array.isArray(track.lyrics) ? track.lyrics : [])
      .filter((line) => String(line?.text || '').trim())
      .map((line) => ({ time: lyricTime(line), text: String(line.text).trim() }))
      .sort((a, b) => a.time - b.time);
    if (request === loadRequest) renderLyrics();
  }

  function roomButton(track, className = 'room-choice') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    const number = String(track.position || 1).padStart(2, '0');
    const numberNode = document.createElement('span');
    numberNode.className = 'room-choice-number';
    numberNode.textContent = number;
    const copy = document.createElement('span');
    copy.className = 'room-choice-copy';
    const roomName = document.createElement('strong');
    roomName.textContent = track.room_name || `Listening Room ${number}`;
    const details = document.createElement('small');
    details.textContent = `${track.title || 'Untitled track'} · Floor ${track.floor || 1}`;
    copy.append(roomName, details);
    const arrow = document.createElement('span');
    arrow.className = 'room-choice-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    button.append(numberNode, copy, arrow);
    button.addEventListener('click', () => selectTrack(playableTracks.indexOf(track)));
    return button;
  }

  function renderRoomLists() {
    roomIndexContent.replaceChildren();
    corridorRooms.replaceChildren();
    for (let floor = 1; floor <= floorCount; floor += 1) {
      const floorTracks = playableTracks.filter((track) => Number(track.floor) === floor);
      const group = document.createElement('section');
      group.className = 'index-floor';
      const heading = document.createElement('h3');
      heading.textContent = `FLOOR 0${floor}`;
      group.append(heading);
      if (floorTracks.length) floorTracks.forEach((track) => group.append(roomButton(track)));
      else {
        const empty = document.createElement('p');
        empty.className = 'empty-floor';
        empty.textContent = 'No room on this floor.';
        group.append(empty);
      }
      roomIndexContent.append(group);
    }
    const floor = Number(experience.dataset.floor) || 1;
    playableTracks.filter((track) => Number(track.floor) === floor).forEach((track) => {
      corridorRooms.append(roomButton(track, 'corridor-room'));
    });
    if (!corridorRooms.childElementCount) {
      const empty = document.createElement('p');
      empty.className = 'corridor-empty';
      empty.textContent = 'No listening room is mapped to this floor.';
      corridorRooms.append(empty);
    }
  }

  function updateFloorControls(floor) {
    document.querySelectorAll('.floor-buttons [data-floor]').forEach((button) => {
      const selected = Number(button.dataset.floor) === floor;
      button.setAttribute('aria-pressed', String(selected));
      button.hidden = Number(button.dataset.floor) > floorCount;
    });
  }

  function updateRoomLabels(track) {
    const number = String(track.position || 1).padStart(2, '0');
    const roomName = track.room_name || `Listening Room ${number}`;
    const roomAndFloor = `${roomName.toUpperCase()} · FLOOR ${track.floor || 1}`;
    screenRoomLabel.textContent = `${number} / ${roomName.toUpperCase()}`;
    roomTitle.textContent = track.title || 'Untitled track';
    roomArtist.textContent = track.artist || '';
    roomFloorLabel.textContent = `${number} — ${roomName.toUpperCase()} · FLOOR ${track.floor || 1}`;
    trackTitle.textContent = track.title || 'Untitled track';
    artistName.textContent = track.artist || '';
    sceneLabel.textContent = roomAndFloor;
    cabinetLabel.textContent = `ROOM / ${number}`;
    experience.dataset.floor = String(track.floor || 1);
    updateFloorControls(Number(track.floor) || 1);
    document.querySelector('#corridor-floor-label').textContent = `FLOOR 0${track.floor || 1} / CHOOSE A DOOR`;
  }

  function selectTrack(index) {
    if (!playableTracks.length) return;
    activeTrackIndex = (index + playableTracks.length) % playableTracks.length;
    const track = playableTracks[activeTrackIndex];
    updateRoomLabels(track);
    experience.dataset.view = 'room';
    experience.dataset.centered = 'false';
    document.querySelector('#center-button').hidden = true;
    document.querySelector('#corridor-panel').hidden = true;
    document.querySelector('#main-screen').hidden = false;
    document.querySelector('#room-plaque').hidden = false;
    document.querySelector('.now-playing').hidden = false;
    renderRoomLists();
    openTrackIndex(false);
    void loadTrack(track);
  }

  function openTrackIndex(open) {
    roomIndex.hidden = !open;
    document.querySelector('#track-index-toggle').setAttribute('aria-expanded', String(open));
  }

  function openCorridor(floor = Number(experience.dataset.floor) || 1) {
    experience.dataset.floor = String(floor);
    experience.dataset.view = 'corridor';
    document.querySelector('#main-screen').hidden = true;
    document.querySelector('#room-plaque').hidden = true;
    document.querySelector('.now-playing').hidden = true;
    document.querySelector('#corridor-panel').hidden = false;
    document.querySelector('#center-button').hidden = false;
    updateFloorControls(floor);
    document.querySelector('#corridor-floor-label').textContent = `FLOOR 0${floor} / CHOOSE A DOOR`;
    renderRoomLists();
    openTrackIndex(false);
  }

  document.querySelector('#track-index-toggle').addEventListener('click', () => openTrackIndex(roomIndex.hidden));
  document.querySelector('#index-close').addEventListener('click', () => openTrackIndex(false));
  document.querySelector('#corridor-link').addEventListener('click', () => openCorridor());
  document.querySelector('#center-button').addEventListener('click', () => {
    const centered = experience.dataset.centered !== 'true';
    experience.dataset.centered = String(centered);
    document.querySelector('#center-button').setAttribute('aria-pressed', String(centered));
    document.querySelector('#center-button').innerHTML = centered ? 'Choose a room <span aria-hidden="true">↗</span>' : 'Step to centre <span aria-hidden="true">↓</span>';
  });
  document.querySelectorAll('.floor-buttons [data-floor]').forEach((button) => button.addEventListener('click', () => openCorridor(Number(button.dataset.floor))));
  document.querySelector('#previous').addEventListener('click', () => selectTrack(activeTrackIndex - 1));
  document.querySelector('#next').addEventListener('click', () => selectTrack(activeTrackIndex + 1));
  playButton.addEventListener('click', () => {
    if (!audio.currentSrc) {
      setPlaybackStatus('This room has no packaged audio master.');
      return;
    }
    if (audio.paused) audio.play().catch(() => setPlaybackStatus('Playback could not start.'));
    else audio.pause();
  });
  screenAction.addEventListener('click', () => setScreenMode('video'));
  lyricsAction.addEventListener('click', () => setScreenMode('lyrics'));
  document.querySelector('#lyric-shortcut').addEventListener('click', () => {
    experience.dataset.view = 'room';
    document.querySelector('#main-screen').hidden = false;
    setScreenMode('lyrics');
  });
  document.querySelector('#volume').addEventListener('input', (event) => { audio.volume = Number(event.currentTarget.value) / 100; });
  seek.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
  });
  audio.volume = 0.72;
  audio.addEventListener('play', () => {
    experience.classList.add('is-playing');
    playButton.setAttribute('aria-label', 'Pause');
  });
  audio.addEventListener('pause', () => {
    experience.classList.remove('is-playing');
    playButton.setAttribute('aria-label', 'Play');
  });
  audio.addEventListener('loadedmetadata', () => {
    document.querySelector('#duration').textContent = formatTime(audio.duration);
  });
  audio.addEventListener('timeupdate', () => {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    document.querySelector('#current-time').textContent = formatTime(audio.currentTime);
    screenTime.textContent = formatTime(audio.currentTime);
    if (duration > 0) seek.value = String(Math.round((audio.currentTime / duration) * 1000));
    updateLyricAt(audio.currentTime || 0);
  });
  audio.addEventListener('ended', () => {
    const playback = config.playback || {};
    if (playback.allow_track_skip !== false && activeTrackIndex < playableTracks.length - 1) selectTrack(activeTrackIndex + 1);
  });

  document.querySelector('#screen-kicker').textContent = `${config.release_title || 'The House That Remembers'} · OPEN SYNC`;
  updateFloorControls(1);
  renderRoomLists();
  if (playableTracks.length) selectTrack(0);
  else {
    setPlaybackStatus('Add one or more tracks in Studio to create listening rooms.');
    document.querySelector('#track-title').textContent = config.release_title || 'The House That Remembers';
  }
})();
