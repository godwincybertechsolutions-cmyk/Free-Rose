import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ALLOWED_ARTWORK_MIME_TYPES,
  MAX_ARTWORK_FILE_BYTES,
  calculateCustomApparelPrice,
  validateCustomApparelConfig,
} from '../lib/customApparelPricing';
import type {
  CustomCommissionRecord,
  CustomScreenPrintConfig,
} from '../types/brand';

const ARTWORK_BUCKET = 'custom-artworks';

export interface UploadedArtworkResult {
  storagePath: string;
  publicUrl: string;
  fileName: string;
}

/**
 * Validates an artwork file before preview or upload.
 */
export function validateArtworkFile(file: File): string | null {
  if (!ALLOWED_ARTWORK_MIME_TYPES.includes(file.type as (typeof ALLOWED_ARTWORK_MIME_TYPES)[number])) {
    return 'Unsupported file type. Please upload PNG, JPG, WebP, or GIF.';
  }
  if (file.size > MAX_ARTWORK_FILE_BYTES) {
    return 'Artwork exceeds 5 MB. Please compress or choose a smaller file.';
  }
  return null;
}

/**
 * Uploads custom artwork to Supabase Storage under the authenticated user's folder.
 */
export async function uploadCustomArtwork(
  file: File,
  userId: string
): Promise<UploadedArtworkResult> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured yet.');
  }

  const validationError = validateArtworkFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${userId}/${Date.now()}-${sanitizedName}`;

  const { error: uploadError } = await supabase.storage
    .from(ARTWORK_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(`Artwork upload failed: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from(ARTWORK_BUCKET).getPublicUrl(storagePath);

  return {
    storagePath,
    publicUrl: data.publicUrl,
    fileName: file.name,
  };
}

/**
 * Converts a base64 Data URL (created while guest) into a File object so it can be uploaded once authenticated.
 */
export async function dataUrlToFile(dataUrl: string, fileName: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName || 'custom-artwork.png', {
    type: blob.type || 'image/png',
  });
}

/**
 * Saves or updates a custom apparel commission in Supabase.
 * Attempts `/api/custom-commissions` first (server-side validation) and falls back to RLS-protected Supabase client in Vite dev.
 */
export async function saveCustomCommission(
  config: CustomScreenPrintConfig,
  userId: string,
  status: 'draft' | 'in_bag' = 'draft'
): Promise<CustomCommissionRecord> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add your Supabase URL and Anon Key first.');
  }

  const validation = validateCustomApparelConfig(config);
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  let nextConfig = { ...config };
  if (!nextConfig.artworkPublicUrl && nextConfig.customArtworkDataUrl) {
    const file = await dataUrlToFile(
      nextConfig.customArtworkDataUrl,
      nextConfig.customArtworkName || 'custom-artwork.png'
    );
    const uploaded = await uploadCustomArtwork(file, userId);
    nextConfig = {
      ...nextConfig,
      artworkStoragePath: uploaded.storagePath,
      artworkPublicUrl: uploaded.publicUrl,
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (accessToken) {
    try {
      const apiRes = await fetch('/api/custom-commissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ ...nextConfig, status }),
      });

      const contentType = apiRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await apiRes.json();
        if (!apiRes.ok) {
          throw new Error(json.error || 'Failed to save custom commission.');
        }
        return json.commission as CustomCommissionRecord;
      }
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const pricing = calculateCustomApparelPrice(nextConfig);
  const payload = {
    user_id: userId,
    garment_type: nextConfig.garmentType,
    garment_color: nextConfig.garmentColor,
    placement: nextConfig.placement,
    ink_finish: nextConfig.inkFinish,
    size: nextConfig.size,
    gender: nextConfig.gender,
    custom_artwork_name: nextConfig.customArtworkName || '',
    artwork_storage_path: nextConfig.artworkStoragePath || null,
    artwork_public_url: nextConfig.artworkPublicUrl || null,
    custom_dedication_text: nextConfig.customDedicationText.trim(),
    atelier_notes: (nextConfig.atelierNotes || '').trim(),
    quantity: pricing.quantity,
    unit_price: pricing.unitPrice,
    total_price: pricing.totalPrice,
    status,
  };

  const query = nextConfig.commissionId
    ? supabase
        .from('custom_commissions')
        .update(payload)
        .eq('id', nextConfig.commissionId)
        .eq('user_id', userId)
        .select()
        .single()
    : supabase.from('custom_commissions').insert(payload).select().single();

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message || 'Unable to save custom commission.');
  }

  return data as CustomCommissionRecord;
}

export async function listUserCommissions(userId: string): Promise<CustomCommissionRecord[]> {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase
    .from('custom_commissions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as CustomCommissionRecord[];
}

export async function deleteDraftCommission(commissionId: string, userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;

  const { error } = await supabase
    .from('custom_commissions')
    .delete()
    .eq('id', commissionId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
