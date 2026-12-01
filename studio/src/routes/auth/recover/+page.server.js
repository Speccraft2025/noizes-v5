import { fail } from '@sveltejs/kit';
import { createSupabaseServerClient } from '#lib/server/supabase.js';

// Request a password-reset link. Supabase emails a recovery link that lands on
// /auth/callback, which exchanges it for a short-lived session and forwards to
// /auth/reset to set a new password.
export const actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const email = form.get('email')?.toString().trim().toLowerCase();
    if (!email) return fail(400, { error: 'Enter your email.' });

    const supabase = createSupabaseServerClient(event);
    const redirectTo = `${event.url.origin}/auth/callback?next=${encodeURIComponent('/auth/reset')}`;

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });

    // Supabase returns success for unknown addresses, which keeps account
    // existence private. Actual delivery errors are different: do not claim a
    // link was sent when the configured SMTP provider rejected the message.
    if (resetError && /rate limit|too many/i.test(resetError.message)) {
      return fail(429, { error: 'Too many attempts — wait a minute and try again.' });
    }

    if (resetError) {
      console.error('[auth/recover] Supabase Auth could not send a reset email', {
        code: resetError.code ?? null,
        status: resetError.status ?? null,
      });
      return fail(502, { error: 'We could not send the reset email right now. Please try again later.' });
    }

    return { sent: true, email };
  }
};
