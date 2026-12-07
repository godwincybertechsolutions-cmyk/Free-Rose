import crypto from 'crypto';
import { getSupabaseAdmin } from '../../_lib/supabaseAdmin';
import {
  applyDarajaCallbackResult,
  type DarajaStkCallbackPayload,
} from '../../_lib/daraja';

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedSecret = process.env.DARAJA_CALLBACK_SECRET;
  if (expectedSecret) {
    const providedToken = typeof req.query?.token === 'string' ? req.query.token : '';
    if (!providedToken || !safeSecretEqual(providedToken, expectedSecret)) {
      return res.status(403).json({ error: 'Invalid Daraja callback token.' });
    }
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Server Supabase configuration is missing.' });
  }

  const stkCallback = req.body?.Body?.stkCallback as DarajaStkCallbackPayload | undefined;
  if (!stkCallback?.CheckoutRequestID) {
    return res.status(400).json({ error: 'Invalid Daraja STK callback payload.' });
  }

  try {
    await applyDarajaCallbackResult(admin, stkCallback);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    console.error('[Free Rose] Daraja callback error:', err);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }
}
