'use client';

// ============================================================
// Layout area musyrif: penjaga hak akses sisi klien + shell.
// Akun menunggu/ditolak/nonaktif akan melihat layar status.
// ============================================================

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { MusyrifShell } from '@/components/Shell';
import { AccountStatusScreen } from '@/components/StatusScreen';
import { LoadingPage } from '@/components/ui';
import { InstallBanner } from '@/components/InstallPrompt';
import { firebaseConfigured } from '@/lib/firebase';

export default function MusyrifLayout({ children }: { children: React.ReactNode }) {
  const { loading, user, appUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) return <LoadingPage label="Memeriksa sesi..." />;
  if (!appUser) return <LoadingPage label="Memuat profil..." />;

  if (appUser.status !== 'aktif') {
    return (
      <>
        <AccountStatusScreen />
        <InstallBanner />
      </>
    );
  }
  if (appUser.role === 'admin') {
    router.replace('/admin');
    return <LoadingPage label="Mengalihkan..." />;
  }
  if (!firebaseConfigured) return null;

  return (
    <>
      <MusyrifShell>{children}</MusyrifShell>
      <InstallBanner />
    </>
  );
}
