import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, LogOut, Package, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { listUserOrders, verifyStripeSession } from '../services/orderService';
import type { OrderRecord } from '../types/brand';

export const AccountPage: React.FC = () => {
  const { user, profile, signOut, updateProfile } = useAuth();
  const { showToast, clearCart } = useCart();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
    setShippingAddress(profile?.default_shipping_address || '');
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingData(true);

    const paymentParam = searchParams.get('payment');
    const providerParam = searchParams.get('provider');
    const sessionIdParam = searchParams.get('session_id');
    const orderParam = searchParams.get('order');

    const run = async () => {
      try {
        if (paymentParam === 'success' && providerParam === 'stripe' && sessionIdParam) {
          const verified = await verifyStripeSession(sessionIdParam);
          if (!active) return;
          if (verified.paid) {
            clearCart();
            setPaymentBanner(
              `Stripe payment confirmed for order ${verified.order.order_number}.`
            );
          } else {
            setPaymentBanner(
              `Stripe checkout returned for order ${orderParam || verified.order.order_number}. Status: ${verified.order.payment_status || 'pending'}.`
            );
          }
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('payment');
          nextParams.delete('provider');
          nextParams.delete('session_id');
          nextParams.delete('order');
          setSearchParams(nextParams, { replace: true });
        }

        const orderData = await listUserOrders(user.id);
        if (active) {
          setOrders(orderData);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load account records.');
        }
      } finally {
        if (active) setLoadingData(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [user, searchParams, setSearchParams, clearCart]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        default_shipping_address: shippingAddress.trim(),
      });
      showToast('Member profile updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    showToast('Signed out of Free Rose.');
    navigate('/');
  };

  const getPaymentBadgeStyle = (status?: string) => {
    switch (status) {
      case 'paid':
        return 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300';
      case 'failed':
      case 'expired':
        return 'border-red-500/50 bg-red-950/30 text-red-300';
      case 'pending':
        return 'border-amber-500/50 bg-amber-950/30 text-amber-300';
      default:
        return 'border-zinc-700 text-zinc-400';
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12 pb-24">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-900 pb-4">
        <div className="flex items-center gap-2 text-xs font-technical uppercase tracking-widest text-zinc-500">
          <Link to="/" className="hover:text-white transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="text-zinc-300">Member Dossier</span>
        </div>

        <button
          onClick={handleSignOut}
          className="px-4 py-2 border border-zinc-800 hover:border-white text-xs font-technical uppercase tracking-widest text-zinc-300 hover:text-white flex items-center gap-2 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-technical tracking-[0.3em] uppercase text-zinc-500 block">
          Authenticated Account
        </span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-white font-normal">
          Welcome, {profile?.full_name || user?.email}
        </h1>
      </div>

      {paymentBanner && (
        <div className="p-4 border border-emerald-500/40 bg-emerald-950/25 text-emerald-200 text-xs font-technical flex items-center gap-2.5">
          <Check className="w-4 h-4 shrink-0" />
          <span>{paymentBanner}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 border border-amber-500/40 bg-amber-950/20 text-amber-200 text-xs font-technical">
          {errorMsg} — Make sure you have run the SQL migrations in <code>supabase/migrations/</code>.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Profile Card */}
        <div className="lg:col-span-4 bg-zinc-950 border border-zinc-800 p-6 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-zinc-900 pb-4">
            <UserIcon className="w-4 h-4 text-zinc-300" />
            <h2 className="font-editorial text-xl text-white font-normal">
              Shipping &amp; Identity
            </h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1">
              <label className="block font-technical text-[11px] uppercase tracking-wider text-zinc-400">
                Email
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full bg-zinc-900/50 border border-zinc-800 px-3 py-2.5 text-xs font-technical text-zinc-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-technical text-[11px] uppercase tracking-wider text-zinc-400">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-black border border-zinc-800 px-3 py-2.5 text-xs font-technical text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-technical text-[11px] uppercase tracking-wider text-zinc-400">
                Courier &amp; M-Pesa Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 700 000 000"
                className="w-full bg-black border border-zinc-800 px-3 py-2.5 text-xs font-technical text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-technical text-[11px] uppercase tracking-wider text-zinc-400">
                Default Delivery Address
              </label>
              <textarea
                rows={3}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Street, Apartment, City, Country"
                className="w-full bg-black border border-zinc-800 px-3 py-2.5 text-xs font-technical text-white focus:border-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3 bg-white text-black hover:bg-zinc-200 text-xs font-semibold uppercase tracking-[0.2em] transition-colors flex items-center justify-center gap-2"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>
        </div>

        {/* Order History */}
        <div className="lg:col-span-8 space-y-6">
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-900 pb-3">
              <Package className="w-4 h-4 text-zinc-300" />
              <h2 className="font-editorial text-2xl text-white font-normal">Order History</h2>
            </div>

            {loadingData ? (
              <p className="text-xs font-technical text-zinc-500">Loading your orders...</p>
            ) : orders.length === 0 ? (
              <div className="p-8 border border-dashed border-zinc-800 text-center space-y-3">
                <p className="text-xs font-technical text-zinc-400">
                  You have not placed any orders yet.
                </p>
                <Link
                  to="/collections"
                  className="inline-block px-5 py-2.5 border border-zinc-700 text-white text-xs font-technical uppercase tracking-widest hover:border-white"
                >
                  Explore Collections
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div key={order.id} className="p-5 bg-zinc-950 border border-zinc-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 pb-3">
                      <div className="space-y-1">
                        <span className="font-technical text-xs text-white font-bold block">
                          {order.order_number}
                        </span>
                        <span className="font-technical text-[11px] text-zinc-500 block">
                          {new Date(order.created_at).toLocaleDateString()} · {order.shipping_address}
                        </span>
                        {order.payment_reference && (
                          <span className="font-technical text-[10px] text-zinc-500 block">
                            Ref: {order.payment_reference}
                          </span>
                        )}
                      </div>
                      <div className="text-right space-y-1">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <span className="text-[10px] font-technical uppercase tracking-widest px-2.5 py-1 border border-zinc-700 text-zinc-200 inline-block">
                            {order.status.replace(/_/g, ' ')}
                          </span>
                          {order.payment_status && (
                            <span
                              className={`text-[10px] font-technical uppercase tracking-widest px-2.5 py-1 border inline-block ${getPaymentBadgeStyle(order.payment_status)}`}
                            >
                              {order.payment_provider
                                ? `${order.payment_provider === 'daraja' ? 'M-Pesa' : 'Stripe'} · `
                                : ''}
                              {order.payment_status}
                            </span>
                          )}
                        </div>
                        <span className="block font-technical text-sm text-white">
                          ${Number(order.total_amount)}
                          {order.payment_currency === 'KES' && order.payment_amount && (
                            <span className="text-[11px] text-zinc-400 ml-1.5">
                              (KSh {Number(order.payment_amount).toLocaleString()})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {order.order_items && order.order_items.length > 0 && (
                      <div className="space-y-2">
                        {order.order_items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between text-xs font-technical text-zinc-300"
                          >
                            <span>
                              {item.quantity}× {item.product_name} ({item.size}, {item.gender})
                            </span>
                            <span className="tabular-nums">
                              ${Number(item.unit_price) * item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
