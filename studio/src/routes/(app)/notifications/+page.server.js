import { error, redirect } from '@sveltejs/kit';

export async function load({ locals }) {
  if (!locals.user?.id) throw redirect(303, '/auth/login?redirectTo=%2Fnotifications');

  const { data, error: queryError } = await locals.supabase
    .from('notifications')
    .select('id, type, title, body, href, created_at, read_at')
    .eq('recipient_id', locals.user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (queryError) {
    console.error('[notifications] inbox load failed:', queryError);
    return { notifications: [], loadError: 'Your notifications could not be loaded. Refresh to try again.' };
  }

  return { notifications: data ?? [], loadError: null };
}

export const actions = {
  open: async ({ request, locals }) => {
    if (!locals.user?.id) throw redirect(303, '/auth/login?redirectTo=%2Fnotifications');
    const form = await request.formData();
    const id = String(form.get('notification_id') || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw error(400, 'Invalid notification');

    const { data: notification, error: lookupError } = await locals.supabase
      .from('notifications')
      .select('id, href')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw error(500, 'Could not open notification');
    if (!notification) throw redirect(303, '/notifications');

    const { error: updateError } = await locals.supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notification.id)
      .is('read_at', null);
    if (updateError) throw error(500, 'Could not mark notification as read');

    const destination = notification.href?.startsWith('/') && !notification.href.startsWith('//')
      ? notification.href
      : '/notifications';
    throw redirect(303, destination);
  },

  markAllRead: async ({ locals }) => {
    if (!locals.user?.id) throw redirect(303, '/auth/login?redirectTo=%2Fnotifications');
    const { error: updateError } = await locals.supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('recipient_id', locals.user.id)
      .is('read_at', null);
    if (updateError) throw error(500, 'Could not mark notifications as read');
    throw redirect(303, '/notifications');
  },
};
