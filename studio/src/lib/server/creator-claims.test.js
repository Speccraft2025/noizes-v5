import { it, expect } from 'vitest';
import { issueLink, useLink, validCode } from './creator-claims.js';

const now = new Date('2026-12-20T00:00:00Z');
const email = 'artist@example.test';
function setup() {
  const row = { artist_name: 'Test', id: 'r', claimed_at: null };
  const db = { from: () => {
    let changes, matches = true;
    return {
      eq(key, val) { matches &&= row[key] === val; return this; },
      is(key, val) { return this.eq(key, val); },
      gt(key, val) { matches &&= row[key] > val; return this; },
      select() { return this; },
      update(fields) { changes = fields; return this; },
      maybeSingle() { return { data: matches ? Object.assign(row, changes) : null }; }
    };
  } };
  const user = { id: 'a', email, email_confirmed_at: now.toISOString() };
  const locals = { user: { id: 'a' }, profile: { role: 'collector' },
    supabase: { auth: { getUser: async () => ({ data: { user } }) } } };
  const issue = async () => (await issueLink(db, 'r', email.toUpperCase(), false, +now)).link.split('#')[1];
  return { row, user, locals, db, issue };
}
it('previews without consuming, spends once and cannot grant creator or admin', async () => {
  const { row, locals, db, issue } = setup();
  const code = await issue();
  expect(validCode(code)).toBe(true);
  expect(JSON.stringify(row)).not.toContain(code);
  expect(JSON.stringify(row)).not.toContain(email);
  expect(await useLink(db, locals, code, false, now)).toBe('Test');
  expect(row.claimed_at).toBeNull();
  expect(await useLink(db, locals, code, true, now)).toBe('Test');
  expect(row).toMatchObject({ claimed_by: 'a', claim_digest: null, expires_at: null });
  expect(row).not.toHaveProperty('role');
  expect(await useLink(db, locals, code, true, now)).toBeNull();
  expect(await issueLink(db, 'r', email)).toBeNull();
});
it('rejects expired, replaced, malformed and revoked links', async () => {
  const { db, locals, issue } = setup();
  expect(await issueLink(db, 'r', 'no')).toBeNull();
  const old = await issue(), code = await issue();
  for (const c of [old, null, 'short']) expect(await useLink(db, locals, c, true, now)).toBeNull();
  expect(await useLink(db, locals, code, true, new Date(+now + 7 * 86400000))).toBeNull();
  expect((await issueLink(db, 'r', null, true)).link).toBeNull();
  expect(await useLink(db, locals, code, true, now)).toBeNull();
});
it.each(['wrong address','unconfirmed','session changed','signed out','unknown role','pending','approved'])('blocks %s', async kind => {
  const { row, locals, user, db, issue } = setup();
  if (kind === 'wrong address') user.email = 'other@example.test';
  if (kind === 'unconfirmed') user.email_confirmed_at = null;
  if (kind === 'session changed') user.id = 'b';
  if (kind === 'signed out') locals.user = null;
  if (kind === 'unknown role') locals.profile.role = null;
  if (['pending','approved'].includes(kind)) locals.profile.kyc_status = kind;
  expect(await useLink(db, locals, await issue(), true, now)).toBeNull();
  expect(row.claimed_at).toBeNull();
});

it.each(['creator','collector'])('allows a verified unapproved %s to accept a hand-delivered link', async role => {
  const { db, locals, row, user } = setup();
  locals.profile.role = role;
  const link = await issueLink(db, 'r', '', false, +now);
  const code = link.link.split('#')[1];
  expect(code.startsWith('p_')).toBe(true);
  user.email_confirmed_at = null;
  expect(await useLink(db, locals, code, true, now)).toBeNull();
  user.email_confirmed_at = now.toISOString();
  expect(await useLink(db, locals, code.slice(2), true, now)).toBeNull();
  expect(await useLink(db, locals, code, true, now)).toBe('Test');
  expect(row.claimed_by).toBe('a');
  expect(await useLink(db, locals, code, true, now)).toBeNull();
});

import { readFileSync } from 'node:fs';
it('preserves the Origin on native invitation forms while suppressing off-site referrers', () => {
  // no-referrer makes browsers send Origin: null on native form navigations,
  // causing the SvelteKit CSRF guard to reject even a legitimate same-site POST.
  const hooks = readFileSync(new URL('../../hooks.server.js', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../../routes/claim/+page.svelte', import.meta.url), 'utf8');
  expect(hooks).toContain("response.headers.set('referrer-policy', 'same-origin')");
  expect(page).toContain('name="referrer" content="same-origin"');
});
