import type { SupabaseClient } from '@supabase/supabase-js';
import { CATALOG_PRODUCTS } from '../../src/data/catalog';
import type { CartItem, OrderRecord } from '../../src/types/brand';

export interface CheckoutOrderBody {
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  shippingPhone?: string;
  orderNotes?: string;
  items: CartItem[];
}

export interface VerifiedLineItem {
  item: CartItem;
  qty: number;
  unitPrice: number;
  productName: string;
  collectionName: string;
  categoryName: string;
  inkFinish: string | null;
}

export class OrderValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function getRequestOrigin(req: any): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const originHeader = req.headers?.origin;
  if (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const protoHeader = req.headers?.['x-forwarded-proto'];
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.host;
  const proto =
    typeof protoHeader === 'string'
      ? protoHeader.split(',')[0].trim()
      : hostHeader?.includes('localhost') || hostHeader?.includes('127.0.0.1')
        ? 'http'
        : 'https';
  if (typeof hostHeader === 'string' && hostHeader) {
    return `${proto}://${hostHeader}`;
  }
  return 'http://localhost:3000';
}

export function validateCheckoutItems(body: CheckoutOrderBody): {
  verifiedItems: VerifiedLineItem[];
  subtotal: number;
} {
  if (!body?.items?.length) {
    throw new OrderValidationError('Your bag is empty.');
  }
  if (
    !body.customerName?.trim() ||
    !body.customerEmail?.trim() ||
    !body.shippingAddress?.trim()
  ) {
    throw new OrderValidationError('Customer name, email, and shipping address are required.');
  }

  const quantityByVariant = new Map<string, number>();
  const verifiedItems: VerifiedLineItem[] = [];
  let subtotal = 0;

  for (const item of body.items) {
    if (item.isCustom) {
      throw new OrderValidationError(
        'Custom apparel orders are currently unavailable. Please remove custom items from your bag.'
      );
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
      throw new OrderValidationError(
        'Each item quantity must be a whole number between 1 and 50.'
      );
    }
    if (!['unisex', 'men', 'ladies'].includes(item.gender)) {
      throw new OrderValidationError('Invalid garment gender selection.');
    }

    const catalogProduct = CATALOG_PRODUCTS.find((p) => p.id === item.productId);
    if (!catalogProduct) {
      throw new OrderValidationError(`Unknown product ID: ${item.productId}`);
    }
    if (!catalogProduct.availableSizes.includes(item.size)) {
      throw new OrderValidationError(
        `Size ${item.size} is not available for ${catalogProduct.name}.`
      );
    }

    const variantKey = `${item.productId}:${item.size}:${item.gender}`;
    const aggregateQuantity = (quantityByVariant.get(variantKey) ?? 0) + item.quantity;
    if (aggregateQuantity > 50) {
      throw new OrderValidationError(
        'The combined quantity for each product variant cannot exceed 50.'
      );
    }
    quantityByVariant.set(variantKey, aggregateQuantity);

    const unitPrice = catalogProduct.price;
    subtotal += unitPrice * item.quantity;

    verifiedItems.push({
      item,
      qty: item.quantity,
      unitPrice,
      productName: catalogProduct.name,
      collectionName: catalogProduct.collectionName,
      categoryName: catalogProduct.categoryName,
      inkFinish: catalogProduct.screenPrintInk ?? item.inkFinish ?? null,
    });
  }

  return { verifiedItems, subtotal };
}

export async function createPersistedOrder(params: {
  admin: SupabaseClient;
  userId: string;
  body: CheckoutOrderBody;
  status: 'pending_payment' | 'pending_confirmation';
  paymentProvider?: 'stripe' | 'daraja' | null;
  paymentStatus?: 'unpaid' | 'pending';
  paymentCurrency?: string;
  paymentAmount?: number;
}): Promise<{
  order: OrderRecord;
  verifiedItems: VerifiedLineItem[];
  subtotal: number;
}> {
  const {
    admin,
    userId,
    body,
    status,
    paymentProvider = null,
    paymentStatus = 'unpaid',
    paymentCurrency = 'USD',
    paymentAmount,
  } = params;

  const { verifiedItems, subtotal } = validateCheckoutItems(body);
  const orderNumber = `FR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const { data: order, error: orderError } = await admin
    .from('orders')
    .insert({
      order_number: orderNumber,
      user_id: userId,
      customer_name: body.customerName.trim(),
      customer_email: body.customerEmail.trim(),
      shipping_address: body.shippingAddress.trim(),
      shipping_phone: body.shippingPhone?.trim() || null,
      order_notes: body.orderNotes?.trim() || null,
      subtotal,
      shipping_fee: 0,
      total_amount: subtotal,
      status,
      payment_provider: paymentProvider,
      payment_status: paymentStatus,
      payment_currency: paymentCurrency,
      payment_amount: paymentAmount ?? subtotal,
    })
    .select()
    .single();

  if (orderError || !order) {
    throw new OrderValidationError(orderError?.message || 'Unable to create order.', 500);
  }

  const orderItemsPayload = verifiedItems.map((entry) => ({
    order_id: order.id,
    user_id: userId,
    product_id: entry.item.productId,
    product_name: entry.productName,
    collection_name: entry.collectionName,
    category_name: entry.categoryName,
    gender: entry.item.gender,
    size: entry.item.size,
    quantity: entry.qty,
    unit_price: entry.unitPrice,
    ink_finish: entry.inkFinish,
    gift_card_message: entry.item.giftCardMessage?.slice(0, 140) || null,
    is_custom: false,
    custom_commission_id: null,
    custom_details: null,
  }));

  const { error: itemsError } = await admin.from('order_items').insert(orderItemsPayload);
  if (itemsError) {
    await admin.from('orders').delete().eq('id', order.id);
    throw new OrderValidationError(itemsError.message, 500);
  }

  return {
    order: order as OrderRecord,
    verifiedItems,
    subtotal,
  };
}
