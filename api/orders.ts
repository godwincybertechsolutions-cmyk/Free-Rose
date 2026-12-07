import { getSupabaseAdmin, verifyBearerUser } from './_lib/supabaseAdmin';
import {
  createPersistedOrder,
  OrderValidationError,
  type CheckoutOrderBody,
} from './_lib/orderHelper';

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

  try {
    const body = req.body as CheckoutOrderBody;
    const { order } = await createPersistedOrder({
      admin,
      userId: user.id,
      body,
      status: 'pending_confirmation',
      paymentProvider: null,
      paymentStatus: 'unpaid',
      paymentCurrency: 'USD',
    });

    return res.status(201).json({ order });
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    const message = err instanceof Error ? err.message : 'Unable to create order.';
    return res.status(500).json({ error: message });
  }
}
