import { describe, expect, it } from 'vitest';
import { validateAdminExchangePatch } from './admin-exchange.js';

const validValues = {
  title: 'A New Release',
  artist_name: 'Artist',
  description: 'Full description',
  drop_description: 'Exchange description',
  genre: 'Ambient',
  year: '2026',
  location: 'Nairobi',
  edition_type: 'Album',
  edition_name: '',
  price: '1200',
  currency: 'kes',
  visibility: 'public',
  edition_size: '20',
};

describe('validateAdminExchangePatch', () => {
  it('normalizes a valid listing edit into an allow-listed patch', () => {
    expect(validateAdminExchangePatch(validValues, { acquiredCount: 4 })).toEqual({
      patch: {
        title: 'A New Release',
        artist_name: 'Artist',
        description: 'Full description',
        drop_description: 'Exchange description',
        genre: 'Ambient',
        year: '2026',
        location: 'Nairobi',
        edition_type: 'Album',
        edition_name: null,
        price: 1200,
        currency: 'KES',
        visibility: 'public',
        edition_size: 20,
      },
    });
  });

  it('allows an open edition while preserving the acquired copy count', () => {
    expect(validateAdminExchangePatch({ ...validValues, edition_size: '' }, { acquiredCount: 20 }).patch.edition_size).toBeNull();
  });

  it('rejects edition sizes below copies already acquired', () => {
    expect(validateAdminExchangePatch({ ...validValues, edition_size: '3' }, { acquiredCount: 4 }).error)
      .toMatch(/cannot be below the 4 copies already acquired/);
  });

  it('rejects invalid pricing, currency, visibility, and required text', () => {
    expect(validateAdminExchangePatch({ ...validValues, price: '' }).error).toBe('Price must be zero or more.');
    expect(validateAdminExchangePatch({ ...validValues, currency: 'KES1' }).error).toMatch(/three-letter code/);
    expect(validateAdminExchangePatch({ ...validValues, visibility: 'private' }).error).toMatch(/public or unlisted/);
    expect(validateAdminExchangePatch({ ...validValues, title: '  ' }).error).toMatch(/title is required/);
  });
});
