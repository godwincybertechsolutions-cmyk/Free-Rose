import type {
  CustomGarmentType,
  CustomPlacement,
  CustomScreenPrintConfig,
  InkFinish,
} from '../types/brand';

export interface GarmentSpec {
  type: CustomGarmentType;
  basePrice: number;
  fabricSpec: string;
  turnaroundDays: string;
  allowedPlacements: CustomPlacement[];
  defaultPlacement: CustomPlacement;
}

export interface InkFinishSpec {
  finish: InkFinish;
  surcharge: number;
  meshCount: string;
  summary: string;
}

export interface PlacementSpec {
  placement: CustomPlacement;
  surcharge: number;
  description: string;
}

export const GARMENT_SPECS: Record<CustomGarmentType, GarmentSpec> = {
  'Heavyweight Luxury Tee': {
    type: 'Heavyweight Luxury Tee',
    basePrice: 165,
    fabricSpec: '320 GSM Combed Ring-Spun Cotton',
    turnaroundDays: '5–7 business days',
    allowedPlacements: [
      'Oversized Back Center',
      'Left Chest Emblem',
      'Full Front Graphic',
      'Sleeve & Trouser Stamp',
    ],
    defaultPlacement: 'Oversized Back Center',
  },
  'Raw Denim Jacket': {
    type: 'Raw Denim Jacket',
    basePrice: 390,
    fabricSpec: '14oz Japanese Kurabo Selvedge Denim',
    turnaroundDays: '7–10 business days',
    allowedPlacements: [
      'Oversized Back Center',
      'Left Chest Emblem',
      'Full Front Graphic',
      'Sleeve & Trouser Stamp',
    ],
    defaultPlacement: 'Oversized Back Center',
  },
  'Selvedge Denim Trouser': {
    type: 'Selvedge Denim Trouser',
    basePrice: 295,
    fabricSpec: '14oz Raw Selvedge Twill',
    turnaroundDays: '7–10 business days',
    allowedPlacements: ['Sleeve & Trouser Stamp', 'Full Front Graphic'],
    defaultPlacement: 'Sleeve & Trouser Stamp',
  },
  'Mesh Jersey': {
    type: 'Mesh Jersey',
    basePrice: 215,
    fabricSpec: 'Double-Knit Heavyweight Athletic Mesh',
    turnaroundDays: '5–7 business days',
    allowedPlacements: [
      'Full Front Graphic',
      'Oversized Back Center',
      'Left Chest Emblem',
    ],
    defaultPlacement: 'Full Front Graphic',
  },
  'Court Shorts': {
    type: 'Court Shorts',
    basePrice: 165,
    fabricSpec: 'Heavyweight French Terry & Mesh Trim',
    turnaroundDays: '5–7 business days',
    allowedPlacements: ['Sleeve & Trouser Stamp', 'Left Chest Emblem'],
    defaultPlacement: 'Sleeve & Trouser Stamp',
  },
  'Archival Canvas': {
    type: 'Archival Canvas',
    basePrice: 680,
    fabricSpec: '420 GSM Museum-Grade Stretched Linen',
    turnaroundDays: '10–14 business days',
    allowedPlacements: ['Full Front Graphic', 'Oversized Back Center'],
    defaultPlacement: 'Full Front Graphic',
  },
};

export const INK_FINISH_SPECS: Record<InkFinish, InkFinishSpec> = {
  'High-Density 3D Puff Print': {
    finish: 'High-Density 3D Puff Print',
    surcharge: 20,
    meshCount: '110 MESH · RAISED PUFF',
    summary: 'Sculptural raised relief ink cured at 320°F for tactile depth.',
  },
  'Matte Water-Base Discharge': {
    finish: 'Matte Water-Base Discharge',
    surcharge: 0,
    meshCount: '305 MESH · ZERO-HAND FEEL',
    summary: 'Penetrates directly into cotton fibers for a breathable vintage drape.',
  },
  'Vintage Distressed Crackle': {
    finish: 'Vintage Distressed Crackle',
    surcharge: 10,
    meshCount: '156 MESH · ARCHIVAL CRACKLE',
    summary: 'Engineered crackle cure that develops organic patina with wear.',
  },
  'Silversmith Foil Shimmer': {
    finish: 'Silversmith Foil Shimmer',
    surcharge: 35,
    meshCount: '230 MESH · METALLIC FOIL',
    summary: 'Heat-bonded sterling metallic foil over high-tack silkscreen adhesive.',
  },
};

export const PLACEMENT_SPECS: Record<CustomPlacement, PlacementSpec> = {
  'Oversized Back Center': {
    placement: 'Oversized Back Center',
    surcharge: 15,
    description: '14" × 18" gallery-scale silkscreen pull across the back panel.',
  },
  'Full Front Graphic': {
    placement: 'Full Front Graphic',
    surcharge: 10,
    description: '12" × 16" statement chest-to-hem screen impression.',
  },
  'Left Chest Emblem': {
    placement: 'Left Chest Emblem',
    surcharge: 0,
    description: '4" × 4" tailored heart-side studio crest.',
  },
  'Sleeve & Trouser Stamp': {
    placement: 'Sleeve & Trouser Stamp',
    surcharge: 5,
    description: 'Precision linear print along sleeve rib or thigh panel.',
  },
};

export const DEDICATION_TEXT_SURCHARGE = 10;
export const MAX_ARTWORK_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ARTWORK_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export interface CustomPriceBreakdown {
  basePrice: number;
  inkSurcharge: number;
  placementSurcharge: number;
  dedicationSurcharge: number;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

/**
 * Computes an authoritative, deterministic price breakdown for a bespoke garment commission.
 */
export function calculateCustomApparelPrice(
  config: Pick<
    CustomScreenPrintConfig,
    'garmentType' | 'inkFinish' | 'placement' | 'customDedicationText' | 'quantity'
  >
): CustomPriceBreakdown {
  const garment = GARMENT_SPECS[config.garmentType] ?? GARMENT_SPECS['Heavyweight Luxury Tee'];
  const ink = INK_FINISH_SPECS[config.inkFinish] ?? INK_FINISH_SPECS['Matte Water-Base Discharge'];
  const placement = PLACEMENT_SPECS[config.placement] ?? PLACEMENT_SPECS['Oversized Back Center'];

  const basePrice = garment.basePrice;
  const inkSurcharge = ink.surcharge;
  const placementSurcharge = placement.surcharge;
  const dedicationSurcharge = config.customDedicationText.trim().length > 0 ? DEDICATION_TEXT_SURCHARGE : 0;
  const unitPrice = basePrice + inkSurcharge + placementSurcharge + dedicationSurcharge;
  const quantity = Math.max(1, Math.min(20, Math.floor(config.quantity || 1)));

  return {
    basePrice,
    inkSurcharge,
    placementSurcharge,
    dedicationSurcharge,
    unitPrice,
    quantity,
    totalPrice: unitPrice * quantity,
  };
}

export interface CustomValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates a custom screen-print configuration before saving or commissioning to bag.
 */
export function validateCustomApparelConfig(
  config: CustomScreenPrintConfig
): CustomValidationResult {
  const errors: string[] = [];
  const garmentSpec = GARMENT_SPECS[config.garmentType];

  if (!garmentSpec) {
    errors.push('Selected garment canvas is invalid.');
  } else if (!garmentSpec.allowedPlacements.includes(config.placement)) {
    errors.push(
      `Placement "${config.placement}" is not available for ${config.garmentType}.`
    );
  }

  const hasArtwork = Boolean(
    config.customArtworkDataUrl || config.artworkPublicUrl || config.customArtworkName.trim()
  );
  const hasText = config.customDedicationText.trim().length > 0;

  if (!hasArtwork && !hasText) {
    errors.push('Upload custom artwork or enter custom print text before commissioning.');
  }

  if (config.customDedicationText.trim().length > 48) {
    errors.push('Custom print text must be 48 characters or fewer.');
  }

  if (config.atelierNotes && config.atelierNotes.length > 300) {
    errors.push('Atelier tailoring notes must be 300 characters or fewer.');
  }

  if (!Number.isInteger(config.quantity) || config.quantity < 1 || config.quantity > 20) {
    errors.push('Commission quantity must be between 1 and 20 pieces.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
