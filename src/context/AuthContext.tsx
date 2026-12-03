import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';

type AuthValue = {
  session: Session | null; user: User | null; loading: boolean; busy: boolean; error: string | null;
  clearError: () => void;
  signUpWithEmail: (input: { email: string; password: string; fullName: string; phone: string }) => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPhoneOtp: (phone: string) => Promise<void>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<void>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error: e }) => {
      if (!mounted) return; if (e) setError(e.message); setSession(data.session); setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);
  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { const msg = e instanceof Error ? e.message : 'Authentication failed'; setError(msg); throw e; }
    finally { setBusy(false); }
  }, []);
  const signUpWithEmail: AuthValue['signUpWithEmail'] = async ({ email, password, fullName, phone }) => {
    let needsConfirmation = false;
    await run(async () => {
      const { data, error: e } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password,
        options: { data: { full_name: fullName.trim(), phone: phone.trim() }, emailRedirectTo: 'sondestonehardware://auth/callback' },
      });
      if (e) throw e; needsConfirmation = !data.session;
    });
    return needsConfirmation;
  };
  const signInWithEmail: AuthValue['signInWithEmail'] = async (email, password) => run(async () => {
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password }); if (e) throw e;
  });
  const sendPhoneOtp: AuthValue['sendPhoneOtp'] = async (phone) => run(async () => {
    const { error: e } = await supabase.auth.signInWithOtp({ phone: phone.trim(), options: { shouldCreateUser: true } }); if (e) throw e;
  });
  const verifyPhoneOtp: AuthValue['verifyPhoneOtp'] = async (phone, token) => run(async () => {
    const { error: e } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: token.trim(), type: 'sms' }); if (e) throw e;
  });
  const signOut = async () => run(async () => { const { error: e } = await supabase.auth.signOut(); if (e) throw e; });
  const requestPasswordReset = async (email: string) => run(async () => {
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: 'sondestonehardware://auth/callback' }); if (e) throw e;
  });
  const updatePassword = async (password: string) => run(async () => { const { error: e } = await supabase.auth.updateUser({ password }); if (e) throw e; });
  const value = useMemo(() => ({ session, user: session?.user ?? null, loading, busy, error, clearError: () => setError(null), signUpWithEmail, signInWithEmail, sendPhoneOtp, verifyPhoneOtp, signOut, requestPasswordReset, updatePassword }), [session, loading, busy, error, run]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be inside AuthProvider'); return value; }
