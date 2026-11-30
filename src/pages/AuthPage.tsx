import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff, Lock, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

interface AuthPageProps {
  defaultMode?: 'login' | 'signup';
}

export const AuthPage: React.FC<AuthPageProps> = ({ defaultMode = 'login' }) => {
  const { user, signIn, signUp, isConfigured } = useAuth();
  const { setIsCartOpen, showToast } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialMode =
    searchParams.get('mode') === 'signup' || location.pathname === '/signup'
      ? 'signup'
      : defaultMode;

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const redirectTo = searchParams.get('redirect') || '/account';
  const shouldOpenBag = searchParams.get('openBag') === '1';

  useEffect(() => {
    setMode(
      searchParams.get('mode') === 'signup' || location.pathname === '/signup'
        ? 'signup'
        : defaultMode
    );
  }, [defaultMode, location.pathname, searchParams]);

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true });
      if (shouldOpenBag) {
        window.setTimeout(() => setIsCartOpen(true), 80);
      }
    }
  }, [user, navigate, redirectTo, shouldOpenBag, setIsCartOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setConfirmationMessage(null);

    if (mode === 'signup' && fullName.trim().length < 2) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        showToast('Welcome back to Free Rose.');
        navigate(redirectTo, { replace: true });
        if (shouldOpenBag) {
          window.setTimeout(() => setIsCartOpen(true), 80);
        }
      } else {
        const callbackUrl = new URL(
          import.meta.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ||
            `${window.location.origin}/auth/callback`
        );
        callbackUrl.searchParams.set('redirect', redirectTo);
        if (shouldOpenBag) callbackUrl.searchParams.set('openBag', '1');

        const result = await signUp({
          email,
          password,
          fullName,
          phone,
          defaultShippingAddress: shippingAddress,
          emailRedirectTo: callbackUrl.toString(),
        });

        if (result.needsEmailConfirmation) {
          setConfirmationMessage(
            `We sent a verification link to ${email}. Confirm your email, then sign in to complete your purchase.`
          );
        } else {
          showToast('Account created. Welcome to Free Rose.');
          navigate(redirectTo, { replace: true });
          if (shouldOpenBag) {
            window.setTimeout(() => setIsCartOpen(true), 80);
          }
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <span className="text-xs font-technical tracking-[0.3em] uppercase text-zinc-400 block">
              Free Rose Member Atelier
            </span>
            <h1 className="font-editorial text-4xl sm:text-5xl text-white font-normal leading-tight">
              {mode === 'login' ? 'Member Sign In' : 'Join the Atelier'}
            </h1>
            <p className="font-body text-sm text-zinc-400 font-light leading-relaxed">
              Sign up or sign in to complete apparel purchases, upload and save custom silkscreen designs, and track every hand-pulled commission from our Nairobi studio.
            </p>
          </div>

          <div className="border border-zinc-900 bg-zinc-950 p-6 space-y-4 text-xs font-technical">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
              <div>
                <span className="text-white uppercase tracking-wider block">Protected Checkout</span>
                <span className="text-zinc-500">Every order is tied to your verified member dossier for courier tracking &amp; authenticity certificates.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
              <div>
                <span className="text-white uppercase tracking-wider block">Saved Custom Commissions</span>
                <span className="text-zinc-500">Save custom garment drafts, store uploaded artwork securely, and reorder your 1-of-1 designs anytime.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
              <div>
                <span className="text-white uppercase tracking-wider block">Powered by Supabase Auth</span>
                <span className="text-zinc-500">Encrypted session management and row-level security for your orders and artwork.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-7 bg-zinc-950 border border-zinc-800 p-6 sm:p-10 space-y-6">
          {!isConfigured && (
            <div className="p-4 border border-amber-500/40 bg-amber-950/20 text-amber-200 text-xs font-technical leading-relaxed">
              Supabase environment variables are not detected yet. Ensure{' '}
              <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{' '}
              (or <code>VITE_SUPABASE_*</code>) are set and restart the dev server.
            </div>
          )}

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 border border-zinc-800 bg-black">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
              }}
              className={`py-3 text-xs font-technical uppercase tracking-[0.2em] transition-colors ${
                mode === 'login' ? 'bg-white text-black font-bold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
              }}
              className={`py-3 text-xs font-technical uppercase tracking-[0.2em] transition-colors ${
                mode === 'signup' ? 'bg-white text-black font-bold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {shouldOpenBag && (
            <div className="p-3.5 border border-zinc-800 bg-black text-xs font-technical text-zinc-300 flex items-center gap-2.5">
              <UserPlus className="w-4 h-4 text-white shrink-0" />
              <span>Sign in or create an account to return directly to your Bag and complete your purchase.</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 border border-red-500/50 bg-red-950/30 text-red-200 text-xs font-technical">
              {errorMessage}
            </div>
          )}

          {confirmationMessage && (
            <div className="p-4 border border-emerald-500/40 bg-emerald-950/25 text-emerald-200 text-xs font-technical flex items-start gap-2.5">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{confirmationMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block font-technical text-[11px] uppercase tracking-widest text-zinc-400">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rose Wanjiku"
                  className="w-full bg-black border border-zinc-800 px-4 py-3 text-xs font-technical text-white focus:border-white focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-technical text-[11px] uppercase tracking-widest text-zinc-400">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full bg-black border border-zinc-800 px-4 py-3 text-xs font-technical text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-technical text-[11px] uppercase tracking-widest text-zinc-400">
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full bg-black border border-zinc-800 px-4 py-3 pr-11 text-xs font-technical text-white focus:border-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-technical text-[11px] uppercase tracking-widest text-zinc-400">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 700 000 000"
                    className="w-full bg-black border border-zinc-800 px-4 py-3 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-technical text-[11px] uppercase tracking-widest text-zinc-400">
                    Default Delivery City / Address
                  </label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Westlands, Nairobi, Kenya"
                    className="w-full bg-black border border-zinc-800 px-4 py-3 text-xs font-technical text-white focus:border-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 bg-white hover:bg-zinc-200 text-black py-4 px-6 text-xs font-semibold tracking-[0.25em] uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <span>{mode === 'login' ? 'Signing In...' : 'Creating Member Account...'}</span>
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In to Free Rose' : 'Create Free Rose Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
