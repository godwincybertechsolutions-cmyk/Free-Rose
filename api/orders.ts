import { getSupabaseAdmin, verifyBearerUser } from './_lib/supabaseAdmin';
import { PRODUCTS_CATALOG } from '../src/data/products';
import { calculateCustomApparelPrice } from '../src/lib/customApparelPricing';
import type { CartItem } from '../src/types/brand';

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

  // Authoritative server-side price verification
  const verifiedItems = [];
  let subtotal = 0;

  for (const item of body.items) {
    const qty = Math.max(1, Math.min(50, Math.floor(item.quantity || 1)));
    let unitPrice = 0;

    if (item.isCustom && item.customDetails) {
      const breakdown = calculateCustomApparelPrice({
        ...item.customDetails,
        quantity: qty,
      });
      unitPrice = breakdown.unitPrice;
    } else {
      const catalogProduct = PRODUCTS_CATALOG.find((p) => p.id === item.productId);
      if (!catalogProduct) {
        return res.status(400).json({ error: `Unknown product ID: ${item.productId}` });
      }
      unitPrice = catalogProduct.price;
    }

    subtotal += unitPrice * qty;
    verifiedItems.push({
      item,
      qty,
      unitPrice,
    });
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

  const orderItemsPayload = verifiedItems.map(({ item, qty, unitPrice }) => ({
    order_id: order.id,
    user_id: user.id,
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
    custom_details: item.customDetails || null,
  }));

  const { error: itemsError } = await admin.from('order_items').insert(orderItemsPayload);
  if (itemsError) {
    return res.status(500).json({ error: itemsError.message });
  }

  // Mark linked custom commissions as submitted
  const commissionIds = verifiedItems
    .map((v) => v.item.customDetails?.commissionId)
    .filter((id): id is string => Boolean(id));

  if (commissionIds.length > 0) {
    await admin
      .from('custom_commissions')
      .update({ status: 'submitted' })
      .in('id', commissionIds)
      .eq('user_id', user.id);
  }

  return res.status(201).json({ order });
}
