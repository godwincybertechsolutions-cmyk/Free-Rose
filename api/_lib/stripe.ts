import Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';

export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export async function markStripeCheckoutPaid(
  admin: SupabaseClient,
  session: Stripe.Checkout.Session
): Promise<{ orderId: string | null }> {
  const orderId = session.client_reference_id || session.metadata?.order_id || null;
  const paymentRef =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id || session.id;
  const paidAt = new Date().toISOString();

  await admin
    .from('payment_transactions')
    .update({
      status: 'paid',
      provider_secondary_ref:
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id || null,
      provider_receipt: paymentRef,
      raw_metadata: {
        session_id: session.id,
        payment_status: session.payment_status,
        amount_total: session.amount_total,
        currency: session.currency,
        customer_email: session.customer_details?.email || session.customer_email || null,
      },
    })
    .eq('provider', 'stripe')
    .eq('provider_reference', session.id);

  if (orderId) {
    await admin
      .from('orders')
      .update({
        status: 'confirmed',
        payment_status: 'paid',
        payment_provider: 'stripe',
        payment_reference: paymentRef,
        payment_currency: (session.currency || 'usd').toUpperCase(),
        payment_amount:
          typeof session.amount_total === 'number' ? session.amount_total / 100 : undefined,
        paid_at: paidAt,
      })
      .eq('id', orderId);
  }

  return { orderId };
}

export async function markStripeCheckoutFailed(
  admin: SupabaseClient,
  session: Stripe.Checkout.Session,
  nextStatus: 'failed' | 'expired',
  reason: string
): Promise<void> {
  const orderId = session.client_reference_id || session.metadata?.order_id || null;

  await admin
    .from('payment_transactions')
    .update({
      status: nextStatus,
      failure_reason: reason,
      raw_metadata: {
        session_id: session.id,
        payment_status: session.payment_status,
      },
    })
    .eq('provider', 'stripe')
    .eq('provider_reference', session.id)
    .neq('status', 'paid');

  if (orderId) {
    await admin
      .from('orders')
      .update({
        payment_status: nextStatus,
        status: 'cancelled',
      })
      .eq('id', orderId)
      .neq('payment_status', 'paid');
  }
}
