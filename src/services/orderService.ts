import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { PRODUCTS_CATALOG } from '../data/products';
import { calculateCustomApparelPrice } from '../lib/customApparelPricing';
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

  if (accessToken) {
    try {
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
      if (contentType.includes('application/json')) {
        const json = await response.json();
        if (!response.ok) {
          throw new Error(json.error || 'Checkout failed.');
        }
        return json.order as OrderRecord;
      }
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  // Direct RLS-protected Supabase fallback for local `vite dev`
  let subtotal = 0;
  const verifiedItems = preparedItems.map((item) => {
    const qty = Math.max(1, Math.min(50, Math.floor(item.quantity || 1)));
    let unitPrice = item.price;

    if (item.isCustom && item.customDetails) {
      unitPrice = calculateCustomApparelPrice({
        ...item.customDetails,
        quantity: qty,
      }).unitPrice;
    } else {
      const catalogProduct = PRODUCTS_CATALOG.find((p) => p.id === item.productId);
      if (catalogProduct) {
        unitPrice = catalogProduct.price;
      }
    }

    subtotal += unitPrice * qty;
    return { item, qty, unitPrice };
  });

  const orderNumber = `FR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .insert({
      order_number: orderNumber,
      user_id: input.userId,
      customer_name: input.customerName.trim(),
      customer_email: input.customerEmail.trim(),
      shipping_address: input.shippingAddress.trim(),
      shipping_phone: input.shippingPhone?.trim() || null,
      order_notes: input.orderNotes?.trim() || null,
      subtotal,
      shipping_fee: 0,
      total_amount: subtotal,
      status: 'pending_confirmation',
    })
    .select()
    .single();

  if (orderError || !order) {
    throw new Error(orderError?.message || 'Unable to create order.');
  }

  const orderItemsPayload = verifiedItems.map(({ item, qty, unitPrice }) => ({
    order_id: order.id,
    user_id: input.userId,
    product_id: item.productId,
    product_name: item.productName,
    collection_name: item.collectionName,
    category_name: item.categoryName,
    gender: item.gender,
    size: item.size,
    quantity: qty,
    unit_price: unitPrice,
    ink_finish: item.inkFinish || null,
    gift_card_message: item.giftCardMessage || null,
    is_custom: Boolean(item.isCustom),
    custom_commission_id: item.customDetails?.commissionId || null,
    custom_details: item.customDetails
      ? {
          ...item.customDetails,
          // Never bloat order_items JSON with base64 when Storage URL exists
          customArtworkDataUrl: item.customDetails.artworkPublicUrl
            ? undefined
            : item.customDetails.customArtworkDataUrl,
        }
      : null,
  }));

  const { error: itemsError } = await supabase.from('order_items').insert(orderItemsPayload);
  if (itemsError) {
    throw new Error(itemsError.message);
  }

  const commissionIds = verifiedItems
    .map((v) => v.item.customDetails?.commissionId)
    .filter((id): id is string => Boolean(id));

  if (commissionIds.length > 0) {
    await supabase
      .from('custom_commissions')
      .update({ status: 'submitted' })
      .in('id', commissionIds)
      .eq('user_id', input.userId);
  }

  return order as OrderRecord;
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
