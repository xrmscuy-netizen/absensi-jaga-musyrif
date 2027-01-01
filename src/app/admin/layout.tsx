'use client';

// ============================================================
// Layout area administrator: penjaga hak akses sisi klien +
// shell navigasi. Validasi sebenarnya tetap dilakukan di backend.
// ============================================================

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminShell } from '@/components/Shell';
import { AccountStatusScreen } from '@/components/StatusScreen';
import { LoadingPage } from '@/components/ui';
import { firebaseConfigured } from '@/lib/firebase';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { loading, user, appUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) return <LoadingPage label="Memeriksa sesi..." />;
  if (!appUser) return <LoadingPage label="Memuat profil..." />;

  if (appUser.status !== 'aktif') return <AccountStatusScreen />;
  if (appUser.role !== 'admin') {
    router.replace('/musyrif');
    return <LoadingPage label="Mengalihkan..." />;
  }
  if (!firebaseConfigured) return null;

  return <AdminShell>{children}</AdminShell>;
}
