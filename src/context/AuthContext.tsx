import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { UserProfile } from '../types/brand';

interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  defaultShippingAddress?: string;
  emailRedirectTo?: string;
}

interface SignUpResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<Omit<UserProfile, 'id'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (authUser: User | null) => {
    if (!authUser || !isSupabaseConfigured) {
      setProfile(null);
      return;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      console.warn('[Free Rose] Could not load profile:', error.message);
      setProfile({
        id: authUser.id,
        full_name: (authUser.user_metadata?.full_name as string) || '',
        email: authUser.email || '',
        phone: '',
        default_shipping_address: '',
      });
      return;
    }

    if (data) {
      setProfile(data as UserProfile);
    } else {
      const fallbackProfile: UserProfile = {
        id: authUser.id,
        full_name: (authUser.user_metadata?.full_name as string) || '',
        email: authUser.email || '',
        phone: '',
        default_shipping_address: '',
      };
      await supabase.from('profiles').upsert(fallbackProfile, { onConflict: 'id' });
      setProfile(fallbackProfile);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      loadProfile(data.session?.user ?? null).finally(() => {
        if (isMounted) setLoading(false);
      });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      loadProfile(nextSession?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase is not configured. Add your Supabase URL and Anon Key in .env.local.');
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
  };

  const signUp = async ({
    email,
    password,
    fullName,
    phone = '',
    defaultShippingAddress = '',
    emailRedirectTo,
  }: SignUpInput): Promise<SignUpResult> => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase is not configured. Add your Supabase URL and Anon Key in .env.local.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
        emailRedirectTo:
          emailRedirectTo || `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (data.user && data.session) {
      await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          default_shipping_address: defaultShippingAddress.trim(),
        },
        { onConflict: 'id' }
      );
      await loadProfile(data.user);
      return { needsEmailConfirmation: false };
    }

    return { needsEmailConfirmation: true };
  };

  const signOut = async () => {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
    setProfile(null);
  };

  const refreshProfile = async () => {
    await loadProfile(user);
  };

  const updateProfile = async (updates: Partial<Omit<UserProfile, 'id'>>) => {
    if (!user || !isSupabaseConfigured) {
      throw new Error('You must be signed in to update your profile.');
    }

    const payload = {
      id: user.id,
      email: updates.email ?? profile?.email ?? user.email ?? '',
      full_name: updates.full_name ?? profile?.full_name ?? '',
      phone: updates.phone ?? profile?.phone ?? '',
      default_shipping_address:
        updates.default_shipping_address ?? profile?.default_shipping_address ?? '',
    };

    const { data, error } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }
    setProfile(data as UserProfile);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
