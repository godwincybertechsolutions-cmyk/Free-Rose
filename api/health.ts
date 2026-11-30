import { getSupabaseAdmin } from './_lib/supabaseAdmin';

export default async function handler(req: any, res: any) {
  const supabaseAdmin = getSupabaseAdmin();
  let supabaseConnected = false;

  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from('profiles').select('id').limit(1);
    supabaseConnected = !error;
  }

  res.status(200).json({
    status: 'ok',
    brand: 'Free Rose | Luxury Screen Print Apparel',
    supabaseConfigured: Boolean(supabaseAdmin),
    supabaseConnected,
    timestamp: new Date().toISOString(),
  });
}
