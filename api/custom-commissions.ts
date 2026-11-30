import { getSupabaseAdmin, verifyBearerUser } from './_lib/supabaseAdmin';
import {
  calculateCustomApparelPrice,
  validateCustomApparelConfig,
} from '../src/lib/customApparelPricing';
import type { CustomScreenPrintConfig } from '../src/types/brand';

export default async function handler(req: any, res: any) {
  const user = await verifyBearerUser(req.headers?.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required to manage custom commissions.' });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Server Supabase configuration is missing.' });
  }

  if (req.method === 'GET') {
    const { data, error } = await admin
      .from('custom_commissions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.status(200).json({ commissions: data ?? [] });
  }

  if (req.method === 'DELETE') {
    const commissionId = typeof req.body?.commissionId === 'string' ? req.body.commissionId : '';
    if (!commissionId) {
      return res.status(400).json({ error: 'A commission ID is required.' });
    }

    const { data, error } = await admin
      .from('custom_commissions')
      .delete()
      .eq('id', commissionId)
      .eq('user_id', user.id)
      .in('status', ['draft', 'in_bag'])
      .select('id')
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    if (!data) {
      return res.status(404).json({ error: 'This custom design can no longer be deleted.' });
    }
    return res.status(200).json({ success: true });
  }

  if (req.method === 'POST') {
    const body = req.body as CustomScreenPrintConfig & { status?: 'draft' | 'in_bag' };
    const validation = validateCustomApparelConfig(body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    if (body.artworkStoragePath && !body.artworkStoragePath.startsWith(`${user.id}/`)) {
      return res.status(400).json({ error: 'Artwork must belong to your member account.' });
    }

    const pricing = calculateCustomApparelPrice(body);
    const payload = {
      user_id: user.id,
      garment_type: body.garmentType,
      garment_color: body.garmentColor,
      placement: body.placement,
      ink_finish: body.inkFinish,
      size: body.size,
      gender: body.gender,
      custom_artwork_name: body.customArtworkName || '',
      artwork_storage_path: body.artworkStoragePath || null,
      artwork_public_url: null,
      custom_dedication_text: body.customDedicationText.trim(),
      atelier_notes: (body.atelierNotes || '').trim(),
      quantity: pricing.quantity,
      unit_price: pricing.unitPrice,
      total_price: pricing.totalPrice,
      status: body.status === 'in_bag' ? 'in_bag' : 'draft',
    };

    const { data, error } = body.commissionId
      ? await admin
          .from('custom_commissions')
          .update(payload)
          .eq('id', body.commissionId)
          .eq('user_id', user.id)
          .in('status', ['draft', 'in_bag'])
          .select()
          .single()
      : await admin.from('custom_commissions').insert(payload).select().single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.status(200).json({ commission: data, pricing });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
