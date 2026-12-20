import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createClient } from '@supabase/supabase-js';
import { api, BootstrapResponse } from './api';
import { HAS_SUPABASE_CONFIG, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { clearStoredToken, getStoredToken, setStoredToken } from './storage';

const supabase = HAS_SUPABASE_CONFIG
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

type AuthCtx = {
  token: string | null;
  ready: boolean;
  bootstrap: BootstrapResponse | undefined;
  isLoading: boolean;
  isRefetching: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  createGuest: (displayName: string) => Promise<{ recoveryCode: string }>;
  recoverAccount: (recoveryCode: string) => Promise<{ recoveryCode: string }>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, referralCode?: string) => Promise<{ needsVerification: boolean }>;
  verifyEmailOtp: (email: string, code: string, referralCode?: string) => Promise<void>;
  sendVerifyEmailOtp: (email: string) => Promise<void>;
  confirmVerifyEmailOtp: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getStoredToken()
      .then((t) => setToken(t))
      .finally(() => setReady(true));
  }, []);

  const query = useQuery({
    queryKey: ['bootstrap', token],
    queryFn: () => api.bootstrap(token),
    enabled: ready,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  async function saveSession(nextToken: string) {
    await setStoredToken(nextToken);
    setToken(nextToken);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  }

  async function refresh() {
    await query.refetch();
  }

  async function createGuest(displayName: string) {
    const res = await api.initGuest(displayName);
    await saveSession(res.token);
    return { recoveryCode: res.recovery_code };
  }

  async function recoverAccount(recoveryCode: string) {
    const res = await api.recover(recoveryCode);
    await saveSession(res.token);
    return { recoveryCode: res.recovery_code };
  }

  async function signInEmail(email: string, password: string) {
    if (!supabase) {
      throw new Error('Supabase env belum diatur di mobile/.env');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.session?.access_token) {
      throw new Error(error?.message || 'Email atau kata sandi salah.');
    }
    const res = await api.exchangeSupabaseLogin(data.session.access_token, token);
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await saveSession(res.token);
  }

  async function signUpEmail(email: string, password: string, referralCode?: string) {
    if (!supabase) {
      throw new Error('Supabase env belum diatur di mobile/.env');
    }
    const cleanRef = referralCode?.trim().toUpperCase() || undefined;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: cleanRef ? { data: { referral_code: cleanRef } } : undefined,
    });
    if (error) throw new Error(error.message);
    if (data.session?.access_token) {
      const res = await api.exchangeSupabaseLogin(data.session.access_token, token, cleanRef);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      await saveSession(res.token);
      return { needsVerification: false };
    }
    return { needsVerification: true };
  }

  async function verifyEmailOtp(email: string, code: string, referralCode?: string) {
    if (!supabase) {
      throw new Error('Supabase env belum diatur di mobile/.env');
    }
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'signup',
    });
    if (error || !data.session?.access_token) {
      throw new Error(error?.message || 'Kode verifikasi salah atau kedaluwarsa.');
    }
    const res = await api.exchangeSupabaseLogin(
      data.session.access_token,
      token,
      referralCode?.trim().toUpperCase() || undefined,
    );
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await saveSession(res.token);
  }

  async function sendVerifyEmailOtp(email: string) {
    if (!supabase) throw new Error('Supabase env belum diatur di mobile/.env');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false },
    });
    if (error) throw new Error(error.message);
  }

  async function confirmVerifyEmailOtp(email: string, code: string) {
    if (!supabase) throw new Error('Supabase env belum diatur di mobile/.env');
    if (!token) throw new Error('Sesi tidak ditemukan.');
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    if (error || !data.session?.access_token) {
      throw new Error(error?.message || 'Kode verifikasi salah atau kedaluwarsa.');
    }
    await api.confirmEmailVerify(data.session.access_token, token);
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  }

  async function logout() {
    await api.logout(token).catch(() => {});
    await clearStoredToken();
    setToken(null);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  }

  return (
    <Ctx.Provider
      value={{
        token,
        ready,
        bootstrap: query.data,
        isLoading: !ready || query.isLoading,
        isRefetching: query.isRefetching,
        error: query.error instanceof Error ? query.error : null,
        refresh,
        createGuest,
        recoverAccount,
        signInEmail,
        signUpEmail,
        verifyEmailOtp,
        sendVerifyEmailOtp,
        confirmVerifyEmailOtp,
        logout,
      }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

