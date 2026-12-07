import { getSupabaseAdmin, verifyBearerUser } from '../../_lib/supabaseAdmin';
import {
  createPersistedOrder,
  getRequestOrigin,
  OrderValidationError,
  type CheckoutOrderBody,
} from '../../_lib/orderHelper';
import { getStripeClient } from '../../_lib/stripe';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerUser(req.headers?.authorization);
  if (!user) {
    return res.status(401).json({ error: 'You must be signed in to complete a purchase.' });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Server Supabase configuration is missing.' });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return res.status(503).json({
      error: 'Stripe payment gateway is not configured on the server (missing STRIPE_SECRET_KEY).',
    });
  }

  try {
    const body = req.body as CheckoutOrderBody;
    const { order, verifiedItems, subtotal } = await createPersistedOrder({
      admin,
      userId: user.id,
      body,
      status: 'pending_payment',
      paymentProvider: 'stripe',
      paymentStatus: 'pending',
      paymentCurrency: 'USD',
    });

    const origin = getRequestOrigin(req);

    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: order.id,
        customer_email: body.customerEmail.trim(),
        line_items: verifiedItems.map((entry) => ({
          price_data: {
            currency: 'usd',
            unit_amount: Math.round(entry.unitPrice * 100),
            product_data: {
              name: entry.productName,
              description: `${entry.collectionName} · Size ${entry.item.size} · ${entry.item.gender.toUpperCase()}`,
            },
          },
          quantity: entry.qty,
        })),
        metadata: {
          order_id: order.id,
          order_number: order.order_number,
          user_id: user.id,
        },
        success_url: `${origin}/account?payment=success&provider=stripe&order=${encodeURIComponent(order.order_number)}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/collections?payment=cancelled&order=${encodeURIComponent(order.order_number)}`,
      });

      const { error: txError } = await admin.from('payment_transactions').insert({
        order_id: order.id,
        user_id: user.id,
        provider: 'stripe',
        status: 'pending',
        currency: 'USD',
        amount: subtotal,
        usd_amount: subtotal,
        provider_reference: session.id,
        raw_metadata: {
          checkout_url: session.url,
          order_number: order.order_number,
        },
      });

      if (txError) {
        console.warn('[Free Rose] Could not record Stripe payment transaction:', txError.message);
      }

      await admin
        .from('orders')
        .update({ payment_reference: session.id })
        .eq('id', order.id);

      return res.status(200).json({
        url: session.url,
        sessionId: session.id,
        order,
      });
    } catch (stripeError) {
      await admin
        .from('orders')
        .update({ status: 'cancelled', payment_status: 'failed' })
        .eq('id', order.id);
      throw stripeError;
    }
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    const message = err instanceof Error ? err.message : 'Unable to start Stripe checkout.';
    return res.status(500).json({ error: message });
  }
}
