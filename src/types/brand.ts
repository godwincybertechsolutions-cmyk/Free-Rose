export type CollectionId =
  | 'custom'
  | 'wanisa'
  | 'mashujaa'
  | 'kenyan-culture'
  | 'creative-art'
  | 'athletes'
  | 'denim-tears'
  | 'off-white'
  | 'chrome-hearts'
  | 'hba'
  | 'lv'
  | 'ralph-lauren';

export type CategoryId =
  | 'canvas-paintings'
  | 'shorts'
  | 'jerseys'
  | 'ts'
  | 'denim-trousers'
  | 'denim-jackets';

export type GenderType = 'unisex' | 'men' | 'ladies';

export type ApparelSize = 'S' | 'M' | 'L' | 'XL';

export type InkFinish =
  | 'High-Density 3D Puff Print'
  | 'Matte Water-Base Discharge'
  | 'Vintage Distressed Crackle'
  | 'Silversmith Foil Shimmer';

export type CustomGarmentType =
  | 'Heavyweight Luxury Tee'
  | 'Raw Denim Jacket'
  | 'Selvedge Denim Trouser'
  | 'Mesh Jersey'
  | 'Court Shorts'
  | 'Archival Canvas';

export type CustomGarmentColor = 'Obsidian Black' | 'Chalk White';

export type CustomPlacement =
  | 'Oversized Back Center'
  | 'Left Chest Emblem'
  | 'Full Front Graphic'
  | 'Sleeve & Trouser Stamp';

export type CommissionStatus =
  | 'draft'
  | 'in_bag'
  | 'submitted'
  | 'in_production'
  | 'completed'
  | 'cancelled';

export interface Product {
  id: string;
  name: string;
  collectionId: CollectionId;
  collectionName: string;
  category: CategoryId;
  categoryName: string;
  gender: GenderType;
  availableSizes: ApparelSize[];
  price: number;
  description: string;
  screenPrintStory: string;
  fabricDetails: string;
  screenPrintInk: InkFinish;
  image: string;
  secondaryAngleImage?: string;
  isFeatured?: boolean;
  editionLimit?: string;
}

export interface CustomScreenPrintConfig {
  commissionId?: string;
  garmentType: CustomGarmentType;
  garmentColor: CustomGarmentColor;
  placement: CustomPlacement;
  customArtworkName: string;
  customArtworkDataUrl?: string;
  artworkStoragePath?: string;
  artworkPublicUrl?: string;
  inkFinish: InkFinish;
  customDedicationText: string;
  atelierNotes?: string;
  size: ApparelSize;
  gender: GenderType;
  quantity: number;
  unitPrice?: number;
}

export interface CustomCommissionRecord {
  id: string;
  user_id: string;
  garment_type: CustomGarmentType;
  garment_color: CustomGarmentColor;
  placement: CustomPlacement;
  ink_finish: InkFinish;
  size: ApparelSize;
  gender: GenderType;
  custom_artwork_name: string;
  artwork_storage_path: string | null;
  artwork_public_url: string | null;
  custom_dedication_text: string;
  atelier_notes: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  status: CommissionStatus;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  collectionName: string;
  categoryName: string;
  gender: GenderType;
  size: ApparelSize;
  price: number;
  image: string;
  quantity: number;
  inkFinish?: string;
  giftCardMessage?: string;
  isCustom?: boolean;
  customDetails?: CustomScreenPrintConfig;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  default_shipping_address: string;
  created_at?: string;
  updated_at?: string;
}

export interface OrderItemRecord {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  collection_name: string;
  category_name: string;
  gender: GenderType;
  size: ApparelSize;
  quantity: number;
  unit_price: number;
  ink_finish: string | null;
  gift_card_message: string | null;
  is_custom: boolean;
  custom_commission_id: string | null;
  custom_details: CustomScreenPrintConfig | null;
}

export type PaymentProvider = 'stripe' | 'daraja';

export type PaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refunded';

export interface OrderRecord {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  shipping_address: string;
  shipping_phone: string | null;
  order_notes: string | null;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  status: string;
  payment_provider?: PaymentProvider | null;
  payment_status?: PaymentStatus;
  payment_reference?: string | null;
  payment_currency?: string;
  payment_amount?: number | null;
  paid_at?: string | null;
  created_at: string;
  order_items?: OrderItemRecord[];
}
