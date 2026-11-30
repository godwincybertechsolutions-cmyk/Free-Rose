import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trash2, Sparkles } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { ScreenPrintAtelier } from '../components/ScreenPrintAtelier';
import {
  deleteDraftCommission,
  listUserCommissions,
} from '../services/customApparelService';
import type { CustomCommissionRecord, CustomScreenPrintConfig } from '../types/brand';

interface AtelierPageProps {
  onAddCustomToCart: (config: CustomScreenPrintConfig) => void;
}

function recordToConfig(record: CustomCommissionRecord): CustomScreenPrintConfig {
  return {
    commissionId: record.id,
    garmentType: record.garment_type,
    garmentColor: record.garment_color,
    placement: record.placement,
    customArtworkName: record.custom_artwork_name,
    artworkStoragePath: record.artwork_storage_path || undefined,
    artworkPublicUrl: record.artwork_public_url || undefined,
    inkFinish: record.ink_finish,
    customDedicationText: record.custom_dedication_text,
    atelierNotes: record.atelier_notes,
    size: record.size,
    gender: record.gender,
    quantity: record.quantity,
    unitPrice: Number(record.unit_price),
  };
}

export const AtelierPage: React.FC<AtelierPageProps> = ({ onAddCustomToCart }) => {
  const { navigateTo } = useNavigation();
  const { user } = useAuth();
  const { showToast } = useCart();
  const [searchParams] = useSearchParams();

  const [savedCommissions, setSavedCommissions] = useState<CustomCommissionRecord[]>([]);
  const [loadedConfig, setLoadedConfig] = useState<CustomScreenPrintConfig | null>(null);
  const [loadingCommissions, setLoadingCommissions] = useState(false);

  const loadCommissions = useCallback(async () => {
    if (!user) {
      setSavedCommissions([]);
      return;
    }
    setLoadingCommissions(true);
    try {
      const list = await listUserCommissions(user.id);
      setSavedCommissions(list);
      const requestedId = searchParams.get('commission');
      if (requestedId) {
        const match = list.find((item) => item.id === requestedId);
        if (match) {
          setLoadedConfig(recordToConfig(match));
        }
      }
    } catch (err) {
      console.warn('[Free Rose] Could not load saved commissions:', err);
    } finally {
      setLoadingCommissions(false);
    }
  }, [user, searchParams]);

  useEffect(() => {
    loadCommissions();
  }, [loadCommissions]);

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteDraftCommission(id, user.id);
      setSavedCommissions((prev) => prev.filter((item) => item.id !== id));
      showToast('Custom design draft removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete draft.');
    }
  };

  return (
    <div className="space-y-12 pb-20">
      {/* Breadcrumb Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="flex items-center justify-between text-xs font-technical uppercase tracking-widest text-zinc-500 border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2">
            <button onClick={() => navigateTo('home')} className="hover:text-white transition-colors">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-300">Custom Screen Print Apparel</span>
          </div>

          {!user && (
            <Link to="/auth?redirect=/custom-apparel" className="text-zinc-400 hover:text-white underline underline-offset-4">
              Sign in to save designs
            </Link>
          )}
        </div>
      </div>

      {/* Screen Print Atelier Studio */}
      <ScreenPrintAtelier
        onAddCustomToCart={onAddCustomToCart}
        onOpenSizing={() => navigateTo('sizing')}
        loadedConfig={loadedConfig}
        onCommissionSaved={loadCommissions}
      />

      {/* Saved Custom Commissions Backend Archive */}
      {user && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-zinc-300" />
              <h2 className="font-editorial text-2xl text-white font-normal">
                Your Saved Studio Designs
              </h2>
            </div>
            <span className="text-xs font-technical text-zinc-500 uppercase">
              {savedCommissions.length} Saved
            </span>
          </div>

          {loadingCommissions ? (
            <p className="text-xs font-technical text-zinc-500">Syncing saved commissions from Supabase...</p>
          ) : savedCommissions.length === 0 ? (
            <div className="p-6 border border-dashed border-zinc-800 text-xs font-technical text-zinc-400">
              Click "Save Design" above to store custom garment configurations and artwork in your Supabase archive.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedCommissions.map((item) => (
                <div
                  key={item.id}
                  className="p-4 bg-zinc-950 border border-zinc-800 flex flex-col justify-between space-y-4"
                >
                  <div className="flex gap-3">
                    {item.artwork_public_url ? (
                      <img
                        src={item.artwork_public_url}
                        alt={item.custom_artwork_name || 'Saved artwork'}
                        className="w-16 h-16 object-contain bg-black border border-zinc-800 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 bg-black border border-zinc-800 flex items-center justify-center text-[10px] font-technical text-zinc-500 shrink-0">
                        TEXT
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-technical uppercase tracking-widest px-2 py-0.5 border border-zinc-700 text-zinc-300">
                          {item.status.replace('_', ' ')}
                        </span>
                        <span className="font-technical text-xs text-white">
                          ${Number(item.total_price)}
                        </span>
                      </div>
                      <h3 className="font-editorial text-base text-white truncate">
                        {item.garment_type}
                      </h3>
                      <p className="text-[11px] font-technical text-zinc-400 truncate">
                        {item.garment_color} · {item.size} · {item.placement}
                      </p>
                      {item.custom_dedication_text && (
                        <p className="text-[11px] font-editorial italic text-zinc-300 truncate">
                          "{item.custom_dedication_text}"
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-900">
                    <button
                      type="button"
                      onClick={() => {
                        setLoadedConfig(recordToConfig(item));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        showToast('Loaded saved design into studio.');
                      }}
                      className="px-3 py-1.5 border border-zinc-700 hover:border-white text-[10px] font-technical uppercase tracking-wider text-white"
                    >
                      Load into Studio
                    </button>

                    {(item.status === 'draft' || item.status === 'in_bag') && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
                        title="Delete saved draft"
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
      )}
    </div>
  );
};
