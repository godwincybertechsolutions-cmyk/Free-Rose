import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { ProtectedRoute } from './components/ProtectedRoute';

import { HomePage } from './pages/HomePage';
import { CollectionsPage } from './pages/CollectionsPage';
import { CollectionDetailPage } from './pages/CollectionDetailPage';
import { AtelierPage } from './pages/AtelierPage';
import { SizingPage } from './pages/SizingPage';
import { AuthPage } from './pages/AuthPage';
import { AccountPage } from './pages/AccountPage';
import { NotFoundPage } from './pages/NotFoundPage';

import { Product } from './types/brand';

function AppShell() {
  const { navigateTo } = useNavigation();
  const {
    cartItems,
    cartCount,
    isCartOpen,
    setIsCartOpen,
    toastMessage,
    addToCart,
    addCustomToCart,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  return (
    <div className="min-h-screen bg-black text-white font-body selection:bg-white selection:text-black flex flex-col justify-between">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-white text-black px-5 py-3 border border-zinc-300 shadow-2xl font-technical text-xs tracking-wider uppercase animate-fade-in flex items-center gap-3">
          <span className="w-2 h-2 bg-black inline-block" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Persistent Multipage Top Bar */}
      <Navbar cartCount={cartCount} onOpenCart={() => setIsCartOpen(true)} />

      {/* Main Multipage View Router */}
      <main className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                onSelectProduct={(p) => setSelectedProduct(p)}
                onQuickAddProduct={(p) => setSelectedProduct(p)}
              />
            }
          />
          <Route
            path="/collections"
            element={
              <CollectionsPage
                onSelectProduct={(p) => setSelectedProduct(p)}
                onQuickAddProduct={(p) => setSelectedProduct(p)}
              />
            }
          />
          <Route
            path="/collections/:collectionId"
            element={
              <CollectionDetailPage
                onSelectProduct={(p) => setSelectedProduct(p)}
                onQuickAddProduct={(p) => setSelectedProduct(p)}
              />
            }
          />
          <Route
            path="/custom-apparel"
            element={<AtelierPage onAddCustomToCart={addCustomToCart} />}
          />
<<<<<<< HEAD
          <Route path="/atelier" element={<Navigate to="/custom-apparel" replace />} />
          <Route path="/lookbook" element={<LookbookPage />} />
          <Route path="/sizing" element={<SizingPage />} />
          <Route path="/auth" element={<AuthPage defaultMode="login" />} />
          <Route path="/login" element={<AuthPage defaultMode="login" />} />
          <Route path="/signup" element={<AuthPage defaultMode="signup" />} />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
=======
        )}

        {currentPage === 'sizing' && (
          <SizingPage />
        )}
>>>>>>> 4f9773030ec2c7bf35cb1c302221099358e8ae34
      </main>

      {/* Product Detail Modal */}
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={addToCart}
        onOpenSizing={() => {
          setSelectedProduct(null);
          navigateTo('sizing');
        }}
      />

      {/* Slide-over Cart & Authenticated Checkout Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearCart={clearCart}
        onOpenAtelier={() => navigateTo('atelier')}
      />

      {/* Persistent Luxury Footer */}
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <NavigationProvider>
            <AppShell />
          </NavigationProvider>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
