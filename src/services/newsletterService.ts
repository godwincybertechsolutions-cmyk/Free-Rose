import { supabase, isSupabaseConfigured } from '../lib/supabase';

export async function subscribeToSociety(email: string, userId?: string): Promise<void> {
  if (!isSupabaseConfigured) {
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { error } = await supabase.from('newsletter_subscribers').insert({
    email: normalizedEmail,
    user_id: userId || null,
  });

  // Ignore unique violation (23505) so returning members get a warm confirmation
  if (error && error.code !== '23505') {
    throw new Error(error.message);
  }
}
