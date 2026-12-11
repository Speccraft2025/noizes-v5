import { describe, expect, it } from 'vitest';
import { embeddedExperiencePath, isEmbeddedExperience, shouldRedirectToDropPreview } from './experience-preview.js';

describe('embeddedExperiencePath', () => {
  it('builds the controls-free preview route for a release', () => {
    expect(embeddedExperiencePath({ artist_slug: 'jazel-dboy-isaac', slug: 'ovacado-ned' }))
      .toBe('/experience/jazel-dboy-isaac/ovacado-ned?embed=1');
  });

  it('does not create a broken preview route without both slugs', () => {
    expect(embeddedExperiencePath({ artist_slug: 'jazel-dboy-isaac' })).toBe('');
    expect(embeddedExperiencePath(null)).toBe('');
  });
});

describe('isEmbeddedExperience', () => {
  it('recognises only an explicit embed request', () => {
    expect(isEmbeddedExperience(new URL('https://noizes.xyz/experience/a/b?embed=1'))).toBe(true);
    expect(isEmbeddedExperience(new URL('https://noizes.xyz/experience/a/b'))).toBe(false);
    expect(isEmbeddedExperience(new URL('https://noizes.xyz/experience/a/b?embed=true'))).toBe(false);
  });
});

describe('shouldRedirectToDropPreview', () => {
  it('redirects full-page requests to the Drop Page preview', () => {
    expect(shouldRedirectToDropPreview(new URL('https://noizes.xyz/experience/a/b'))).toBe(true);
  });

  it('keeps the embedded preview route available', () => {
    expect(shouldRedirectToDropPreview(new URL('https://noizes.xyz/experience/a/b?embed=1'))).toBe(false);
  });

  it('keeps full browser previews available to creators of draft releases', () => {
    expect(shouldRedirectToDropPreview(new URL('https://noizes.xyz/experience/a/b'), true)).toBe(false);
  });
});
