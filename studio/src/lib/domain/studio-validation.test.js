import { describe, expect, it } from 'vitest';
import {
  resolveStudioBlockingIssues,
  studioIssueLocation,
  studioIssueMessage,
} from './studio-validation.js';

describe('Studio validation presentation', () => {
  it('renders string messages and avoids coercing nested objects', () => {
    expect(studioIssueMessage('Audio is missing.')).toBe('Audio is missing.');
    expect(studioIssueMessage({ message: 'Audio is missing.' })).toBe('Audio is missing.');
    expect(studioIssueMessage({ message: { detail: 'Audio is missing.' } })).toBe(
      'This requirement needs attention before the package can be compiled.',
    );
  });

  it('points each common validation path to its Studio step', () => {
    expect(studioIssueLocation({ path: 'tracks[0].primary_audio_ref' })).toBe('Assets · Audio');
    expect(studioIssueLocation({ path: 'rights.asset_permissions[0]' })).toBe('Rights & export · Rights & credits');
    expect(studioIssueLocation({ path: 'edition.edition_name' })).toBe('Edition · Edition identity');
    expect(studioIssueLocation({ path: 'release.year' })).toBe('Identity · Dates & release context');
  });

  it('shows every compile prerequisite and clears them when satisfied', () => {
    const blocked = resolveStudioBlockingIssues({
      validation: { errors: [{ code: 'release_title_missing', message: 'Release title is required.' }] },
      edition: {},
      year: '',
      project: { release_assets: [], tracks: [], audio_assets: [] },
    });

    expect(blocked.map((issue) => issue.message)).toEqual(expect.arrayContaining([
      'Release title is required.',
      'Edition name is required.',
      'Price must be greater than zero.',
      'Fixed supply must be a positive whole number.',
      'Year is required.',
      'Reattach the main cover file in Assets before compiling.',
    ]));

    expect(resolveStudioBlockingIssues({
      validation: { errors: [] },
      edition: { edition_name: 'First Pressing', price: 10, edition_size: '50' },
      year: '2026',
      project: { release_assets: [{ role: 'main_cover', file: { name: 'cover.png' } }], tracks: [], audio_assets: [] },
    })).toEqual([]);
  });
});
