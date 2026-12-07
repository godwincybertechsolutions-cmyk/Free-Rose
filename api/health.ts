import { getSupabaseAdmin } from './_lib/supabaseAdmin';
import { isStripeConfigured } from './_lib/stripe';
import { getDarajaConfig, getUsdToKesRate } from './_lib/daraja';

export default async function handler(req: any, res: any) {
  const supabaseAdmin = getSupabaseAdmin();
  let supabaseConnected = false;

  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from('profiles').select('id').limit(1);
    supabaseConnected = !error;
  }

  const darajaConfig = getDarajaConfig();

  res.status(200).json({
    status: 'ok',
    brand: 'Free Rose | Luxury Screen Print Apparel',
    supabaseConfigured: Boolean(supabaseAdmin),
    supabaseConnected,
    payments: {
      stripeConfigured: isStripeConfigured(),
      darajaConfigured: Boolean(darajaConfig),
      darajaEnv: darajaConfig?.env || null,
      usdToKesRate: getUsdToKesRate(),
    },
    timestamp: new Date().toISOString(),
  });
}
