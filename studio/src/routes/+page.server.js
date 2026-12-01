import { redirect } from '@sveltejs/kit';

export async function load({ locals }) {
  if (locals.session) {
    const role = locals.profile?.role;
    throw redirect(303, role === 'creator' ? '/studio' : '/exchange');
  }
  return {};
}
