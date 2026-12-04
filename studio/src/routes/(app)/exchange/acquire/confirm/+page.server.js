import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY, PAYSTACK_SECRET_KEY } from '$app/env/private';
import { verifyTransaction } from '#lib/server/paystack.js';
import { fulfillAcquisition } from '#lib/server/acquire.js';
import { fulfillResale } from '#lib/server/resale.js';

const REFERENCE_RE = /^nz_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function paymentMethodLabel(channel) {
  const labels = {
    mobile_money: 'M-Pesa',
    card: 'Card',
    bank: 'Bank transfer',
    bank_transfer: 'Bank transfer',
    ussd: 'USSD',
    qr: 'QR code',
  };
  return labels[channel] || 'Paystack';
}

function receiptDetails(intent, verified) {
  const currency = intent.currency || 'KES';
  const amount = Number(intent.amount_subunits) / 100;
  const totalPaid = Number.isFinite(amount)
    ? `${currency} ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '';
  const referenceSuffix = String(intent.reference || '').replace(/^nz_/i, '').replace(/-/g, '').slice(0, 8).toUpperCase();

  return {
    receipt_id: referenceSuffix ? `NZ-RCP-${referenceSuffix}` : '',
    transaction_ref: intent.reference || '',
    purchased_at: verified.paid_at || intent.created_at || '',
    payment_method: paymentMethodLabel(verified.channel),
    total_paid: totalPaid,
  };
}

// Paystack redirects here after checkout (?reference=nz_<uuid>). This page
// gives immediate UX via the Verify API; the webhook is the source of truth,
// so any doubt here resolves to 'pending' — the webhook will still fulfill.
export async function load({ url, locals }) {
  const reference = url.searchParams.get('reference') || url.searchParams.get('trxref') || '';
  if (!REFERENCE_RE.test(reference)) return { state: 'failed', release: null };

  const sb = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: intent } = await sb
    .from('payment_intents')
    .select('id, reference, kind, release_id, buyer_id, seller_id, offer_id, acquisition_id, amount_subunits, currency, status, created_at')
    .eq('reference', reference)
    .maybeSingle();

  // Unknown reference, or viewer isn't the buyer (also covers cookie-less
  // returns from in-app browsers): show a generic pending state, leak nothing.
  if (!intent || intent.buyer_id !== locals.user?.id) {
    return { state: 'pending', release: null };
  }

  const { data: release } = await sb
    .from('releases')
    .select('id, title, artist_name, edition_size')
    .eq('id', intent.release_id)
    .maybeSingle();

  let verified;
  try {
    verified = await verifyTransaction(PAYSTACK_SECRET_KEY, reference);
  } catch (e) {
    console.error(`[confirm] verify failed for ${reference}: ${e.message}`);
    return { state: 'pending', release };
  }

  if (verified.status === 'success') {
    // Cross-check the charge against our quote, same as the webhook.
    if (verified.amount !== intent.amount_subunits || verified.currency !== intent.currency) {
      console.error(`[confirm] amount/currency mismatch for ${reference}`);
      return { state: 'pending', release };
    }
    const receipt = receiptDetails(intent, verified);
    try {
      // Resale returns here too; custody flip is idempotent with the webhook.
      if (intent.kind === 'resale') {
        const result = await fulfillResale(sb, intent);
        if (result.stale) return { state: 'pending', release };
        return { state: 'success', release, resale: true, ...receipt };
      }
      const result = await fulfillAcquisition(sb, intent);
      if (result.soldOut) return { state: 'sold_out', release };
      // Release deleted after payment — flagged for manual refund; show the
      // generic processing state rather than a misleading "sold out".
      if (result.orphaned) return { state: 'pending', release };
      return {
        state: 'success',
        release,
        edition_number: result.acquisition.edition_number,
        ...receipt,
      };
    } catch (e) {
      console.error(`[confirm] fulfillment failed for ${reference}: ${e.message}`);
      return { state: 'pending', release }; // webhook will retry-fulfill
    }
  }

  if (verified.status === 'failed') {
    await sb.from('payment_intents').update({ status: 'failed' }).eq('reference', reference);
    return { state: 'failed', release };
  }

  // abandoned / ongoing / pending / anything else
  return { state: 'pending', release };
}
