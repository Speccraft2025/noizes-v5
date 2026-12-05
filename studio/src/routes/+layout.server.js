export async function load({ locals }) {
  let unreadNotifications = 0;
  if (locals.user?.id) {
    const { count, error } = await locals.supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', locals.user.id)
      .is('read_at', null);
    if (error) console.error('[notifications] unread count failed:', error);
    else unreadNotifications = count ?? 0;
  }

  return {
    session: locals.session,
    user: locals.user,
    profile: locals.profile,
    unreadNotifications
  };
}
