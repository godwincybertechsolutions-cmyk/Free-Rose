import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { CartItem, OrderRecord, PaymentStatus } from '../types/brand';

export interface PlaceOrderInput {
  userId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  shippingPhone?: string;
  orderNotes?: string;
  items: CartItem[];
}

export interface StripeCheckoutResponse {
  url: string;
  sessionId: string;
  order: OrderRecord;
}

export interface DarajaStkPushResponse {
  order: OrderRecord;
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
  kesAmount: number;
  exchangeRate: number;
}

export interface DarajaStatusResponse {
  paymentStatus: PaymentStatus;
  order: OrderRecord;
  failureReason: string | null;
}

export interface PaymentGatewayHealth {
  stripeConfigured: boolean;
  darajaConfigured: boolean;
  darajaEnv: 'sandbox' | 'production' | null;
  usdToKesRate: number;
}

async function getAccessToken(): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Cannot complete checkout.');
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Sign in again before completing your purchase.');
  }
  return accessToken;
}

async function authorizedApiRequest<T>(
  url: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<T> {
  const accessToken = await getAccessToken();
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${accessToken}`,
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Payment service is unavailable right now. Please try again later.');
  }

  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error || 'Request failed.');
  }
  return json as T;
}

function buildOrderPayload(input: PlaceOrderInput) {
  if (!input.items.length) {
    throw new Error('Your bag is empty.');
  }
  return {
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    shippingAddress: input.shippingAddress,
    shippingPhone: input.shippingPhone,
    orderNotes: input.orderNotes,
    items: input.items,
  };
}

export async function fetchPaymentGatewayHealth(): Promise<PaymentGatewayHealth> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { stripeConfigured: false, darajaConfigured: false, darajaEnv: null, usdToKesRate: 129 };
    }
    const json = await res.json();
    return {
      stripeConfigured: Boolean(json?.payments?.stripeConfigured),
      darajaConfigured: Boolean(json?.payments?.darajaConfigured),
      darajaEnv: json?.payments?.darajaEnv || null,
      usdToKesRate: Number(json?.payments?.usdToKesRate) || 129,
    };
  } catch {
    return { stripeConfigured: false, darajaConfigured: false, darajaEnv: null, usdToKesRate: 129 };
  }
}

export async function startStripeCheckout(
  input: PlaceOrderInput
): Promise<StripeCheckoutResponse> {
  const result = await authorizedApiRequest<StripeCheckoutResponse>(
    '/api/payments/stripe/checkout',
    {
      method: 'POST',
      body: buildOrderPayload(input),
    }
  );
  if (!result.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }
  return result;
}

export async function verifyStripeSession(
  sessionId: string
): Promise<{ paid: boolean; order: OrderRecord }> {
  return authorizedApiRequest<{ paid: boolean; order: OrderRecord }>(
    `/api/payments/stripe/verify?session_id=${encodeURIComponent(sessionId)}`
  );
}

export async function startDarajaStkPush(
  input: PlaceOrderInput & { phoneNumber: string }
): Promise<DarajaStkPushResponse> {
  return authorizedApiRequest<DarajaStkPushResponse>('/api/payments/daraja/stk-push', {
    method: 'POST',
    body: {
      ...buildOrderPayload(input),
      phoneNumber: input.phoneNumber,
    },
  });
}

export async function getDarajaPaymentStatus(
  orderId: string
): Promise<DarajaStatusResponse> {
  return authorizedApiRequest<DarajaStatusResponse>(
    `/api/payments/daraja/status?orderId=${encodeURIComponent(orderId)}`
  );
}

export async function placeOrder(input: PlaceOrderInput): Promise<OrderRecord> {
  const result = await authorizedApiRequest<{ order: OrderRecord }>('/api/orders', {
    method: 'POST',
    body: buildOrderPayload(input),
  });
  return result.order;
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
