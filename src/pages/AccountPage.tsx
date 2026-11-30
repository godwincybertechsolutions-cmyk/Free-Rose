import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  LogOut,
  Package,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  deleteDraftCommission,
  listUserCommissions,
} from '../services/customApparelService';
import { listUserOrders } from '../services/orderService';
import type { CustomCommissionRecord, OrderRecord } from '../types/brand';

export const AccountPage: React.FC = () => {
  const { user, profile, signOut, updateProfile } = useAuth();
  const { showToast, addCustomToCart } = useCart();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [commissions, setCommissions] = useState<CustomCommissionRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
    setShippingAddress(profile?.default_shipping_address || '');
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    setLoadingData(true);
    Promise.all([listUserCommissions(user.id), listUserOrders(user.id)])
      .then(([commData, orderData]) => {
        setCommissions(commData);
        setOrders(orderData);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load account records.');
      })
      .finally(() => setLoadingData(false));
  }, [user]);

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

  const handleDeleteCommission = async (id: string) => {
    if (!user) return;
    try {
      await deleteDraftCommission(id, user.id);
      setCommissions((prev) => prev.filter((c) => c.id !== id));
      showToast('Draft commission deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete draft.');
    }
  };

  const handleAddSavedCommissionToBag = (c: CustomCommissionRecord) => {
    addCustomToCart({
      commissionId: c.id,
      garmentType: c.garment_type,
      garmentColor: c.garment_color,
      placement: c.placement,
      customArtworkName: c.custom_artwork_name,
      artworkStoragePath: c.artwork_storage_path || undefined,
      artworkPublicUrl: c.artwork_public_url || undefined,
      inkFinish: c.ink_finish,
      customDedicationText: c.custom_dedication_text,
      atelierNotes: c.atelier_notes,
      size: c.size,
      gender: c.gender,
      quantity: c.quantity,
      unitPrice: Number(c.unit_price),
    });
  };

  const handleSignOut = async () => {
    await signOut();
    showToast('Signed out of Free Rose.');
    navigate('/');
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

      {errorMsg && (
        <div className="p-4 border border-amber-500/40 bg-amber-950/20 text-amber-200 text-xs font-technical">
          {errorMsg} — Make sure you have run the SQL schema in <code>supabase/migrations/001_initial_schema.sql</code>.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Profile Card */}
        <div className="lg:col-span-4 bg-zinc-950 border border-zinc-800 p-6 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-zinc-900 pb-4">
            <UserIcon className="w-4 h-4 text-zinc-300" />
            <h2 className="font-editorial text-xl text-white font-normal">Shipping &amp; Identity</h2>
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
                Courier Phone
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

        {/* Orders & Saved Custom Commissions */}
        <div className="lg:col-span-8 space-y-10">
          {/* Saved Custom Commissions */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-zinc-300" />
                <h2 className="font-editorial text-2xl text-white font-normal">
                  Saved Custom Apparel Commissions
                </h2>
              </div>
              <Link
                to="/custom-apparel"
                className="text-xs font-technical uppercase tracking-widest text-zinc-300 hover:text-white underline underline-offset-4 flex items-center gap-1"
              >
                <span>Open Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loadingData ? (
              <p className="text-xs font-technical text-zinc-500">Loading your custom studio archive...</p>
            ) : commissions.length === 0 ? (
              <div className="p-8 border border-dashed border-zinc-800 text-center space-y-3">
                <p className="text-xs font-technical text-zinc-400">
                  No custom commissions saved yet.
                </p>
                <Link
                  to="/custom-apparel"
                  className="inline-block px-5 py-2.5 bg-white text-black text-xs font-technical uppercase tracking-widest"
                >
                  Design Custom Apparel
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {commissions.map((comm) => (
                  <div
                    key={comm.id}
                    className="p-4 bg-zinc-950 border border-zinc-800 space-y-3 flex flex-col justify-between"
                  >
                    <div className="flex gap-3">
                      {comm.artwork_public_url ? (
                        <img
                          src={comm.artwork_public_url}
                          alt={comm.custom_artwork_name || 'Custom artwork'}
                          className="w-16 h-16 object-contain bg-black border border-zinc-800 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 bg-black border border-zinc-800 flex items-center justify-center text-[10px] font-technical text-zinc-500 shrink-0">
                          TEXT
                        </div>
                      )}
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-technical uppercase tracking-widest px-2 py-0.5 border border-zinc-700 text-zinc-300">
                            {comm.status.replace('_', ' ')}
                          </span>
                          <span className="font-technical text-xs text-white">
                            ${Number(comm.total_price)}
                          </span>
                        </div>
                        <h3 className="font-editorial text-base text-white truncate">
                          {comm.garment_type}
                        </h3>
                        <p className="text-[11px] font-technical text-zinc-400 truncate">
                          {comm.garment_color} · {comm.size} · {comm.ink_finish}
                        </p>
                        {comm.custom_dedication_text && (
                          <p className="text-[11px] font-editorial italic text-zinc-300 truncate">
                            "{comm.custom_dedication_text}"
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-900">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/custom-apparel?commission=${comm.id}`}
                          className="px-3 py-1.5 border border-zinc-700 hover:border-white text-[10px] font-technical uppercase tracking-wider text-zinc-200"
                        >
                          Load in Studio
                        </Link>
                        <button
                          onClick={() => handleAddSavedCommissionToBag(comm)}
                          className="px-3 py-1.5 bg-white text-black hover:bg-zinc-200 text-[10px] font-technical uppercase tracking-wider font-semibold"
                        >
                          Add to Bag
                        </button>
                      </div>
                      {(comm.status === 'draft' || comm.status === 'in_bag') && (
                        <button
                          onClick={() => handleDeleteCommission(comm.id)}
                          className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
                          title="Delete draft"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Order History */}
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
                      <div>
                        <span className="font-technical text-xs text-white font-bold block">
                          {order.order_number}
                        </span>
                        <span className="font-technical text-[11px] text-zinc-500">
                          {new Date(order.created_at).toLocaleDateString()} · {order.shipping_address}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-technical uppercase tracking-widest px-2.5 py-1 border border-zinc-700 text-zinc-200 inline-block">
                          {order.status.replace(/_/g, ' ')}
                        </span>
                        <span className="block font-technical text-sm text-white mt-1">
                          ${Number(order.total_amount)}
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
                              {item.is_custom && (
                                <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-zinc-900 border border-zinc-700 text-zinc-300 uppercase">
                                  Custom
                                </span>
                              )}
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
