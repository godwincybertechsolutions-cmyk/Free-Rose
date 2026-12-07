import { getSupabaseAdmin, verifyBearerUser } from '../../_lib/supabaseAdmin';
import { getStripeClient, markStripeCheckoutPaid } from '../../_lib/stripe';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerUser(req.headers?.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Server Supabase configuration is missing.' });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return res.status(503).json({ error: 'Stripe is not configured on the server.' });
  }

  const sessionId =
    typeof req.query?.session_id === 'string' ? req.query.session_id.trim() : '';
  if (!sessionId) {
    return res.status(400).json({ error: 'session_id query parameter is required.' });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const ownerId = session.metadata?.user_id;
    if (ownerId && ownerId !== user.id) {
      return res.status(403).json({ error: 'This checkout session belongs to another account.' });
    }

    const orderId = session.client_reference_id || session.metadata?.order_id;
    if (!orderId) {
      return res.status(404).json({ error: 'Order reference not found on Stripe session.' });
    }

    if (session.payment_status === 'paid') {
      await markStripeCheckoutPaid(admin, session);
    }

    const { data: order, error } = await admin
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .eq('user_id', user.id)
      .single();

    if (error || !order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    return res.status(200).json({
      paid: order.payment_status === 'paid',
      order,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to verify Stripe payment.';
    return res.status(500).json({ error: message });
  }
}
