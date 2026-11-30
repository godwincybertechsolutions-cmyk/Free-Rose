import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { PRODUCT_WANISA_JACKET } from '../data/products';
import { calculateCustomApparelPrice } from '../lib/customApparelPricing';
import type {
  ApparelSize,
  CartItem,
  CustomScreenPrintConfig,
  GenderType,
  Product,
} from '../types/brand';

const CART_STORAGE_KEY = 'free-rose-bag-v1';

interface CartContextType {
  cartItems: CartItem[];
  cartCount: number;
  subtotal: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (message: string) => void;
  addToCart: (
    product: Product,
    size: ApparelSize,
    gender: GenderType,
    quantity: number,
    giftMessage?: string
  ) => void;
  addCustomToCart: (config: CustomScreenPrintConfig) => void;
  updateQuantity: (id: string, delta: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

function readInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cartItems, setCartItems] = useState<CartItem[]>(readInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // If a huge base64 artwork image exceeds localStorage quota, store without raw data URL
      try {
        const compact = cartItems.map((item) =>
          item.customDetails?.customArtworkDataUrl
            ? {
                ...item,
                image: item.customDetails.artworkPublicUrl || PRODUCT_WANISA_JACKET,
                customDetails: { ...item.customDetails, customArtworkDataUrl: undefined },
              }
            : item
        );
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // Ignore storage errors
      }
    }
  }, [cartItems]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  const addToCart = useCallback(
    (
      product: Product,
      size: ApparelSize,
      gender: GenderType,
      quantity: number,
      giftMessage?: string
    ) => {
      setCartItems((prev) => {
        const existingIndex = prev.findIndex(
          (item) =>
            !item.isCustom &&
            item.productId === product.id &&
            item.size === size &&
            item.gender === gender &&
            (item.giftCardMessage || '') === (giftMessage || '')
        );

        if (existingIndex > -1) {
          return prev.map((item, idx) =>
            idx === existingIndex ? { ...item, quantity: item.quantity + quantity } : item
          );
        }

        const newItem: CartItem = {
          id: `cart-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          productId: product.id,
          productName: product.name,
          collectionName: product.collectionName,
          categoryName: product.categoryName,
          gender,
          size,
          price: product.price,
          image: product.image,
          quantity,
          inkFinish: product.screenPrintInk,
          giftCardMessage: giftMessage,
        };
        return [newItem, ...prev];
      });

      showToast(`Added "${product.name}" (${size}) to your Bag.`);
    },
    [showToast]
  );

  const addCustomToCart = useCallback(
    (config: CustomScreenPrintConfig) => {
      const pricing = calculateCustomApparelPrice(config);

      const previewImage =
        config.artworkPublicUrl || config.customArtworkDataUrl || PRODUCT_WANISA_JACKET;

      const newItem: CartItem = {
        id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        productId: 'custom-bespoke',
        productName: `Custom ${config.garmentType}`,
        collectionName: 'Custom Apparel Collection',
        categoryName: config.garmentType,
        gender: config.gender,
        size: config.size,
        price: pricing.unitPrice,
        image: previewImage,
        quantity: pricing.quantity,
        inkFinish: config.inkFinish,
        isCustom: true,
        customDetails: {
          ...config,
          unitPrice: pricing.unitPrice,
        },
        giftCardMessage: config.customDedicationText
          ? `Custom print text: "${config.customDedicationText}"`
          : undefined,
      };

      setCartItems((prev) => [newItem, ...prev]);
      setIsCartOpen(true);
      showToast(`Custom ${config.garmentType} added to your Bag.`);
    },
    [showToast]
  );

  const updateQuantity = useCallback((id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const cartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        cartCount,
        subtotal,
        isCartOpen,
        setIsCartOpen,
        toastMessage,
        showToast,
        addToCart,
        addCustomToCart,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
};
