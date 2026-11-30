import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ALLOWED_ARTWORK_MIME_TYPES,
  MAX_ARTWORK_FILE_BYTES,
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

  const { data: signedUrlData, error: signedUrlError } = await supabase.storage
    .from(ARTWORK_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);

  if (signedUrlError || !signedUrlData) {
    await supabase.storage.from(ARTWORK_BUCKET).remove([storagePath]);
    throw new Error(`Artwork preview could not be created: ${signedUrlError?.message || 'Unknown error'}`);
  }

  return {
    storagePath,
    publicUrl: signedUrlData.signedUrl,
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
  if (!accessToken) {
    throw new Error('Sign in again before saving your custom design.');
  }

  const apiRes = await fetch('/api/custom-commissions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ ...nextConfig, status }),
  });

  const contentType = apiRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('The custom design service is unavailable right now. Please try again later.');
  }

  const json = await apiRes.json();
  if (!apiRes.ok) {
    throw new Error(json.error || 'Failed to save custom commission.');
  }
  return json.commission as CustomCommissionRecord;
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
  const commissions = (data ?? []) as CustomCommissionRecord[];
  return Promise.all(
    commissions.map(async (commission) => {
      if (!commission.artwork_storage_path) return commission;

      const { data: signedUrlData } = await supabase.storage
        .from(ARTWORK_BUCKET)
        .createSignedUrl(commission.artwork_storage_path, 60 * 60);

      return {
        ...commission,
        artwork_public_url: signedUrlData?.signedUrl ?? null,
      };
    })
  );
}

export async function deleteDraftCommission(commissionId: string): Promise<void> {
  if (!isSupabaseConfigured) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Sign in again before deleting your custom design.');
  }

  const response = await fetch('/api/custom-commissions', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ commissionId }),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('The custom design service is unavailable right now. Please try again later.');
  }

  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error || 'Unable to delete custom design.');
  }
}
