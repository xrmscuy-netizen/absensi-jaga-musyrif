'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, UserCredential } from 'firebase/auth';
import { getFirebase, firebaseConfigured } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { Icon } from '@/components/Icon';
import { Alert, Spinner } from '@/components/ui';
import type { AppUser } from '@/lib/types';

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Email atau kata sandi salah.',
  'auth/wrong-password': 'Email atau kata sandi salah.',
  'auth/user-not-found': 'Email atau kata sandi salah.',
  'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  'auth/network-request-failed': 'Koneksi internet bermasalah. Periksa jaringan Anda.',
  'auth/invalid-email': 'Format email tidak valid.'
};

export default function LoginPage() {
  const router = useRouter();
  const { appName } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { auth, db } = getFirebase();
      const cred: UserCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!snap.exists()) {
        await auth.signOut();
        setError('Akun belum terdaftar dalam sistem. Silakan daftar sebagai musyrif atau hubungi administrator.');
        return;
      }
      const u = snap.data() as AppUser;
      if (u.status === 'menunggu' || u.status === 'ditolak' || u.status === 'nonaktif') {
        // Biarkan sesi tetap terbuka; layar status akan menjelaskan kondisi akun
        router.replace(u.role === 'admin' ? '/admin' : '/musyrif');
        return;
      }
      router.replace(u.role === 'admin' ? '/admin' : '/musyrif');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setError(AUTH_ERRORS[code] || 'Gagal masuk. Periksa koneksi lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  if (!firebaseConfigured) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <Alert tone="error" title="Konfigurasi belum lengkap">Variabel NEXT_PUBLIC_FIREBASE_* belum diisi di lingkungan.</Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">
            <Icon name="clipboard" size={30} />
          </div>
          <h1>{appName}</h1>
          <p>Masuk untuk mengakses jadwal jaga dan absensi</p>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <form onSubmit={onSubmit} className="stack">
          <label className="field">
            <span className="field-label">Email <span className="req">*</span></span>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Kata Sandi <span className="req">*</span></span>
            <input
              type={showPass ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Kata sandi"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ alignSelf: 'flex-start', border: 'none', minHeight: 30, color: 'var(--muted)' }}
              onClick={() => setShowPass((v) => !v)}
            >
              {showPass ? 'Sembunyikan' : 'Tampilkan'} kata sandi
            </button>
          </label>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? <Spinner size={18} /> : <Icon name="logout" size={18} />} Masuk
          </button>
        </form>

        <p className="auth-foot">
          Belum punya akun musyrif? <Link href="/register">Daftar di sini</Link>
        </p>
        <div className="auth-links">
          <Link href="/setup">Pengaturan awal administrator</Link>
          <Link href="/">Beranda</Link>
        </div>
      </div>
    </div>
  );
}
