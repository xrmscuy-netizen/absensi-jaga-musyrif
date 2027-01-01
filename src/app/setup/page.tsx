'use client';

// ============================================================
// Setup awal: pembuatan 3 akun administrator (admin1-3) secara
// aman, dilindungi ADMIN_SETUP_TOKEN dan hanya bisa dilakukan
// satu kali dari browser.
// ============================================================

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getFirebase, firebaseConfigured } from '@/lib/firebase';
import { apiGet, apiSend } from '@/lib/client/api';
import { Icon } from '@/components/Icon';
import { Alert, Field, Spinner } from '@/components/ui';

interface SetupStatus {
  configured: boolean;
  done: boolean;
  adminCount: number;
}

interface AdminForm {
  email: string;
  password: string;
  fullName: string;
}

export default function SetupPage() {
  const router = useRouter();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [token, setToken] = useState('');
  const [admins, setAdmins] = useState<AdminForm[]>([
    { email: '', password: '', fullName: '' },
    { email: '', password: '', fullName: '' },
    { email: '', password: '', fullName: '' }
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!firebaseConfigured) return;
    apiGet<SetupStatus>('/api/setup')
      .then(setStatus)
      .catch((e) => setError(e.message));
  }, []);

  const set = (i: number, k: keyof AdminForm, v: string) =>
    setAdmins((arr) => arr.map((a, idx) => (idx === i ? { ...a, [k]: v } : a)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token.trim()) return setError('Token setup wajib diisi (nilai ADMIN_SETUP_TOKEN di Vercel).');
    for (let i = 0; i < 3; i++) {
      const a = admins[i];
      if (!a.fullName.trim() || !a.email.trim() || a.password.length < 8) {
        return setError(`Data Admin ${i + 1} belum lengkap (kata sandi minimal 8 karakter).`);
      }
    }
    const emails = admins.map((a) => a.email.trim().toLowerCase());
    if (new Set(emails).size !== 3) return setError('Email ketiga akun administrator harus berbeda.');

    setBusy(true);
    try {
      await apiSend('/api/setup', { token: token.trim(), admins: admins.map((a) => ({ email: a.email.trim(), password: a.password, fullName: a.fullName.trim() })) });
      setDone(true);
    } catch (err) {
      setError((err as Error).message || 'Setup gagal.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand">
            <div className="auth-logo" style={{ background: 'linear-gradient(150deg,#16A34A,#15803D)' }}>
              <Icon name="check" size={30} />
            </div>
            <h1>Setup Berhasil</h1>
            <p>Tiga akun administrator telah dibuat dan siap digunakan.</p>
          </div>
          <Alert tone="success" title="Penting">
            Halaman setup sekarang terkunci dan tidak dapat dipakai lagi. Simpan kredensial administrator di tempat aman.
          </Alert>
          <button type="button" className="btn btn-primary btn-block" onClick={() => router.replace('/login')}>
            Lanjut ke Halaman Masuk
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="auth-brand">
          <div className="auth-logo">
            <Icon name="lock" size={30} />
          </div>
          <h1>Pengaturan Awal Administrator</h1>
          <p>Provisioning satu kali untuk 3 akun administrator</p>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}

        {status && !status.configured ? (
          <Alert tone="warn" title="ADMIN_SETUP_TOKEN belum diatur">
            Atur variabel <strong>ADMIN_SETUP_TOKEN</strong> di Vercel (Project Settings &gt; Environment Variables) dengan
            string acak yang panjang, lalu deploy ulang sebelum menjalankan setup.
          </Alert>
        ) : null}

        {status?.done ? (
          <>
            <Alert tone="info" title="Setup sudah dilakukan">
              Akun administrator telah dibuat sebelumnya ({status.adminCount} akun). Halaman ini terkunci demi keamanan.
            </Alert>
            <Link href="/login" className="btn btn-primary btn-block">
              Lanjut ke Halaman Masuk
            </Link>
          </>
        ) : (
          <form onSubmit={submit} className="stack">
            <Field label="Token Setup (ADMIN_SETUP_TOKEN)" required>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Token rahasia dari environment variables"
                autoComplete="off"
              />
            </Field>
            {admins.map((a, i) => (
              <div key={i} className="card" style={{ boxShadow: 'none', marginBottom: 0 }}>
                <h3 style={{ marginBottom: 10 }}>Admin {i + 1}</h3>
                <div className="stack">
                  <Field label="Nama Lengkap" required>
                    <input type="text" value={a.fullName} onChange={(e) => set(i, 'fullName', e.target.value)} placeholder={`Nama admin ${i + 1}`} />
                  </Field>
                  <Field label="Email" required>
                    <input type="email" inputMode="email" value={a.email} onChange={(e) => set(i, 'email', e.target.value)} placeholder={`admin${i + 1}@pesantren.sch.id`} />
                  </Field>
                  <Field label="Kata Sandi" required hint="Minimal 8 karakter - catat dengan aman">
                    <input type="password" autoComplete="new-password" value={a.password} onChange={(e) => set(i, 'password', e.target.value)} />
                  </Field>
                </div>
              </div>
            ))}
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy || (status ? !status.configured : false)}>
              {busy ? <Spinner size={18} /> : <Icon name="lock" size={18} />} Buat Akun Administrator
            </button>
          </form>
        )}

        <div className="auth-links">
          <Link href="/login">Kembali ke Halaman Masuk</Link>
        </div>
      </div>
    </div>
  );
}
