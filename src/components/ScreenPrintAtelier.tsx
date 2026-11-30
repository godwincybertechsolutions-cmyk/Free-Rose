import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ApparelSize,
  CustomGarmentColor,
  CustomGarmentType,
  CustomPlacement,
  CustomScreenPrintConfig,
  GenderType,
  InkFinish,
} from '../types/brand';
import {
  GARMENT_SPECS,
  INK_FINISH_SPECS,
  PLACEMENT_SPECS,
  calculateCustomApparelPrice,
  validateCustomApparelConfig,
} from '../lib/customApparelPricing';
import {
  saveCustomCommission,
  uploadCustomArtwork,
  validateArtworkFile,
} from '../services/customApparelService';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const DRAFT_STORAGE_KEY = 'free-rose-custom-draft-v1';

interface ScreenPrintAtelierProps {
  onAddCustomToCart: (config: CustomScreenPrintConfig) => void;
  onOpenSizing: () => void;
  loadedConfig?: CustomScreenPrintConfig | null;
  onCommissionSaved?: () => void;
}

const DEFAULT_CONFIG: CustomScreenPrintConfig = {
  garmentType: 'Heavyweight Luxury Tee',
  garmentColor: 'Obsidian Black',
  placement: 'Oversized Back Center',
  customArtworkName: '',
  customArtworkDataUrl: undefined,
  artworkStoragePath: undefined,
  artworkPublicUrl: undefined,
  inkFinish: 'High-Density 3D Puff Print',
  customDedicationText: '',
  atelierNotes: '',
  size: 'L',
  gender: 'unisex',
  quantity: 1,
};

export const ScreenPrintAtelier: React.FC<ScreenPrintAtelierProps> = ({
  onAddCustomToCart,
  onOpenSizing,
  loadedConfig,
  onCommissionSaved,
}) => {
  const { user } = useAuth();
  const { showToast } = useCart();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [config, setConfig] = useState<CustomScreenPrintConfig>(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_CONFIG;
  });

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isUploadingArtwork, setIsUploadingArtwork] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isCommissioning, setIsCommissioning] = useState(false);
  const [isSuccessFeedback, setIsSuccessFeedback] = useState(false);

  // Sync loaded commission from Account / Saved Gallery
  useEffect(() => {
    if (loadedConfig) {
      setConfig({
        ...DEFAULT_CONFIG,
        ...loadedConfig,
      });
      setValidationErrors([]);
      setUploadError(null);
    }
  }, [loadedConfig]);

  // Keep lightweight session draft (without huge dataURL if quota fails)
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(config));
    } catch {
      try {
        sessionStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ ...config, customArtworkDataUrl: undefined })
        );
      } catch {
        // Ignore quota errors
      }
    }
  }, [config]);

  const garmentSpec = GARMENT_SPECS[config.garmentType];
  const inkSpec = INK_FINISH_SPECS[config.inkFinish];
  const pricing = useMemo(() => calculateCustomApparelPrice(config), [config]);

  const activeArtworkPreview = config.artworkPublicUrl || config.customArtworkDataUrl;

  const handleGarmentChange = (nextGarment: CustomGarmentType) => {
    const spec = GARMENT_SPECS[nextGarment];
    const nextPlacement = spec.allowedPlacements.includes(config.placement)
      ? config.placement
      : spec.defaultPlacement;

    setConfig((prev) => ({
      ...prev,
      garmentType: nextGarment,
      placement: nextPlacement,
    }));
  };

  const handleArtworkUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;

    const fileError = validateArtworkFile(file);
    if (fileError) {
      setUploadError(fileError);
      event.currentTarget.value = '';
      return;
    }

    setUploadError(null);
    setValidationErrors([]);

    // Always read immediate local preview
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig((prev) => ({
          ...prev,
          customArtworkDataUrl: reader.result as string,
          customArtworkName: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);

    // If user is authenticated, also persist directly to Supabase Storage
    if (user) {
      setIsUploadingArtwork(true);
      try {
        const uploaded = await uploadCustomArtwork(file, user.id);
        setConfig((prev) => ({
          ...prev,
          customArtworkName: uploaded.fileName,
          artworkStoragePath: uploaded.storagePath,
          artworkPublicUrl: uploaded.publicUrl,
        }));
        showToast('Artwork uploaded securely to Free Rose Storage.');
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? `${err.message} (Using local preview in browser until storage is ready.)`
            : 'Storage upload failed; local preview active.'
        );
      } finally {
        setIsUploadingArtwork(false);
      }
    }
  };

  const handleClearArtwork = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadError(null);
    setConfig((prev) => ({
      ...prev,
      customArtworkName: '',
      customArtworkDataUrl: undefined,
      artworkStoragePath: undefined,
      artworkPublicUrl: undefined,
    }));
  };

  const handleResetStudio = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadError(null);
    setValidationErrors([]);
    setConfig(DEFAULT_CONFIG);
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  };

  const handleSaveDraft = async () => {
    const validation = validateCustomApparelConfig(config);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      return;
    }
    setValidationErrors([]);

    if (!user) {
      showToast('Sign in to save your custom design to your account.');
      navigate('/auth?redirect=/custom-apparel');
      return;
    }

    setIsSavingDraft(true);
    try {
      const saved = await saveCustomCommission(config, user.id, 'draft');
      setConfig((prev) => ({
        ...prev,
        commissionId: saved.id,
        artworkStoragePath: saved.artwork_storage_path || prev.artworkStoragePath,
        artworkPublicUrl: saved.artwork_public_url || prev.artworkPublicUrl,
      }));
      showToast('Custom design saved to your Member Dossier.');
      onCommissionSaved?.();
    } catch (err) {
      setValidationErrors([
        err instanceof Error ? err.message : 'Unable to save draft to Supabase.',
      ]);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleCommission = async () => {
    const validation = validateCustomApparelConfig(config);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      return;
    }
    setValidationErrors([]);
    setIsCommissioning(true);

    try {
      let finalConfig: CustomScreenPrintConfig = {
        ...config,
        customDedicationText: config.customDedicationText.trim(),
        atelierNotes: config.atelierNotes?.trim() || '',
        unitPrice: pricing.unitPrice,
      };

      if (user) {
        try {
          const saved = await saveCustomCommission(finalConfig, user.id, 'in_bag');
          finalConfig = {
            ...finalConfig,
            commissionId: saved.id,
            artworkStoragePath: saved.artwork_storage_path || finalConfig.artworkStoragePath,
            artworkPublicUrl: saved.artwork_public_url || finalConfig.artworkPublicUrl,
          };
          onCommissionSaved?.();
        } catch (err) {
          console.warn('[Free Rose] Commission backend sync warning:', err);
        }
      }

      onAddCustomToCart(finalConfig);
      setIsSuccessFeedback(true);
      window.setTimeout(() => setIsSuccessFeedback(false), 3000);
    } finally {
      setIsCommissioning(false);
    }
  };

  const placementContainerClass =
    config.placement === 'Left Chest Emblem'
      ? 'top-[28%] left-[53%] -translate-x-1/2 -translate-y-1/2 scale-[0.58]'
      : config.placement === 'Sleeve & Trouser Stamp'
      ? 'top-[54%] left-[63%] -translate-x-1/2 -translate-y-1/2 scale-[0.65]'
      : config.placement === 'Full Front Graphic'
      ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 scale-95'
      : 'top-[47%] left-1/2 -translate-x-1/2 -translate-y-1/2 scale-100';

  return (
    <section id="atelier" className="py-10 bg-zinc-950 border-b border-zinc-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
          <span className="text-xs font-technical tracking-[0.3em] uppercase text-zinc-500 block">
            Nairobi Silkscreen Studio · 1-of-1 Bespoke Engine
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-white font-normal text-balance">
            Craft Your Custom Apparel
          </h1>
          <p className="font-body text-sm sm:text-base text-zinc-400 font-light leading-relaxed">
            Make the garment your canvas. Upload your artwork, choose placement and silkscreen ink finish, save drafts to your account, or commission directly into your Bag.
          </p>
        </div>

        {/* 2-Column Custom Apparel Configurator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Live Screen Print Garment Visualizer */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
            <div
              className={`relative aspect-square w-full rounded-none border border-zinc-800 p-6 sm:p-8 flex flex-col items-center justify-between transition-colors duration-500 ${
                config.garmentColor === 'Obsidian Black' ? 'bg-[#0a0a0c]' : 'bg-[#e5e5e7]'
              }`}
            >
              {/* Top Spec Pill */}
              <div className="w-full flex items-center justify-between text-[10px] font-technical uppercase tracking-widest">
                <span
                  className={
                    config.garmentColor === 'Obsidian Black' ? 'text-zinc-400' : 'text-zinc-700'
                  }
                >
                  {config.garmentType} · {config.size} ({config.gender})
                </span>
                <button
                  type="button"
                  onClick={handleResetStudio}
                  className={`flex items-center gap-1 underline underline-offset-4 ${
                    config.garmentColor === 'Obsidian Black'
                      ? 'text-zinc-500 hover:text-white'
                      : 'text-zinc-600 hover:text-black'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Garment Silhouette Wireframe */}
              <div className="relative w-full h-[78%] max-w-md flex flex-col items-center justify-center">
                <svg
                  viewBox="0 0 400 400"
                  className={`w-full h-full drop-shadow-2xl transition-colors duration-500 ${
                    config.garmentColor === 'Obsidian Black'
                      ? 'text-zinc-900 fill-zinc-950 stroke-zinc-800'
                      : 'text-zinc-100 fill-zinc-200 stroke-zinc-300'
                  }`}
                  strokeWidth="1.5"
                >
                  {config.garmentType === 'Raw Denim Jacket' ? (
                    <path d="M 120 70 L 160 50 L 240 50 L 280 70 L 360 140 L 320 180 L 290 145 L 290 350 L 110 350 L 110 145 L 80 180 L 40 140 Z" />
                  ) : config.garmentType === 'Selvedge Denim Trouser' ? (
                    <path d="M 130 60 L 270 60 L 260 360 L 210 360 L 200 170 L 190 360 L 140 360 Z" />
                  ) : config.garmentType === 'Court Shorts' ? (
                    <path d="M 120 70 L 280 70 L 290 260 L 220 260 L 200 160 L 180 260 L 110 260 Z" />
                  ) : config.garmentType === 'Mesh Jersey' ? (
                    <path d="M 130 50 L 170 50 L 200 90 L 230 50 L 270 50 L 310 130 L 280 140 L 270 120 L 270 350 L 130 350 L 130 120 L 120 140 L 90 130 Z" />
                  ) : config.garmentType === 'Archival Canvas' ? (
                    <rect x="70" y="40" width="260" height="320" rx="2" />
                  ) : (
                    <path d="M 120 70 Q 200 95 280 70 L 350 140 L 305 180 L 280 145 L 280 355 L 120 355 L 120 145 L 95 180 L 50 140 Z" />
                  )}
                </svg>

                {/* Silkscreen Ink Render on Garment */}
                <div
                  className={`absolute flex flex-col items-center justify-center text-center p-2 transition-all duration-300 pointer-events-none ${placementContainerClass}`}
                >
                  <div
                    className={`relative my-1 transition-transform duration-300 ${
                      config.inkFinish === 'High-Density 3D Puff Print'
                        ? 'scale-105 screen-print-puff'
                        : config.inkFinish === 'Vintage Distressed Crackle'
                        ? 'opacity-85 screen-print-crackle'
                        : config.inkFinish === 'Silversmith Foil Shimmer'
                        ? 'brightness-125 drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]'
                        : 'screen-print-discharge'
                    }`}
                  >
                    {activeArtworkPreview ? (
                      <img
                        src={activeArtworkPreview}
                        alt={`Preview of ${config.customArtworkName || 'custom artwork'}`}
                        className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                      />
                    ) : (
                      <div
                        className={`w-28 h-28 sm:w-32 sm:h-32 border border-dashed flex items-center justify-center px-3 text-[10px] font-technical uppercase tracking-widest ${
                          config.garmentColor === 'Obsidian Black'
                            ? 'border-zinc-500 text-zinc-400'
                            : 'border-zinc-500 text-zinc-600'
                        }`}
                      >
                        Upload artwork or add text
                      </div>
                    )}
                  </div>

                  {config.customDedicationText && (
                    <span
                      className={`font-editorial tracking-[0.2em] uppercase text-xs font-semibold max-w-[180px] leading-tight mt-1 ${
                        config.garmentColor === 'Obsidian Black' ? 'text-white' : 'text-black'
                      }`}
                    >
                      {config.customDedicationText}
                    </span>
                  )}

                  <span
                    className={`font-technical text-[9px] tracking-widest uppercase mt-1.5 opacity-60 ${
                      config.garmentColor === 'Obsidian Black' ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    {config.placement}
                  </span>
                </div>
              </div>

              {/* Bottom Visualizer Spec Bar */}
              <div
                className={`w-full flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[10px] font-technical tracking-wider ${
                  config.garmentColor === 'Obsidian Black'
                    ? 'border-zinc-800 text-zinc-400'
                    : 'border-zinc-300 text-zinc-700'
                }`}
              >
                <span>{inkSpec.meshCount}</span>
                <span>EST. TURNAROUND: {garmentSpec.turnaroundDays.toUpperCase()}</span>
              </div>
            </div>

            {/* Fabric Spec Strip */}
            <div className="p-4 bg-black border border-zinc-900 text-xs font-technical text-zinc-400 flex items-center justify-between">
              <span>BASE MATERIAL</span>
              <span className="text-zinc-200">{garmentSpec.fabricSpec}</span>
            </div>
          </div>

          {/* Right Column: Interactive Configuration Form */}
          <div className="lg:col-span-6 space-y-8">
            {/* Step 01: Garment Type */}
            <div className="space-y-3">
              <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase">
                01. Select Garment Canvas
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(GARMENT_SPECS) as CustomGarmentType[]).map((item) => {
                  const spec = GARMENT_SPECS[item];
                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() => handleGarmentChange(item)}
                      className={`py-2.5 px-3 text-xs tracking-wider text-left border transition-all ${
                        config.garmentType === item
                          ? 'border-white bg-white text-black font-semibold'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <span className="block">{item}</span>
                      <span
                        className={`text-[10px] font-technical ${
                          config.garmentType === item ? 'text-zinc-700' : 'text-zinc-500'
                        }`}
                      >
                        From ${spec.basePrice}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 02: Base Garment Shade */}
            <div className="space-y-3">
              <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase">
                02. Garment Palette (Pure Monochrome)
              </label>
              <div className="flex flex-wrap gap-4">
                {(['Obsidian Black', 'Chalk White'] as CustomGarmentColor[]).map((color) => (
                  <button
                    type="button"
                    key={color}
                    onClick={() => setConfig((prev) => ({ ...prev, garmentColor: color }))}
                    className={`flex items-center gap-3 py-2.5 px-4 border text-xs tracking-widest uppercase transition-all ${
                      config.garmentColor === color
                        ? 'border-white bg-zinc-900 text-white font-medium ring-1 ring-white'
                        : 'border-zinc-800 bg-black text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-none border ${
                        color === 'Obsidian Black'
                          ? 'bg-black border-zinc-700'
                          : 'bg-white border-zinc-300'
                      }`}
                    />
                    <span>{color}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Step 03: Screen Print Placement */}
            <div className="space-y-3">
              <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase">
                03. Silkscreen Placement ({garmentSpec.allowedPlacements.length} Available)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {garmentSpec.allowedPlacements.map((p: CustomPlacement) => {
                  const pSpec = PLACEMENT_SPECS[p];
                  return (
                    <button
                      type="button"
                      key={p}
                      onClick={() => setConfig((prev) => ({ ...prev, placement: p }))}
                      className={`py-2.5 px-3 text-xs tracking-wider text-left border transition-all ${
                        config.placement === p
                          ? 'border-white bg-white text-black font-semibold'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>{p}</span>
                        <span className="font-technical text-[10px]">
                          {pSpec.surcharge > 0 ? `+$${pSpec.surcharge}` : 'Included'}
                        </span>
                      </div>
                      <span
                        className={`block text-[10px] mt-0.5 ${
                          config.placement === p ? 'text-zinc-700' : 'text-zinc-500'
                        }`}
                      >
                        {pSpec.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 04: Custom Artwork Upload */}
            <div className="space-y-3">
              <label
                htmlFor="custom-artwork"
                className="block font-technical text-xs tracking-widest text-zinc-400 uppercase"
              >
                04. Add Your Own Design
              </label>
              <p className="text-xs text-zinc-500">
                Upload artwork to preview and persist to Supabase Storage. PNG, JPG, WebP, or GIF up to 5 MB.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="custom-artwork"
                  className="cursor-pointer inline-flex items-center gap-2 border border-zinc-700 bg-zinc-900 hover:border-white px-4 py-2.5 text-xs font-technical uppercase tracking-wider text-white transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {isUploadingArtwork
                      ? 'Uploading to Storage...'
                      : config.customArtworkName
                      ? 'Replace Artwork'
                      : 'Choose Artwork File'}
                  </span>
                </label>

                <input
                  ref={fileInputRef}
                  id="custom-artwork"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleArtworkUpload}
                  className="sr-only"
                />

                {config.customArtworkName && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-black border border-zinc-800 text-xs font-technical text-zinc-300">
                    <span className="truncate max-w-[180px]">{config.customArtworkName}</span>
                    {config.artworkPublicUrl && (
                      <span className="text-[10px] text-emerald-400 uppercase">Synced</span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearArtwork}
                      className="text-zinc-500 hover:text-red-400"
                      aria-label="Remove uploaded artwork"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="p-3 border border-red-500/40 bg-red-950/20 text-red-200 text-xs font-technical flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Step 05: Silkscreen Ink Finish (Restored!) */}
            <div className="space-y-3">
              <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase">
                05. Silkscreen Ink Finish
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(INK_FINISH_SPECS) as InkFinish[]).map((finish) => {
                  const spec = INK_FINISH_SPECS[finish];
                  return (
                    <button
                      type="button"
                      key={finish}
                      onClick={() => setConfig((prev) => ({ ...prev, inkFinish: finish }))}
                      className={`p-3 text-left border transition-all ${
                        config.inkFinish === finish
                          ? 'border-white bg-white text-black'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{finish}</span>
                        <span className="font-technical text-[10px]">
                          {spec.surcharge > 0 ? `+$${spec.surcharge}` : 'Included'}
                        </span>
                      </div>
                      <span
                        className={`block text-[10px] mt-1 ${
                          config.inkFinish === finish ? 'text-zinc-700' : 'text-zinc-500'
                        }`}
                      >
                        {spec.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 06: Custom Print Text, Notes & Gender */}
            <div className="space-y-4 pt-2">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-technical text-xs tracking-widest text-zinc-400 uppercase">
                    06. Optional Custom Print Text
                  </label>
                  <span className="text-[10px] font-technical text-zinc-500">
                    {config.customDedicationText.length}/48 ·{' '}
                    {pricing.dedicationSurcharge > 0 ? `+$${pricing.dedicationSurcharge}` : '+$10 if added'}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={48}
                  value={config.customDedicationText}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, customDedicationText: e.target.value }))
                  }
                  placeholder="Add text to print (optional)"
                  className="w-full bg-black border border-zinc-800 px-4 py-3 text-xs tracking-widest text-white uppercase focus:border-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase mb-1.5">
                  Atelier Production Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={config.atelierNotes || ''}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, atelierNotes: e.target.value }))
                  }
                  placeholder="Exact positioning instructions, distress level, or gift dedication notes..."
                  className="w-full bg-black border border-zinc-800 px-4 py-2.5 text-xs text-white focus:border-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-technical text-xs tracking-widest text-zinc-400 uppercase mb-1.5">
                  Gender Tailoring
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['unisex', 'ladies', 'men'] as GenderType[]).map((g) => (
                    <button
                      type="button"
                      key={g}
                      onClick={() => setConfig((prev) => ({ ...prev, gender: g }))}
                      className={`py-2 text-[11px] uppercase tracking-wider border text-center ${
                        config.gender === g
                          ? 'border-white bg-white text-black font-semibold'
                          : 'border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 07: Sizing & Quantity */}
            <div className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-technical text-xs tracking-widest text-zinc-400 uppercase">
                    07. Select Size &amp; Quantity
                  </label>
                  <button
                    type="button"
                    onClick={onOpenSizing}
                    className="font-technical text-[11px] text-zinc-400 hover:text-white underline underline-offset-4 tracking-wider uppercase"
                  >
                    View Measurements
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {(['S', 'M', 'L', 'XL'] as ApparelSize[]).map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setConfig((prev) => ({ ...prev, size: s }))}
                      className={`py-3 text-center border font-technical text-xs tracking-widest transition-all ${
                        config.size === s
                          ? 'border-white bg-white text-black font-bold'
                          : 'border-zinc-800 bg-black text-zinc-400 hover:border-zinc-700 hover:text-white'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between p-3 bg-black border border-zinc-800">
                <span className="font-technical text-xs uppercase tracking-wider text-zinc-400">
                  Commission Quantity
                </span>
                <div className="flex items-center border border-zinc-800 bg-zinc-950">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, quantity: Math.max(1, prev.quantity - 1) }))
                    }
                    className="p-2 text-zinc-400 hover:text-white"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-4 font-technical text-xs text-white tabular-nums">
                    {config.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, quantity: Math.min(20, prev.quantity + 1) }))
                    }
                    className="p-2 text-zinc-400 hover:text-white"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Validation Errors */}
            {validationErrors.length > 0 && (
              <div className="p-4 border border-red-500/50 bg-red-950/30 text-red-200 text-xs font-technical space-y-1">
                {validationErrors.map((err) => (
                  <div key={err} className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Commission Summary & Order CTA */}
            <div className="pt-6 border-t border-zinc-800 space-y-4">
              <div className="p-4 bg-black border border-zinc-900 space-y-1.5 text-xs font-technical">
                <div className="flex justify-between text-zinc-400">
                  <span>{config.garmentType} Base</span>
                  <span className="text-zinc-200">${pricing.basePrice}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Ink ({config.inkFinish})</span>
                  <span className="text-zinc-200">
                    {pricing.inkSurcharge > 0 ? `+$${pricing.inkSurcharge}` : 'Included'}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Placement ({config.placement})</span>
                  <span className="text-zinc-200">
                    {pricing.placementSurcharge > 0 ? `+$${pricing.placementSurcharge}` : 'Included'}
                  </span>
                </div>
                {pricing.dedicationSurcharge > 0 && (
                  <div className="flex justify-between text-zinc-400">
                    <span>Custom Print Text</span>
                    <span className="text-zinc-200">+${pricing.dedicationSurcharge}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-zinc-900">
                  <span className="text-white uppercase tracking-wider">
                    Total ({pricing.quantity} {pricing.quantity === 1 ? 'Piece' : 'Pieces'})
                  </span>
                  <span className="font-technical text-2xl tabular-nums text-white font-bold">
                    ${pricing.totalPrice}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSavingDraft || isUploadingArtwork}
                  className="sm:col-span-5 border border-zinc-700 hover:border-white text-white py-4 px-4 text-xs font-technical tracking-widest uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{isSavingDraft ? 'Saving...' : 'Save Design'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCommission}
                  disabled={isCommissioning || isUploadingArtwork}
                  className="sm:col-span-7 bg-white text-black hover:bg-zinc-200 transition-colors py-4 px-6 text-xs font-semibold tracking-[0.2em] uppercase flex items-center justify-center gap-3 focus:outline-none focus:ring-1 focus:ring-white disabled:opacity-50"
                >
                  {isSuccessFeedback ? (
                    <>
                      <Check className="w-4 h-4 text-black" />
                      <span>Added to Bag</span>
                    </>
                  ) : isCommissioning ? (
                    <span>Syncing Commission...</span>
                  ) : (
                    <>
                      <span>Commission Custom Piece</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
