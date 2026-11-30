import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCart } from '../context/CartContext';

export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setIsCartOpen } = useCart();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;
    const code = searchParams.get('code');

    if (!code) {
      setError('This verification link is missing its sign-in code. Request a new email and try again.');
      return () => {
        isActive = false;
      };
    }

    const completeVerification = async () => {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (!isActive) return;

      if (exchangeError) {
        setError('This verification link has expired or was already used. Request a new link and try again.');
        return;
      }

      const requestedPath = searchParams.get('redirect');
      const destination = requestedPath?.startsWith('/') && !requestedPath.startsWith('//')
        ? requestedPath
        : '/account';
      navigate(destination, { replace: true });
      if (searchParams.get('openBag') === '1') {
        window.setTimeout(() => setIsCartOpen(true), 80);
      }
    };

    void completeVerification();
    return () => {
      isActive = false;
    };
  }, [navigate, searchParams, setIsCartOpen]);

  return (
    <main className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <section className="w-full max-w-md border border-zinc-800 bg-zinc-950 p-8 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border border-zinc-700 bg-black">
          {error ? <ShieldCheck className="h-5 w-5 text-zinc-400" /> : <Check className="h-5 w-5 text-white" />}
        </div>
        <div className="space-y-2">
          <h1 className="font-editorial text-3xl text-white">{error ? 'Verification Link Issue' : 'Verifying Your Member Account'}</h1>
          <p className="font-body text-sm text-zinc-400" role={error ? 'alert' : 'status'}>
            {error || 'Please wait while we securely complete your sign-in.'}
          </p>
        </div>
        {error && (
          <button
            type="button"
            onClick={() => navigate('/auth', { replace: true })}
            className="w-full border border-zinc-700 px-4 py-3 text-xs font-technical uppercase tracking-widest text-white transition-colors hover:border-white"
          >
            Return to Sign In
          </button>
        )}
      </section>
    </main>
  );
};
