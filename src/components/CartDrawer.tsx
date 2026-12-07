import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShieldCheck,
  ArrowRight,
  Check,
  Heart,
  Lock,
  UserPlus,
  LogIn,
  CreditCard,
  Smartphone,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { CartItem, OrderRecord, PaymentProvider } from '../types/brand';
import { useAuth } from '../context/AuthContext';
import {
  fetchPaymentGatewayHealth,
  getDarajaPaymentStatus,
  startDarajaStkPush,
  startStripeCheckout,
} from '../services/orderService';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
}

interface PendingDarajaState {
  order: OrderRecord;
  checkoutRequestId: string;
  customerMessage: string;
  kesAmount: number;
  phoneNumber: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [paymentMethod, setPaymentMethod] = useState<PaymentProvider>('stripe');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [pendingDaraja, setPendingDaraja] = useState<PendingDarajaState | null>(null);
  const [isPollingDaraja, setIsPollingDaraja] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [usdToKesRate, setUsdToKesRate] = useState(129);

  useEffect(() => {
    if (user) {
      setCustomerName(
        (prev) => prev || profile?.full_name || (user.user_metadata?.full_name as string) || ''
      );
      setCustomerEmail((prev) => prev || profile?.email || user.email || '');
      setShippingAddress((prev) => prev || profile?.default_shipping_address || '');
      const savedPhone = profile?.phone || '';
      setShippingPhone((prev) => prev || savedPhone);
      setMpesaPhone((prev) => prev || savedPhone);
    }
  }, [user, profile]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchPaymentGatewayHealth().then((health) => {
      if (active && health.usdToKesRate > 0) {
        setUsdToKesRate(health.usdToKesRate);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Poll Daraja STK Push status while waiting for M-Pesa PIN confirmation
  useEffect(() => {
    if (!isOpen || !pendingDaraja) return;
    let active = true;
    let attempts = 0;
    const maxAttempts = 30;

    const checkStatus = async () => {
      if (!active) return;
      attempts += 1;
      setIsPollingDaraja(true);
      try {
        const res = await getDarajaPaymentStatus(pendingDaraja.order.id);
        if (!active) return;

        if (res.paymentStatus === 'paid') {
          setPendingDaraja(null);
          setConfirmedOrder(res.order);
          onClearCart();
          return;
        }
        if (res.paymentStatus === 'failed' || res.paymentStatus === 'expired') {
          setPendingDaraja(null);
          setCheckoutError(
            res.failureReason || 'M-Pesa payment was cancelled or failed. Please try again.'
          );
          return;
        }
      } catch {
        // Keep polling on transient network glitches
      } finally {
        if (active) setIsPollingDaraja(false);
      }

      if (active && attempts < maxAttempts) {
        timer = window.setTimeout(checkStatus, 3500);
      }
    };

    let timer = window.setTimeout(checkStatus, 3500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, pendingDaraja, onClearCart]);

  if (!isOpen) return null;

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const estimatedKes = Math.max(1, Math.round(subtotal * usdToKesRate));

  const handleRequireAuth = (mode: 'login' | 'signup') => {
    const returnUrl = `${location.pathname}${location.search}`;
    onClose();
    navigate(
      `/${mode === 'signup' ? 'signup' : 'auth'}?redirect=${encodeURIComponent(returnUrl)}&openBag=1`
    );
  };

  const handleCompleteOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      handleRequireAuth('login');
      return;
    }

    setCheckoutError(null);
    setIsCheckingOut(true);

    try {
      if (paymentMethod === 'stripe') {
        const { url } = await startStripeCheckout({
          userId: user.id,
          customerName,
          customerEmail,
          shippingAddress,
          shippingPhone,
          items,
        });
        window.location.assign(url);
        return;
      }

      const targetPhone = (mpesaPhone || shippingPhone).trim();
      if (!targetPhone) {
        throw new Error('Enter your Safaricom M-Pesa phone number to receive the STK prompt.');
      }

      const stk = await startDarajaStkPush({
        userId: user.id,
        customerName,
        customerEmail,
        shippingAddress,
        shippingPhone: targetPhone,
        phoneNumber: targetPhone,
        items,
      });

      setPendingDaraja({
        order: stk.order,
        checkoutRequestId: stk.checkoutRequestId,
        customerMessage: stk.customerMessage,
        kesAmount: stk.kesAmount,
        phoneNumber: targetPhone,
      });
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Could not initiate payment. Please try again.'
      );
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleManualDarajaCheck = async () => {
    if (!pendingDaraja) return;
    setIsPollingDaraja(true);
    setCheckoutError(null);
    try {
      const res = await getDarajaPaymentStatus(pendingDaraja.order.id);
      if (res.paymentStatus === 'paid') {
        setPendingDaraja(null);
        setConfirmedOrder(res.order);
        onClearCart();
      } else if (res.paymentStatus === 'failed' || res.paymentStatus === 'expired') {
        setPendingDaraja(null);
        setCheckoutError(
          res.failureReason || 'M-Pesa payment was not completed. Please try again.'
        );
      }
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to verify M-Pesa payment right now.'
      );
    } finally {
      setIsPollingDaraja(false);
    }
  };

  const handleReset = () => {
    setConfirmedOrder(null);
    setPendingDaraja(null);
    setCheckoutError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-zinc-950 border-l border-zinc-800 h-full flex flex-col justify-between shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="font-editorial text-2xl text-white">Your Apparel Bag</span>
            <span className="block text-[11px] font-technical text-zinc-500 uppercase tracking-widest">
              {items.length} {items.length === 1 ? 'Creation' : 'Creations'} · Free Worldwide Courier
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white border border-zinc-800 transition-colors"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 p-6 space-y-6 overflow-y-auto">
          {confirmedOrder ? (
            /* Post-Payment Confirmation View */
            <div className="py-8 text-center space-y-6">
              <div className="w-16 h-16 mx-auto bg-white text-black flex items-center justify-center">
                <Check className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-technical tracking-[0.25em] uppercase text-emerald-400 block">
                  Payment Confirmed ·{' '}
                  {confirmedOrder.payment_provider === 'daraja' ? 'M-Pesa' : 'Stripe'}
                </span>
                <h3 className="font-editorial text-3xl text-white">
                  Thank You, {confirmedOrder.customer_name}
                </h3>
                <p className="font-editorial text-xl italic text-zinc-300">
                  "You deserve your flowers."
                </p>
              </div>

              {/* Order Certificate */}
              <div className="p-5 bg-black border border-zinc-800 text-left space-y-3 font-technical text-xs">
                <div className="flex justify-between border-b border-zinc-900 pb-2">
                  <span className="text-zinc-500 uppercase">Order Dossier:</span>
                  <span className="text-white font-bold">{confirmedOrder.order_number}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-900 pb-2">
                  <span className="text-zinc-500 uppercase">Total Paid:</span>
                  <span className="text-white font-bold">
                    {confirmedOrder.payment_currency === 'KES' && confirmedOrder.payment_amount
                      ? `KSh ${Number(confirmedOrder.payment_amount).toLocaleString()} ($${Number(confirmedOrder.total_amount)})`
                      : `$${Number(confirmedOrder.total_amount)}`}
                  </span>
                </div>
                {confirmedOrder.payment_reference && (
                  <div className="flex justify-between border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase">Receipt Ref:</span>
                    <span className="text-zinc-200 truncate max-w-[200px]">
                      {confirmedOrder.payment_reference}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-b border-zinc-900 pb-2">
                  <span className="text-zinc-500 uppercase">Dispatch Destination:</span>
                  <span className="text-zinc-300 truncate max-w-[200px]">
                    {confirmedOrder.shipping_address}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 uppercase">Confirmation Sent:</span>
                  <span className="text-zinc-300 truncate max-w-[200px]">
                    {confirmedOrder.customer_email}
                  </span>
                </div>
              </div>

              <p className="font-body text-xs text-zinc-400 font-light leading-relaxed">
                Your payment has been verified and your order is confirmed in your Member Dossier.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => {
                    handleReset();
                    navigate('/account');
                  }}
                  className="w-full py-3.5 bg-white text-black font-semibold uppercase tracking-[0.2em] text-xs hover:bg-zinc-200 transition-colors"
                >
                  View Order in Account
                </button>
                <button
                  onClick={handleReset}
                  className="w-full py-3 border border-zinc-800 text-zinc-300 hover:text-white hover:border-white font-technical uppercase tracking-[0.2em] text-xs transition-colors"
                >
                  Continue Exploring
                </button>
              </div>
            </div>
          ) : pendingDaraja ? (
            /* Waiting for M-Pesa STK Push Confirmation */
            <div className="py-8 text-center space-y-6">
              <div className="w-16 h-16 mx-auto bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center">
                <Smartphone className="w-7 h-7 animate-pulse" />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-technical tracking-[0.25em] uppercase text-amber-400 block">
                  Awaiting M-Pesa PIN Confirmation
                </span>
                <h3 className="font-editorial text-3xl text-white">Check Your Phone</h3>
                <p className="font-body text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                  {pendingDaraja.customerMessage}
                </p>
              </div>

              <div className="p-5 bg-black border border-zinc-800 text-left space-y-3 font-technical text-xs">
                <div className="flex justify-between border-b border-zinc-900 pb-2">
                  <span className="text-zinc-500 uppercase">Order Dossier:</span>
                  <span className="text-white font-bold">{pendingDaraja.order.order_number}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-900 pb-2">
                  <span className="text-zinc-500 uppercase">M-Pesa Prompt To:</span>
                  <span className="text-white">{pendingDaraja.phoneNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 uppercase">Amount Due:</span>
                  <span className="text-white font-bold">
                    KSh {pendingDaraja.kesAmount.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleManualDarajaCheck}
                  disabled={isPollingDaraja}
                  className="w-full py-3.5 bg-white text-black font-semibold uppercase tracking-[0.2em] text-xs hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isPollingDaraja ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying M-Pesa Status...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>I Have Entered My PIN</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDaraja(null)}
                  className="w-full py-3 border border-zinc-800 text-zinc-400 hover:text-white hover:border-white font-technical uppercase tracking-[0.2em] text-xs transition-colors"
                >
                  Cancel &amp; Choose Another Method
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            /* Empty Bag State */
            <div className="py-16 text-center space-y-4">
              <span className="font-editorial text-4xl text-zinc-700 block">∅</span>
              <h3 className="font-editorial text-2xl text-white">Your Bag is Empty</h3>
              <p className="font-body text-xs text-zinc-400 font-light max-w-xs mx-auto">
                Explore our hand-pulled screen print collections and signature archival editions.
              </p>
              <div className="pt-4 flex flex-col gap-2">
                <button
                  onClick={() => {
                    onClose();
                    navigate('/collections');
                  }}
                  className="px-6 py-3 bg-white text-black text-xs font-technical uppercase tracking-widest hover:bg-zinc-200 transition-colors"
                >
                  Explore Collections
                </button>
              </div>
            </div>
          ) : (
            /* Items List */
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-4 bg-black border border-zinc-900 flex gap-4 items-start"
                >
                  <div className="w-20 h-24 bg-zinc-900 border border-zinc-800 shrink-0 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.productName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover grayscale"
                    />
                  </div>

                  <div className="flex-1 space-y-1">
                    <div className="flex items-start justify-between">
                      <span className="text-[10px] font-technical uppercase tracking-widest text-zinc-500">
                        {item.collectionName}
                      </span>
                      <button
                        onClick={() => onRemoveItem(item.id)}
                        className="text-zinc-600 hover:text-zinc-300 transition-colors"
                        title="Remove piece"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h4 className="font-editorial text-base text-white font-normal line-clamp-1">
                      {item.productName}
                    </h4>

                    <div className="flex items-center gap-2 text-[11px] font-technical text-zinc-400">
                      <span>
                        Size: <strong className="text-white">{item.size}</strong>
                      </span>
                      <span>·</span>
                      <span className="uppercase">{item.gender}</span>
                    </div>

                    {item.inkFinish && (
                      <span className="block text-[10px] font-technical text-zinc-500">
                        Ink: {item.inkFinish}
                      </span>
                    )}

                    {item.giftCardMessage && (
                      <div className="text-[10px] font-editorial italic text-zinc-300 border-l border-zinc-700 pl-2 mt-1">
                        Card: "{item.giftCardMessage}"
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <span className="font-technical text-sm text-white tabular-nums">
                        ${item.price * item.quantity}
                      </span>

                      <div className="flex items-center border border-zinc-800 bg-zinc-950">
                        <button
                          onClick={() => onUpdateQuantity(item.id, -1)}
                          className="p-1 text-zinc-400 hover:text-white"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-technical text-white">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQuantity(item.id, 1)}
                          className="p-1 text-zinc-400 hover:text-white"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Complimentary Gift Box Guarantee */}
              <div className="p-4 bg-zinc-900/60 border border-zinc-800 flex items-center gap-3">
                <Heart className="w-4 h-4 text-zinc-300 shrink-0" />
                <div className="text-xs font-body text-zinc-400">
                  <span className="text-zinc-200 block font-medium">
                    Complimentary "Flowers" Presentation Box
                  </span>
                  Every order includes an archival presentation box with pressed rose botanical
                  cards.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Checkout Section */}
        {!confirmedOrder && !pendingDaraja && items.length > 0 && (
          <div className="p-6 bg-zinc-950 border-t border-zinc-800 space-y-4">
            <div className="space-y-1.5 text-xs font-technical">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span className="text-white tabular-nums">${subtotal}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Worldwide Insured Courier</span>
                <span className="text-white uppercase">Complimentary</span>
              </div>
              <div className="flex justify-between text-base font-editorial text-white pt-2 border-t border-zinc-900">
                <span>Total Investment</span>
                <span className="font-technical font-bold tabular-nums text-lg">
                  ${subtotal}
                  {paymentMethod === 'daraja' && (
                    <span className="text-xs font-normal text-zinc-400 ml-2">
                      (≈ KSh {estimatedKes.toLocaleString()})
                    </span>
                  )}
                </span>
              </div>
            </div>

            {!user ? (
              /* Purchase Authentication Gate */
              <div className="p-4 bg-black border border-zinc-700 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-technical text-xs uppercase tracking-wider text-white block">
                      Sign Up or Sign In to Purchase
                    </span>
                    <p className="font-body text-xs text-zinc-400 font-light">
                      Your Bag is saved. Create an account or sign in to pay via Stripe or M-Pesa.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleRequireAuth('login')}
                    className="py-3 px-4 bg-white text-black hover:bg-zinc-200 text-xs font-semibold uppercase tracking-widest flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequireAuth('signup')}
                    className="py-3 px-4 border border-zinc-700 hover:border-white text-white text-xs font-technical uppercase tracking-widest flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Sign Up</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Authenticated Checkout Form with Stripe & Daraja M-Pesa */
              <form onSubmit={handleCompleteOrder} className="space-y-3 pt-1">
                {checkoutError && (
                  <div className="p-3 border border-red-500/50 bg-red-950/30 text-red-200 text-xs font-technical">
                    {checkoutError}
                  </div>
                )}

                {/* Payment Gateway Selector */}
                <div className="space-y-1.5">
                  <span className="block font-technical text-[10px] uppercase tracking-widest text-zinc-400">
                    Select Payment Method
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('stripe');
                        setCheckoutError(null);
                      }}
                      className={`p-3 border text-left transition-colors flex items-center gap-2.5 ${
                        paymentMethod === 'stripe'
                          ? 'border-white bg-white text-black'
                          : 'border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <div>
                        <span className="block text-[11px] font-technical uppercase font-bold">
                          Card / Stripe
                        </span>
                        <span
                          className={`block text-[10px] font-technical ${
                            paymentMethod === 'stripe' ? 'text-zinc-700' : 'text-zinc-500'
                          }`}
                        >
                          USD · Global
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('daraja');
                        setCheckoutError(null);
                      }}
                      className={`p-3 border text-left transition-colors flex items-center gap-2.5 ${
                        paymentMethod === 'daraja'
                          ? 'border-white bg-white text-black'
                          : 'border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <div>
                        <span className="block text-[11px] font-technical uppercase font-bold">
                          M-Pesa (Daraja)
                        </span>
                        <span
                          className={`block text-[10px] font-technical ${
                            paymentMethod === 'daraja' ? 'text-zinc-700' : 'text-zinc-500'
                          }`}
                        >
                          KES · STK Push
                        </span>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="bg-black border border-zinc-800 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email Address"
                    className="bg-black border border-zinc-800 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Shipping Address (City, Country)"
                    className="w-full bg-black border border-zinc-800 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                  {paymentMethod === 'daraja' ? (
                    <input
                      type="tel"
                      required
                      value={mpesaPhone}
                      onChange={(e) => setMpesaPhone(e.target.value)}
                      placeholder="M-Pesa Phone (e.g. 0712345678)"
                      className="w-full bg-black border border-zinc-700 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                    />
                  ) : (
                    <input
                      type="tel"
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      placeholder="Phone (Optional)"
                      className="w-full bg-black border border-zinc-800 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                    />
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isCheckingOut}
                  className="w-full bg-white hover:bg-zinc-200 text-black py-4 px-6 text-xs font-semibold tracking-[0.25em] uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isCheckingOut ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {paymentMethod === 'stripe'
                          ? 'Opening Stripe Checkout...'
                          : 'Sending M-Pesa Prompt...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {paymentMethod === 'stripe'
                          ? `Pay $${subtotal} with Stripe`
                          : `Pay KSh ${estimatedKes.toLocaleString()} via M-Pesa`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="flex items-center justify-center gap-4 text-[10px] font-technical uppercase tracking-wider text-zinc-500 pt-1">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Guaranteed Hand-Pulled Screen Print
              </span>
              <span>·</span>
              <span>Dedicated to Rose</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
