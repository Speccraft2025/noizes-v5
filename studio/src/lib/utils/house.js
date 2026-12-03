import { escapeJsonPayload } from '../experiences/journey/markers.js';
import { HOUSE_TEMPLATE } from './project.js';

export { HOUSE_TEMPLATE };
export const HOUSE_SCHEMA = '1.0.0';

let cachedSources = null;

export function defaultHouseRoom(track, index, trackCount) {
  const roomsPerFloor = Math.max(1, Math.ceil(trackCount / 4));
  const fallbackFloor = Math.min(4, Math.floor(index / roomsPerFloor) + 1);
  const number = String(track.position || index + 1).padStart(2, '0');
  return {
    track_id: track.track_id,
    room_name: `Listening Room ${number}`,
    floor: fallbackFloor,
  };
}

export function normalizeHouseExperience(input = {}, tracks = []) {
  const source = Array.isArray(input?.rooms) ? input.rooms : [];
  const byTrackId = new Map(source.map((room) => [room.track_id, room]));
  const ordered = [...tracks].sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
  const rooms = ordered.map((track, index) => {
    const fallback = defaultHouseRoom(track, index, ordered.length);
    const saved = byTrackId.get(track.track_id) || {};
    const floor = Number.parseInt(saved.floor, 10);
    return {
      track_id: track.track_id,
      room_name: String(saved.room_name || fallback.room_name).trim().slice(0, 48) || fallback.room_name,
      floor: Number.isInteger(floor) && floor >= 1 && floor <= 4 ? floor : fallback.floor,
    };
  });
  return { floor_count: 4, rooms };
}

export async function loadHouseSources() {
  if (cachedSources) return cachedSources;
  const [template, styles, runtime] = await Promise.all([
    import('../experiences/house/experience.html?raw'),
    import('../experiences/house/styles.css?raw'),
    import('../experiences/house/runtime.js?raw'),
  ]);
  cachedSources = { template: template.default, styles: styles.default, runtime: runtime.default };
  return cachedSources;
}

export async function buildHouseHTML({ identity = {}, tracks = [], playback = {} } = {}) {
  const { template, styles, runtime } = await loadHouseSources();
  const config = {
    release_title: identity.title || 'Untitled release',
    artist: identity.artist || '',
    year: identity.year || '',
    playback,
    floor_count: 4,
    tracks: tracks.map((track) => ({
      track_id: track.track_id,
      position: Number(track.position) || 1,
      title: track.title || 'Untitled track',
      artist: track.artist || '',
      audio_src: track.audio_src || '',
      video_src: track.video_src || '',
      hidden: track.hidden === true,
      lyrics: Array.isArray(track.lyrics) ? track.lyrics : [],
      room_name: track.room_name || '',
      floor: Number(track.floor) || 1,
    })),
  };
  const html = template
    .replace('/* HOUSE_STYLES */', styles)
    .replace('/* HOUSE_CONFIG */', escapeJsonPayload(config))
    .replace('/* HOUSE_RUNTIME */', runtime);
  if (html.includes('/* HOUSE_')) throw new Error('House That Remembers template could not be assembled.');
  return { html, config };
}
