import { error } from '@sveltejs/kit';

export async function GET({ locals }) {
  if (!locals.user?.id) return Response.json({ count: 0 });

  const { count, error: countError } = await locals.supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', locals.user.id)
    .is('read_at', null);
  if (countError) {
    console.error('[notifications] unread count refresh failed:', countError);
    throw error(500, 'Could not load unread notifications');
  }

  return Response.json({ count: count ?? 0 });
}
