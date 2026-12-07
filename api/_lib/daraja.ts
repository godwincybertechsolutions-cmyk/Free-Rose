import type { SupabaseClient } from '@supabase/supabase-js';

export interface DarajaConfig {
  env: 'sandbox' | 'production';
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
  shortCode: string;
  passkey: string;
  transactionType: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline';
  partyB: string;
  callbackUrl?: string;
  callbackSecret?: string;
  usdToKesRate: number;
}

export function getUsdToKesRate(): number {
  const raw = Number(process.env.USD_TO_KES_RATE);
  return Number.isFinite(raw) && raw > 0 ? raw : 129;
}

export function convertUsdToKes(usdAmount: number, rate = getUsdToKesRate()): number {
  return Math.max(1, Math.round(usdAmount * rate));
}

export function getDarajaConfig(): DarajaConfig | null {
  const consumerKey = process.env.DARAJA_CONSUMER_KEY || '';
  const consumerSecret = process.env.DARAJA_CONSUMER_SECRET || '';
  const shortCode = process.env.DARAJA_SHORTCODE || '';
  const passkey = process.env.DARAJA_PASSKEY || '';

  if (!consumerKey || !consumerSecret || !shortCode || !passkey) {
    return null;
  }

  const env = process.env.DARAJA_ENV === 'production' ? 'production' : 'sandbox';
  const baseUrl =
    env === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
  const transactionType =
    process.env.DARAJA_TRANSACTION_TYPE === 'CustomerBuyGoodsOnline'
      ? 'CustomerBuyGoodsOnline'
      : 'CustomerPayBillOnline';

  return {
    env,
    baseUrl,
    consumerKey,
    consumerSecret,
    shortCode,
    passkey,
    transactionType,
    partyB: process.env.DARAJA_PARTY_B || shortCode,
    callbackUrl: process.env.DARAJA_CALLBACK_URL || undefined,
    callbackSecret: process.env.DARAJA_CALLBACK_SECRET || undefined,
    usdToKesRate: getUsdToKesRate(),
  };
}

export function isDarajaConfigured(): boolean {
  return Boolean(getDarajaConfig());
}

/**
 * Normalizes Kenyan phone numbers into Daraja's required 2547XXXXXXXX / 2541XXXXXXXX format.
 */
export function normalizeKenyanPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '').replace(/^\+/, '');
  let normalized = cleaned;
  if (/^0[17]\d{8}$/.test(cleaned)) {
    normalized = `254${cleaned.slice(1)}`;
  } else if (/^[17]\d{8}$/.test(cleaned)) {
    normalized = `254${cleaned}`;
  }

  if (!/^254[17]\d{8}$/.test(normalized)) {
    throw new Error(
      'Enter a valid Safaricom M-Pesa phone number (e.g. 0712345678 or +254712345678).'
    );
  }
  return normalized;
}

/**
 * Generates Daraja timestamp (YYYYMMDDHHmmss) in East Africa Time (UTC+3).
 */
export function getDarajaTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || '00';

  return `${get('year')}${get('month')}${get('day')}${get('hour')}${get('minute')}${get('second')}`;
}

export function generateDarajaPassword(
  shortCode: string,
  passkey: string,
  timestamp: string
): string {
  return Buffer.from(`${shortCode}${passkey}${timestamp}`).toString('base64');
}

export async function getDarajaAccessToken(config: DarajaConfig): Promise<string> {
  const credentials = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`
  ).toString('base64');

  const response = await fetch(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${credentials}`,
      },
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.access_token) {
    throw new Error(
      data?.errorMessage || data?.error_description || 'Failed to authenticate with Daraja API.'
    );
  }
  return data.access_token as string;
}

export interface StkPushResponse {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
}

export async function initiateDarajaStkPush(
  config: DarajaConfig,
  params: {
    amountKes: number;
    phoneNumber: string;
    callbackUrl: string;
    accountReference: string;
    transactionDesc: string;
  }
): Promise<StkPushResponse> {
  const accessToken = await getDarajaAccessToken(config);
  const timestamp = getDarajaTimestamp();
  const password = generateDarajaPassword(config.shortCode, config.passkey, timestamp);

  const response = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: config.transactionType,
      Amount: Math.max(1, Math.round(params.amountKes)),
      PartyA: params.phoneNumber,
      PartyB: config.partyB,
      PhoneNumber: params.phoneNumber,
      CallBackURL: params.callbackUrl,
      AccountReference: params.accountReference.slice(0, 12),
      TransactionDesc: params.transactionDesc.slice(0, 13),
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ResponseCode !== '0') {
    throw new Error(
      data?.errorMessage ||
        data?.ResponseDescription ||
        'Safaricom M-Pesa STK Push request was rejected.'
    );
  }
  return data as StkPushResponse;
}

export interface StkQueryResponse {
  ResponseCode: string;
  ResponseDescription: string;
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResultCode?: string;
  ResultDesc?: string;
  errorCode?: string;
  errorMessage?: string;
}

export async function queryDarajaStkStatus(
  config: DarajaConfig,
  checkoutRequestId: string
): Promise<StkQueryResponse> {
  const accessToken = await getDarajaAccessToken(config);
  const timestamp = getDarajaTimestamp();
  const password = generateDarajaPassword(config.shortCode, config.passkey, timestamp);

  const response = await fetch(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });

  const data = await response.json().catch(() => ({}));
  return data as StkQueryResponse;
}

export interface DarajaStkCallbackPayload {
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
  ResultCode?: number | string;
  ResultDesc?: string;
  CallbackMetadata?: {
    Item?: Array<{ Name: string; Value?: string | number }>;
  };
}

export async function applyDarajaCallbackResult(
  admin: SupabaseClient,
  stkCallback: DarajaStkCallbackPayload
): Promise<{ status: 'paid' | 'failed' | 'ignored'; receiptNumber?: string }> {
  const checkoutRequestId = stkCallback.CheckoutRequestID;
  if (!checkoutRequestId) {
    return { status: 'ignored' };
  }

  const { data: tx } = await admin
    .from('payment_transactions')
    .select('id, order_id, status, amount')
    .eq('provider', 'daraja')
    .eq('provider_reference', checkoutRequestId)
    .maybeSingle();

  if (!tx) {
    return { status: 'ignored' };
  }
  if (tx.status === 'paid') {
    return { status: 'paid' };
  }

  const resultCode = Number(stkCallback.ResultCode);
  const items = stkCallback.CallbackMetadata?.Item ?? [];
  const getMetaValue = (name: string) =>
    items.find((entry) => entry.Name === name)?.Value;

  if (resultCode === 0) {
    const receipt = String(getMetaValue('MpesaReceiptNumber') || checkoutRequestId);
    const paidAmount = Number(getMetaValue('Amount') ?? tx.amount);
    const paidAt = new Date().toISOString();

    // Reject underpayments if metadata reports a lower amount
    if (Number.isFinite(paidAmount) && paidAmount < Number(tx.amount)) {
      await admin
        .from('payment_transactions')
        .update({
          status: 'failed',
          failure_reason: `Amount mismatch: paid ${paidAmount} KES, expected ${tx.amount} KES`,
          raw_metadata: stkCallback,
        })
        .eq('id', tx.id);

      await admin
        .from('orders')
        .update({ payment_status: 'failed', status: 'cancelled' })
        .eq('id', tx.order_id);

      return { status: 'failed' };
    }

    await admin
      .from('payment_transactions')
      .update({
        status: 'paid',
        provider_receipt: receipt,
        raw_metadata: stkCallback,
      })
      .eq('id', tx.id);

    await admin
      .from('orders')
      .update({
        status: 'confirmed',
        payment_status: 'paid',
        payment_provider: 'daraja',
        payment_reference: receipt,
        paid_at: paidAt,
      })
      .eq('id', tx.order_id);

    return { status: 'paid', receiptNumber: receipt };
  }

  const failureDesc = stkCallback.ResultDesc || 'M-Pesa payment was not completed.';
  await admin
    .from('payment_transactions')
    .update({
      status: 'failed',
      failure_reason: failureDesc,
      raw_metadata: stkCallback,
    })
    .eq('id', tx.id);

  await admin
    .from('orders')
    .update({
      payment_status: 'failed',
      status: 'cancelled',
    })
    .eq('id', tx.order_id)
    .neq('payment_status', 'paid');

  return { status: 'failed' };
}
