import { getSupabaseAdmin, verifyBearerUser } from '../../_lib/supabaseAdmin';
import {
  createPersistedOrder,
  getRequestOrigin,
  OrderValidationError,
  validateCheckoutItems,
  type CheckoutOrderBody,
} from '../../_lib/orderHelper';
import {
  convertUsdToKes,
  getDarajaConfig,
  initiateDarajaStkPush,
  normalizeKenyanPhone,
} from '../../_lib/daraja';

interface DarajaCheckoutBody extends CheckoutOrderBody {
  phoneNumber?: string;
}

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

  const darajaConfig = getDarajaConfig();
  if (!darajaConfig) {
    return res.status(503).json({
      error:
        'Safaricom Daraja M-Pesa is not configured on the server (missing DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET, DARAJA_SHORTCODE, or DARAJA_PASSKEY).',
    });
  }

  try {
    const body = req.body as DarajaCheckoutBody;
    const rawPhone = body.phoneNumber || body.shippingPhone || '';
    if (!rawPhone.trim()) {
      return res
        .status(400)
        .json({ error: 'An M-Pesa phone number is required for Daraja STK Push.' });
    }

    let normalizedPhone: string;
    try {
      normalizedPhone = normalizeKenyanPhone(rawPhone);
    } catch (phoneErr) {
      return res.status(400).json({
        error: phoneErr instanceof Error ? phoneErr.message : 'Invalid M-Pesa phone number.',
      });
    }

    const { subtotal } = validateCheckoutItems(body);
    const kesAmount = convertUsdToKes(subtotal, darajaConfig.usdToKesRate);

    const { order } = await createPersistedOrder({
      admin,
      userId: user.id,
      body: {
        ...body,
        shippingPhone: normalizedPhone,
      },
      status: 'pending_payment',
      paymentProvider: 'daraja',
      paymentStatus: 'pending',
      paymentCurrency: 'KES',
      paymentAmount: kesAmount,
    });

    const origin = getRequestOrigin(req);
    const baseCallbackUrl =
      darajaConfig.callbackUrl || `${origin}/api/payments/daraja/callback`;
    const callbackUrlObj = new URL(baseCallbackUrl);
    if (darajaConfig.callbackSecret && !callbackUrlObj.searchParams.has('token')) {
      callbackUrlObj.searchParams.set('token', darajaConfig.callbackSecret);
    }

    try {
      const stkRes = await initiateDarajaStkPush(darajaConfig, {
        amountKes: kesAmount,
        phoneNumber: normalizedPhone,
        callbackUrl: callbackUrlObj.toString(),
        accountReference: order.order_number,
        transactionDesc: 'Free Rose Order',
      });

      const { error: txError } = await admin.from('payment_transactions').insert({
        order_id: order.id,
        user_id: user.id,
        provider: 'daraja',
        status: 'pending',
        currency: 'KES',
        amount: kesAmount,
        usd_amount: subtotal,
        provider_reference: stkRes.CheckoutRequestID,
        provider_secondary_ref: stkRes.MerchantRequestID,
        phone_number: normalizedPhone,
        raw_metadata: {
          response_code: stkRes.ResponseCode,
          response_description: stkRes.ResponseDescription,
          customer_message: stkRes.CustomerMessage,
          exchange_rate: darajaConfig.usdToKesRate,
        },
      });

      if (txError) {
        console.warn('[Free Rose] Could not record Daraja payment transaction:', txError.message);
      }

      await admin
        .from('orders')
        .update({ payment_reference: stkRes.CheckoutRequestID })
        .eq('id', order.id);

      return res.status(200).json({
        order,
        checkoutRequestId: stkRes.CheckoutRequestID,
        merchantRequestId: stkRes.MerchantRequestID,
        customerMessage:
          stkRes.CustomerMessage || 'M-Pesa prompt sent to your phone. Enter your PIN to confirm.',
        kesAmount,
        exchangeRate: darajaConfig.usdToKesRate,
      });
    } catch (darajaErr) {
      await admin
        .from('orders')
        .update({ status: 'cancelled', payment_status: 'failed' })
        .eq('id', order.id);
      throw darajaErr;
    }
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    const message =
      err instanceof Error ? err.message : 'Unable to initiate Safaricom M-Pesa STK Push.';
    return res.status(502).json({ error: message });
  }
}
