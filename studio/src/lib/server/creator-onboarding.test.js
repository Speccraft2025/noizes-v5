import { expect, it, vi, beforeEach } from 'vitest';

const { db, uploaded, removed, saved } = vi.hoisted(() => ({
  db: {}, uploaded: [], removed: [], saved: []
}));
vi.mock('$app/env/private', () => ({ SUPABASE_SERVICE_ROLE_KEY: 'test' }));
vi.mock('$app/env/public', () => ({ PUBLIC_SUPABASE_URL: 'https://example.invalid' }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => db }));
vi.mock('./supabase.js', () => ({ getSupabaseServiceRoleClient: () => db }));

import { actions } from '../../routes/(app)/settings/+page.server.js';
import { actions as review } from '../../routes/admin/kyc/+page.server.js';

function context(role = 'collector') {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    full_name:'Test Artist', country:'Kenya', artist_name:'Test', id_type:'passport',
    years_active:'1-3', id_number:'test', music_links:'https://example.test/sample',
    identity_consent:'yes', authority:'yes'
  })) form.set(key, value);
  for (const key of ['selfie', 'id_document']) form.set(key,
    new File([Uint8Array.from([255,216,255,224])], 'photo.jpg', { type:'image/jpeg' }));
  return { locals: { user:{id:'person'}, profile:{role, kyc_status:'unverified'}, supabase:db },
    form, request:{ formData: async () => form } };
}
beforeEach(() => {
  saved.length = uploaded.length = removed.length = 0;
  db.auth = { getUser: async () => ({data:{user:{id:'person',email_confirmed_at:'2026-01-01'}}}) };
  db.storage = { from: () => ({
    upload: async path => { uploaded.push(path); return {error:db.failAt === uploaded.length}; },
    remove: async paths => { removed.push(...paths); return {}; }
  }) };
  db.failAt = 0;
  db.from = table => ({
    select(){ return this; }, eq(){ return this; }, in(){ return this; }, limit(){ return this; },
    async maybeSingle(){ return {data:this.result ?? null}; },
    async insert(values){ saved.push({table,values}); return {error: db.failAt === 3}; },
    update(values){ saved.push({table,values}); this.result = { user_id:'person' }; return this; }
  });
});
it.each(['collector','creator'])('submits KYC once without mirroring documents to profiles for %s', async role => {
  expect(await actions.submitCreator(context(role))).toEqual({ creatorSubmitted:true });
  expect(uploaded).toHaveLength(2);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({table:'kyc_submissions',values:{request_type:'creator_account',status:'pending',notice_version:'creator-kyc-2026-12-20'}});
});
it.each(['authority','identity_consent','pending','approved','unconfirmed'])('blocks %s before uploading anything', async scenario => {
  const ctx=context();
  ctx.form.delete(scenario);
  if (scenario === 'pending' || scenario === 'approved') ctx.locals.profile.kyc_status=scenario;
  if (scenario === 'unconfirmed') db.auth.getUser=async()=>({data:{user:{id:'person'}}});
  expect((await actions.submitCreator(ctx)).status).toBeGreaterThanOrEqual(400);
  expect(uploaded).toHaveLength(0);
});
it.each([1,2,3])('cleans up stored photos on failure at stage %i', async stage => {
  db.failAt=stage;
  expect((await actions.submitCreator(context())).status).toBe(500);
  expect(removed).toEqual(uploaded.slice(0,stage-1));
});
it('requires review confirmation and an admin before issuing a single decision', async () => {
  const ctx=context();
  ctx.form.set('id','00000000-0000-4000-8000-000000000001');
  expect((await review.approve(ctx)).status).toBe(403);
  ctx.locals.profile={is_admin:true,id:'reviewer'};
  ctx.locals.user={id:'reviewer'};
  expect((await review.approve(ctx)).status).toBe(400);
  ctx.form.set('verified','yes');
  expect(await review.approve(ctx)).toEqual({reviewed:'approved'});
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({table:'kyc_submissions',values:{status:'approved',reviewer_id:'reviewer'}});
});
