import { getSupabaseAdmin, verifyBearerUser } from './_lib/supabaseAdmin';
import { PRODUCTS_CATALOG } from '../src/data/products';
import {
  calculateCustomApparelPrice,
  validateCustomApparelConfig,
} from '../src/lib/customApparelPricing';
import type { CartItem, CustomCommissionRecord, CustomScreenPrintConfig } from '../src/types/brand';

interface CreateOrderBody {
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  shippingPhone?: string;
  orderNotes?: string;
  items: CartItem[];
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerUser(req.headers?.authorization);
  if (!user) {
    return res.status(401).json({ error: 'You must be signed in to complete a purchase.' });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Server Supabase configuration is missing.' });
  }

  const body = req.body as CreateOrderBody;
  if (!body?.items?.length) {
    return res.status(400).json({ error: 'Your bag is empty.' });
  }
  if (!body.customerName?.trim() || !body.customerEmail?.trim() || !body.shippingAddress?.trim()) {
    return res.status(400).json({ error: 'Customer name, email, and shipping address are required.' });
  }

  const quantityByVariant = new Map<string, number>();
  for (const item of body.items) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
      return res.status(400).json({ error: 'Each item quantity must be a whole number between 1 and 50.' });
    }
    const variantKey = `${item.productId}:${item.size}:${item.gender}`;
    const aggregateQuantity = (quantityByVariant.get(variantKey) ?? 0) + item.quantity;
    if (aggregateQuantity > 50) {
      return res.status(400).json({ error: 'The combined quantity for each product variant cannot exceed 50.' });
    }
    quantityByVariant.set(variantKey, aggregateQuantity);

    if (item.isCustom) {
      if (!item.customDetails?.commissionId) {
        return res.status(400).json({ error: 'Save your custom design before placing the order.' });
      }
      const validation = validateCustomApparelConfig(item.customDetails);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.errors.join(' ') });
      }
      if (
        item.customDetails.artworkStoragePath &&
        !item.customDetails.artworkStoragePath.startsWith(`${user.id}/`)
      ) {
        return res.status(400).json({ error: 'Artwork must belong to your member account.' });
      }
    }
  }

  const requestedCommissionIds = body.items
    .filter((item) => item.isCustom)
    .map((item) => item.customDetails?.commissionId)
    .filter((id): id is string => Boolean(id));
  const commissionIds = [...new Set(requestedCommissionIds)];
  if (commissionIds.length !== requestedCommissionIds.length) {
    return res.status(400).json({ error: 'Each saved custom design can only be used once per order.' });
  }
  let ownedCommissions: CustomCommissionRecord[] = [];
  if (commissionIds.length > 0) {
    const { data, error: commissionError } = await admin
      .from('custom_commissions')
      .select('id, garment_type, garment_color, placement, ink_finish, size, gender, custom_artwork_name, artwork_storage_path, custom_dedication_text, atelier_notes, quantity, status')
      .eq('user_id', user.id)
      .in('id', commissionIds);
    if (commissionError || data?.length !== commissionIds.length) {
      return res.status(400).json({ error: 'One or more custom designs are not available to this account.' });
    }
    ownedCommissions = (data ?? []) as CustomCommissionRecord[];
  }
  const commissionsById = new Map(ownedCommissions.map((commission) => [commission.id, commission]));

  // Recompute prices from the owner's saved commission and catalog, never client-supplied details.
  const verifiedItems: Array<{
    item: CartItem;
    qty: number;
    unitPrice: number;
    customDetails?: CustomScreenPrintConfig;
  }> = [];
  let subtotal = 0;

  for (const item of body.items) {
    const qty = item.quantity;
    let unitPrice = 0;
    let customDetails: CustomScreenPrintConfig | undefined;

    if (item.isCustom) {
      const commissionId = item.customDetails?.commissionId;
      const commission = commissionId ? commissionsById.get(commissionId) : undefined;
      if (!commission || !['draft', 'in_bag'].includes(commission.status) || commission.quantity !== qty) {
        return res.status(400).json({ error: 'The saved custom design changed. Review it in the studio and try again.' });
      }

      customDetails = {
        commissionId: commission.id,
        garmentType: commission.garment_type,
        garmentColor: commission.garment_color,
        placement: commission.placement,
        inkFinish: commission.ink_finish,
        size: commission.size,
        gender: commission.gender,
        customArtworkName: commission.custom_artwork_name,
        artworkStoragePath: commission.artwork_storage_path || undefined,
        customDedicationText: commission.custom_dedication_text,
        atelierNotes: commission.atelier_notes,
        quantity: qty,
      };
      const validation = validateCustomApparelConfig(customDetails);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.errors.join(' ') });
      }
      unitPrice = calculateCustomApparelPrice(customDetails).unitPrice;
    } else {
      const catalogProduct = PRODUCTS_CATALOG.find((p) => p.id === item.productId);
      if (!catalogProduct) {
        return res.status(400).json({ error: `Unknown product ID: ${item.productId}` });
      }
      unitPrice = catalogProduct.price;
    }

    subtotal += unitPrice * qty;
    verifiedItems.push({ item, qty, unitPrice, customDetails });
  }

  const orderNumber = `FR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const { data: order, error: orderError } = await admin
    .from('orders')
    .insert({
      order_number: orderNumber,
      user_id: user.id,
      customer_name: body.customerName.trim(),
      customer_email: body.customerEmail.trim(),
      shipping_address: body.shippingAddress.trim(),
      shipping_phone: body.shippingPhone?.trim() || null,
      order_notes: body.orderNotes?.trim() || null,
      subtotal,
      shipping_fee: 0,
      total_amount: subtotal,
      status: 'pending_confirmation',
    })
    .select()
    .single();

  if (orderError || !order) {
    return res.status(500).json({ error: orderError?.message || 'Unable to create order.' });
  }

  const orderItemsPayload = verifiedItems.map(({ item, qty, unitPrice, customDetails }) => ({
    order_id: order.id,
    user_id: user.id,
    product_id: customDetails ? 'custom-bespoke' : item.productId,
    product_name: customDetails ? `Custom ${customDetails.garmentType}` : item.productName,
    collection_name: customDetails ? 'Custom Apparel Collection' : item.collectionName,
    category_name: customDetails ? customDetails.garmentType : item.categoryName,
    gender: customDetails?.gender ?? item.gender,
    size: customDetails?.size ?? item.size,
    quantity: qty,
    unit_price: unitPrice,
    ink_finish: customDetails?.inkFinish ?? item.inkFinish ?? null,
    gift_card_message: item.giftCardMessage || null,
    is_custom: Boolean(customDetails),
    custom_commission_id: customDetails?.commissionId || null,
    custom_details: customDetails ?? null,
  }));

  const { error: itemsError } = await admin.from('order_items').insert(orderItemsPayload);
  if (itemsError) {
    await admin.from('orders').delete().eq('id', order.id);
    return res.status(500).json({ error: itemsError.message });
  }

  // Mark linked custom commissions as submitted
  const submittedCommissionIds = verifiedItems
    .map((v) => v.item.customDetails?.commissionId)
    .filter((id): id is string => Boolean(id));

  if (submittedCommissionIds.length > 0) {
    await admin
      .from('custom_commissions')
      .update({ status: 'submitted' })
      .in('id', submittedCommissionIds)
      .eq('user_id', user.id);
  }

  return res.status(201).json({ order });
}
