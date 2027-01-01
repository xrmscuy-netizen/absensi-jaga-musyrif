'use client';

import React, { useEffect } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/components/Toast';
import { SwRegister } from '@/components/SwRegister';
import { Icon } from '@/components/Icon';
import { firebaseConfigured } from '@/lib/firebase';

export function Providers({ children }: { children: React.ReactNode }) {
  // Terapkan tema sebelum paint untuk menghindari kedipan
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ajm-theme');
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const theme = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
      document.documentElement.dataset.theme = theme;
    } catch {
      /* abaikan */
    }
  }, []);

  if (!firebaseConfigured) {
    return (
      <div className="auth-screen">
        <div className="auth-card firebase-missing">
          <div className="auth-brand">
            <div className="auth-logo">
              <Icon name="alert" size={30} />
            </div>
            <h1>Konfigurasi Belum Lengkap</h1>
            <p>Variabel lingkungan Firebase belum diisi</p>
          </div>
          <p className="muted" style={{ fontSize: '0.9rem' }}>
            Isi variabel <code>NEXT_PUBLIC_FIREBASE_*</code> (klien) serta <code>FIREBASE_PROJECT_ID</code>,{' '}
            <code>FIREBASE_CLIENT_EMAIL</code>, <code>FIREBASE_PRIVATE_KEY</code> (server) pada Pengaturan Environment
            Variables di Vercel, lalu deploy ulang. Panduan lengkap tersedia di berkas README.md proyek ini.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <SwRegister />
          {children}
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
