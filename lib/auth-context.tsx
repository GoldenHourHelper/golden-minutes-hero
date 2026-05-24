import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { registerForPushNotificationsAsync } from './notifications';

export interface DbUser {
  id: string;
  name: string;
  role: 'general' | 'rescuer';
  available: boolean;
  notification_sound: boolean;
  lat: number | null;
  lng: number | null;
  last_location_updated_at: string | null;
  qualification_type: string | null;
  qualification_status: string | null;
  push_token?: string | null;
}

interface AuthContextType {
  session: Session | null;
  authUser: SupabaseUser | null;
  dbUser: DbUser | null;
  loading: boolean;
  authError: string | null;
  profileComplete: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  refreshDbUser: () => Promise<void>;
  updateDbUser: (updates: Partial<DbUser>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const initRef = useRef(false);

  const fetchDbUser = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error && error.code !== 'PGRST116') {
        console.warn('fetchDbUser error:', error);
      }
      if (data) {
        setDbUser(data as DbUser);
        // Register push token (no-op in Expo Go without project; harmless)
        registerForPushNotificationsAsync().then((token) => {
          if (token && (data as DbUser).push_token !== token) {
            supabase
              .from('users')
              .update({ push_token: token })
              .eq('id', userId)
              .then(() => {});
          }
        });
        return;
      }
      // Auto-create blank profile row so user can complete setup
      const { data: created } = await supabase
        .from('users')
        .insert({ id: userId, name: '', role: 'general' })
        .select('*')
        .single();
      if (created) setDbUser(created as DbUser);
    } catch (e) {
      console.warn('fetchDbUser unexpected:', e);
      setDbUser(null);
    }
  }, []);

  const refreshDbUser = useCallback(async () => {
    if (authUser) await fetchDbUser(authUser.id);
  }, [authUser, fetchDbUser]);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
        setAuthUser(data.session?.user ?? null);
        if (data.session?.user) await fetchDbUser(data.session.user.id);
      } catch (e: any) {
        setAuthError(e?.message ?? '認証初期化に失敗しました');
      } finally {
        setLoading(false);
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setAuthUser(s?.user ?? null);
      if (s?.user) {
        fetchDbUser(s.user.id);
      } else {
        setDbUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchDbUser]);

  const signUp = useCallback(async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signUp({ email, password });
      return { error: error?.message ?? null };
    } catch (e: any) {
      return { error: e.message ?? '登録に失敗しました' };
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      return { error: error?.message ?? null };
    } catch (e: any) {
      return { error: e.message ?? 'ログインに失敗しました' };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('signOut error:', e);
    }
    setDbUser(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      return { error: error?.message ?? null };
    } catch (e: any) {
      return { error: e.message ?? '送信に失敗しました' };
    }
  }, []);

  const updateDbUser = useCallback(
    async (updates: Partial<DbUser>) => {
      if (!authUser) return;
      try {
        const { error } = await supabase
          .from('users')
          .update(updates)
          .eq('id', authUser.id);
        if (error) {
          console.warn('updateDbUser error:', error);
          return;
        }
        setDbUser((prev) => (prev ? { ...prev, ...updates } : prev));
      } catch (e) {
        console.warn('updateDbUser unexpected:', e);
      }
    },
    [authUser],
  );

  const profileComplete = !!(dbUser && dbUser.name && dbUser.name.length > 0);

  return (
    <AuthContext.Provider
      value={{
        session,
        authUser,
        dbUser,
        loading,
        authError,
        profileComplete,
        signUp,
        signIn,
        signOut,
        resetPassword,
        refreshDbUser,
        updateDbUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
