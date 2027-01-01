// ============================================================
// Konteks autentikasi: memantau sesi login, memuat dokumen
// pengguna, profil musyrif, dan pengaturan aplikasi.
// ============================================================

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { getFirebase, firebaseConfigured } from '@/lib/firebase';
import type { AppUser, MusyrifProfile, AppSettings, Role } from '@/lib/types';
import { DEFAULT_APP_NAME } from '@/lib/constants';

export interface AuthCtx {
  loading: boolean;
  user: User | null;
  appUser: AppUser | null;
  profile: MusyrifProfile | null;
  settings: AppSettings | null;
  appName: string;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  loading: true,
  user: null,
  appUser: null,
  profile: null,
  settings: null,
  appName: DEFAULT_APP_NAME,
  refresh: async () => {},
  logout: async () => {}
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<MusyrifProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  const loadUserDoc = useCallback(async (u: User | null) => {
    if (!u) {
      setAppUser(null);
      setProfile(null);
      return;
    }
    try {
      const { db } = getFirebase();
      const snap = await getDoc(doc(db, 'users', u.uid));
      if (snap.exists()) {
        const d = { id: snap.id, ...(snap.data() as object) } as unknown as AppUser;
        setAppUser(d);
        if (d.role === 'musyrif') {
          const ps = await getDoc(doc(db, 'musyrif_profiles', u.uid));
          setProfile(ps.exists() ? ({ id: ps.id, ...(ps.data() as object) } as unknown as MusyrifProfile) : null);
        } else {
          setProfile(null);
        }
      } else {
        setAppUser(null);
        setProfile(null);
      }
    } catch (e) {
      console.error('[auth] gagal memuat dokumen pengguna', e);
      setAppUser(null);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const { db } = getFirebase();
      const snap = await getDoc(doc(db, 'app_settings', 'app'));
      setSettings(snap.exists() ? ({ id: snap.id, ...(snap.data() as object) } as unknown as AppSettings) : null);
    } catch {
      setSettings(null);
    }
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) {
      setLoading(false);
      setAuthReady(true);
      return;
    }
    const { auth } = getFirebase();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      void loadUserDoc(u).then(() => setLoading(false));
    });
    return () => unsub();
  }, [loadUserDoc]);

  // Dengarkan perubahan dokumen pengguna secara realtime (mis. disetujui admin)
  useEffect(() => {
    if (!user || !authReady || !firebaseConfigured) return;
    const { db } = getFirebase();
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) setAppUser({ id: snap.id, ...(snap.data() as object) } as unknown as AppUser);
      },
      () => {}
    );
    return () => unsub();
  }, [user, authReady]);

  useEffect(() => {
    if (user && appUser) void loadSettings();
  }, [user, appUser, loadSettings]);

  useEffect(() => {
    document.title = settings?.appName || DEFAULT_APP_NAME;
  }, [settings]);

  const refresh = useCallback(async () => {
    await loadUserDoc(user);
    await loadSettings();
  }, [user, loadUserDoc, loadSettings]);

  const logout = useCallback(async () => {
    try {
      const { auth } = getFirebase();
      await signOut(auth);
    } finally {
      setUser(null);
      setAppUser(null);
      setProfile(null);
    }
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      loading: loading && authReady === false ? true : loading,
      user,
      appUser,
      profile,
      settings,
      appName: settings?.appName || DEFAULT_APP_NAME,
      refresh,
      logout
    }),
    [loading, authReady, user, appUser, profile, settings, refresh, logout]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  return useContext(Ctx);
}

/** Redirect berbasis role (client-side). */
export function roleHome(role: Role | undefined): string {
  return role === 'admin' ? '/admin' : '/musyrif';
}
