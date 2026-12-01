import { fail, redirect } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { validateKycFields, validateKycImage, parseLinks, safeFileExt, ID_TYPES, YEARS_ACTIVE } from '#lib/server/kyc.js';

const profileName = (value) => String(value ?? '').trim();

export async function load({ locals, url }) {
  if (!locals.user) throw redirect(303, `/auth/login?next=${encodeURIComponent(url.pathname + url.search)}`);

  const { data: creatorRequest } = await locals.supabase
    .from('kyc_submissions')
    .select('id, status, reject_reason, submitted_at, reviewed_at')
    .eq('user_id', locals.user.id)
    .eq('request_type', 'creator_account')
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return {
    profile: locals.profile ?? {},
    user: { email: locals.user.email },
    creatorRequest: creatorRequest ?? null,
    idTypes: ID_TYPES,
    yearsActive: YEARS_ACTIVE,
  };
}

export const actions = {
  saveProfile: async ({ request, locals }) => {
    if (!locals.user) return fail(401, { profileError: 'Sign in to update your profile.' });
    const form = await request.formData();
    const display_name = profileName(form.get('display_name'));
    const bio = profileName(form.get('bio'));
    const location = profileName(form.get('location'));
    if (display_name.length < 2 || display_name.length > 80) return fail(400, { profileError: 'Name must be between 2 and 80 characters.' });
    if (bio.length > 600) return fail(400, { profileError: 'Bio must be 600 characters or fewer.' });
    if (location.length > 100) return fail(400, { profileError: 'Location must be 100 characters or fewer.' });

    const social = parseLinks(form.get('social_links'), { label: 'Social links' });
    if (social.error) return fail(400, { profileError: social.error });
    const music = parseLinks(form.get('music_links'), { label: 'Music links' });
    if (music.error) return fail(400, { profileError: music.error });

    const { error } = await locals.supabase.from('profiles').update({
      display_name,
      bio: bio || null,
      location: location || null,
      social_links: social.links,
      music_links: music.links,
    }).eq('id', locals.user.id);
    if (error) return fail(500, { profileError: 'Could not save your profile. Please try again.' });
    return { profileSaved: true };
  },

  submitCreator: async ({ request, locals }) => {
    if (!locals.user) return fail(401, { creatorError: 'Sign in to request Creator access.' });
    if (locals.profile?.role === 'creator') return fail(400, { creatorError: 'Your account already has Creator access.' });

    const { data: existingRequest, error: requestLookupError } = await locals.supabase
      .from('kyc_submissions')
      .select('id')
      .eq('user_id', locals.user.id)
      .eq('request_type', 'creator_account')
      .in('status', ['pending', 'approved'])
      .limit(1)
      .maybeSingle();
    if (requestLookupError) return fail(500, { creatorError: 'Could not check your application status. Please try again.' });
    if (existingRequest) return fail(409, { creatorError: 'A Creator application is already under review or approved.' });

    const form = await request.formData();
    const full_name = profileName(form.get('full_name'));
    const country = profileName(form.get('country'));
    const id_type = form.get('id_type')?.toString();
    const id_number = profileName(form.get('id_number'));
    const artist_name = profileName(form.get('artist_name'));
    const years_active = form.get('years_active')?.toString();
    const idDoc = form.get('id_document');
    const selfie = form.get('selfie');

    const fieldError = validateKycFields({ full_name, country, id_type, id_number, artist_name, years_active });
    if (fieldError) return fail(400, { creatorError: fieldError });
    const music = parseLinks(form.get('music_links'), { label: 'Music links' });
    if (music.error) return fail(400, { creatorError: music.error });
    if (music.links.length === 0) return fail(400, { creatorError: 'Add at least one link to your music (Spotify, Apple Music, YouTube, Audiomack, SoundCloud…).' });
    const social = parseLinks(form.get('social_links'), { label: 'Social links' });
    if (social.error) return fail(400, { creatorError: social.error });

    if (!idDoc || typeof idDoc.size !== 'number' || !selfie || typeof selfie.size !== 'number') {
      return fail(400, { creatorError: 'Upload a photo of your ID and a selfie holding it.' });
    }
    const idImgError = validateKycImage(idDoc, 'ID photo');
    if (idImgError) return fail(400, { creatorError: idImgError });
    const selfieImgError = validateKycImage(selfie, 'Selfie');
    if (selfieImgError) return fail(400, { creatorError: selfieImgError });
    if (idDoc.size + selfie.size > 5 * 1024 * 1024) return fail(400, { creatorError: 'Photos are too large — keep both under 5MB combined.' });

    const admin = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const basePath = `${locals.user.id}/${Date.now()}`;
    const id_document_path = `${basePath}/id.${safeFileExt(idDoc.name)}`;
    const { error: idUploadError } = await admin.storage.from('kyc-documents').upload(id_document_path, idDoc, { contentType: idDoc.type, upsert: true });
    if (idUploadError) return fail(500, { creatorError: 'ID document upload failed. Please try again.' });

    const selfie_path = `${basePath}/selfie.${safeFileExt(selfie.name)}`;
    const { error: selfieUploadError } = await admin.storage.from('kyc-documents').upload(selfie_path, selfie, { contentType: selfie.type, upsert: true });
    if (selfieUploadError) return fail(500, { creatorError: 'Selfie upload failed. Please try again.' });

    const now = new Date().toISOString();
    const { error: insertError } = await admin.from('kyc_submissions').insert({
      user_id: locals.user.id,
      request_type: 'creator_account',
      full_name,
      country,
      id_type,
      id_number,
      artist_name,
      years_active,
      music_links: music.links,
      social_links: social.links,
      id_document_path,
      selfie_path,
      status: 'pending',
      submitted_at: now,
    });
    if (insertError) return fail(500, { creatorError: 'Could not submit your application. Please try again.' });

    const { error: profileError } = await admin.from('profiles').update({
      kyc_status: 'pending',
      kyc_full_name: full_name,
      kyc_country: country,
      kyc_id_type: id_type,
      kyc_id_number: id_number,
      kyc_id_document_path: id_document_path,
      kyc_selfie_path: selfie_path,
      kyc_submitted_at: now,
      kyc_reject_reason: null,
      social_links: social.links,
      music_links: music.links,
    }).eq('id', locals.user.id);
    if (profileError) return fail(500, { creatorError: 'Application submitted, but your profile could not be updated. Contact Noizes support.' });

    return { creatorSubmitted: true };
  }
};
