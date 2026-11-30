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
} from 'lucide-react';
import { CartItem, OrderRecord } from '../types/brand';
import { useAuth } from '../context/AuthContext';
import { placeOrder } from '../services/orderService';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onOpenAtelier: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOpenAtelier,
}) => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || profile?.full_name || (user.user_metadata?.full_name as string) || '');
      setCustomerEmail((prev) => prev || profile?.email || user.email || '');
      setShippingAddress((prev) => prev || profile?.default_shipping_address || '');
      setShippingPhone((prev) => prev || profile?.phone || '');
    }
  }, [user, profile]);

  if (!isOpen) return null;

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);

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
      const order = await placeOrder({
        userId: user.id,
        customerName,
        customerEmail,
        shippingAddress,
        shippingPhone,
        items,
      });
      setConfirmedOrder(order);
      onClearCart();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Could not complete order. Please try again.'
      );
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleReset = () => {
    setConfirmedOrder(null);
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
            /* Post-Order Confirmation View */
            <div className="py-8 text-center space-y-6">
              <div className="w-16 h-16 mx-auto bg-white text-black flex items-center justify-center">
                <Check className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-technical tracking-[0.25em] uppercase text-zinc-500 block">
                  Order Request Received · Pending Confirmation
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
                  <span className="text-zinc-500 uppercase">Total Investment:</span>
                  <span className="text-white font-bold">${Number(confirmedOrder.total_amount)}</span>
                </div>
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
                Your request is saved to your Member Dossier and is awaiting confirmation. This is not a payment receipt; payment processing is not enabled yet.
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
          ) : items.length === 0 ? (
            /* Empty Bag State */
            <div className="py-16 text-center space-y-4">
              <span className="font-editorial text-4xl text-zinc-700 block">∅</span>
              <h3 className="font-editorial text-2xl text-white">Your Bag is Empty</h3>
              <p className="font-body text-xs text-zinc-400 font-light max-w-xs mx-auto">
                Explore our collections or commission a bespoke 1-of-1 screen printed garment in our Custom Apparel studio.
              </p>
              <div className="pt-4 flex flex-col gap-2">
                <button
                  onClick={onClose}
                  className="px-6 py-3 bg-white text-black text-xs font-technical uppercase tracking-widest hover:bg-zinc-200 transition-colors"
                >
                  Browse Creations
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onOpenAtelier();
                  }}
                  className="px-6 py-3 border border-zinc-800 text-zinc-300 text-xs font-technical uppercase tracking-widest hover:border-white hover:text-white transition-colors"
                >
                  Custom Screen Print Apparel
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
                  {/* Thumbnail */}
                  <div className="w-20 h-24 bg-zinc-900 border border-zinc-800 shrink-0 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.productName}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${item.isCustom ? '' : 'grayscale'}`}
                    />
                  </div>

                  {/* Details */}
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

                    {item.customDetails && (
                      <div className="text-[10px] font-technical text-zinc-400 bg-zinc-950 p-2 border border-zinc-800 mt-1 space-y-0.5">
                        <span className="block text-zinc-400">
                          Shade: {item.customDetails.garmentColor}
                        </span>
                        {item.customDetails.customArtworkName && (
                          <span className="block text-zinc-300">
                            Artwork: {item.customDetails.customArtworkName}
                          </span>
                        )}
                        {item.customDetails.customDedicationText && (
                          <span className="block text-zinc-300">
                            Print text: "{item.customDetails.customDedicationText}"
                          </span>
                        )}
                        <span className="block text-zinc-500">
                          Placement: {item.customDetails.placement}
                        </span>
                      </div>
                    )}

                    {item.giftCardMessage && (
                      <div className="text-[10px] font-editorial italic text-zinc-300 border-l border-zinc-700 pl-2 mt-1">
                        Card: "{item.giftCardMessage}"
                      </div>
                    )}

                    {/* Price & Stepper */}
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
                  Every order includes an archival presentation box with pressed rose botanical cards.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Checkout Section */}
        {!confirmedOrder && items.length > 0 && (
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
                <span className="font-technical font-bold tabular-nums text-lg">${subtotal}</span>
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
                      Your Bag is saved. Create an account or sign in to verify your delivery dossier and place your order.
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
              /* Authenticated Checkout Form */
              <form onSubmit={handleCompleteOrder} className="space-y-3 pt-2">
                {checkoutError && (
                  <div className="p-3 border border-red-500/50 bg-red-950/30 text-red-200 text-xs font-technical">
                    {checkoutError}
                  </div>
                )}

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
                  <input
                    type="tel"
                    value={shippingPhone}
                    onChange={(e) => setShippingPhone(e.target.value)}
                    placeholder="Phone (Optional)"
                    className="w-full bg-black border border-zinc-800 px-3 py-2 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isCheckingOut}
                  className="w-full bg-white hover:bg-zinc-200 text-black py-4 px-6 text-xs font-semibold tracking-[0.25em] uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isCheckingOut ? (
                    <span>Persisting Order to Atelier...</span>
                  ) : (
                    <>
                      <span>Submit Order Request</span>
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
