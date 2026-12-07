import { getSupabaseAdmin, verifyBearerUser } from '../../_lib/supabaseAdmin';
import {
  applyDarajaCallbackResult,
  getDarajaConfig,
  queryDarajaStkStatus,
} from '../../_lib/daraja';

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

  const orderId = typeof req.query?.orderId === 'string' ? req.query.orderId.trim() : '';
  if (!orderId) {
    return res.status(400).json({ error: 'orderId query parameter is required.' });
  }

  const { data: order, error: orderError } = await admin
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (orderError || !order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const { data: tx } = await admin
    .from('payment_transactions')
    .select('*')
    .eq('order_id', order.id)
    .eq('user_id', user.id)
    .eq('provider', 'daraja')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // If payment is still pending, query Daraja STK Query API as a live reconciliation fallback
  if (order.payment_status === 'pending' && tx?.provider_reference) {
    const darajaConfig = getDarajaConfig();
    if (darajaConfig) {
      try {
        const queryResult = await queryDarajaStkStatus(darajaConfig, tx.provider_reference);
        if (
          queryResult.ResponseCode === '0' &&
          queryResult.ResultCode !== undefined &&
          queryResult.ResultCode !== null
        ) {
          await applyDarajaCallbackResult(admin, {
            MerchantRequestID: queryResult.MerchantRequestID,
            CheckoutRequestID: queryResult.CheckoutRequestID || tx.provider_reference,
            ResultCode: queryResult.ResultCode,
            ResultDesc: queryResult.ResultDesc,
          });
        }
      } catch {
        // Ignore transient Daraja STK Query errors while transaction is still in progress
      }
    }
  }

  const { data: refreshedOrder } = await admin
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', order.id)
    .eq('user_id', user.id)
    .single();

  const { data: refreshedTx } = await admin
    .from('payment_transactions')
    .select('*')
    .eq('order_id', order.id)
    .eq('user_id', user.id)
    .eq('provider', 'daraja')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const activeOrder = refreshedOrder || order;
  return res.status(200).json({
    paymentStatus: activeOrder.payment_status,
    order: activeOrder,
    failureReason: refreshedTx?.failure_reason || null,
  });
}
