import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { saveCustomCommission } from './customApparelService';
import type { CartItem, OrderRecord } from '../types/brand';

export interface PlaceOrderInput {
  userId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  shippingPhone?: string;
  orderNotes?: string;
  items: CartItem[];
}

/**
 * Places a persisted order in Supabase for the authenticated customer.
 * Uses `/api/orders` when hosted on Vercel (authoritative server check) and falls back to RLS-protected Supabase inserts in Vite dev.
 */
export async function placeOrder(input: PlaceOrderInput): Promise<OrderRecord> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Cannot persist order.');
  }
  if (!input.items.length) {
    throw new Error('Your bag is empty.');
  }

  // Ensure any custom items have persisted commission records + uploaded artwork before checkout
  const preparedItems: CartItem[] = [];
  for (const item of input.items) {
    if (item.isCustom && item.customDetails) {
      const saved = await saveCustomCommission(
        {
          ...item.customDetails,
          quantity: item.quantity,
        },
        input.userId,
        'in_bag'
      );
      preparedItems.push({
        ...item,
        image: saved.artwork_public_url || item.image,
        customDetails: {
          ...item.customDetails,
          commissionId: saved.id,
          artworkStoragePath: saved.artwork_storage_path || item.customDetails.artworkStoragePath,
          artworkPublicUrl: saved.artwork_public_url || item.customDetails.artworkPublicUrl,
        },
      });
    } else {
      preparedItems.push(item);
    }
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Sign in again before placing your order.');
  }

  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      shippingAddress: input.shippingAddress,
      shippingPhone: input.shippingPhone,
      orderNotes: input.orderNotes,
      items: preparedItems,
    }),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Secure checkout is unavailable right now. Please try again later.');
  }

  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error || 'Checkout failed.');
  }
  return json.order as OrderRecord;
}

export async function listUserOrders(userId: string): Promise<OrderRecord[]> {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as OrderRecord[];
}
