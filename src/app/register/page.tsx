'use client';

// ============================================================
// Registrasi mandiri musyrif.
// Alur: isi formulir (draf tersimpan otomatis) -> akun dibuat ->
// data pendaftaran berstatus MENUNGGU PERSAYUAN -> admin menyetujui.
// ============================================================

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirebase, firebaseConfigured } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { apiSend } from '@/lib/client/api';
import { useFormDraft, useAction } from '@/lib/client/hooks';
import { Icon } from '@/components/Icon';
import { Alert, Field, Spinner } from '@/components/ui';

interface RegForm {
  fullName: string;
  email: string;
  password: string;
  password2: string;
  phone: string;
  gender: '' | 'L' | 'P';
  address: string;
}

const EMPTY: RegForm = { fullName: '', email: '', password: '', password2: '', phone: '', gender: '', address: '' };

const AUTH_ERRORS: Record<string, string> = {
  'auth/email-already-in-use': 'Email sudah digunakan akun lain. Gunakan email lain atau login.',
  'auth/weak-password': 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter.',
  'auth/invalid-email': 'Format email tidak valid.',
  'auth/network-request-failed': 'Koneksi internet bermasalah. Periksa jaringan Anda.'
};

export default function RegisterPage() {
  const router = useRouter();
  const { user, appUser, loading, logout } = useAuth();
  const { draft, loaded } = useFormDraft<RegForm>('register');
  const { run } = useAction();
  const [form, setForm] = useState<RegForm>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [hasDoc, setHasDoc] = useState<boolean | null>(null);

  // Pulihkan draf
  useEffect(() => {
    if (loaded && draft) setForm((f) => ({ ...f, ...draft, password: '', password2: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Simpan draf setiap perubahan (tanpa kata sandi)
  useEffect(() => {
    if (loaded && !done) {
      const { password: _p, password2: _q, ...safe } = form;
      try {
        localStorage.setItem('ajm-draft-register', JSON.stringify(safe));
      } catch {
        /* abaikan */
      }
    }
  }, [form, loaded, done]);

  // Jika sudah login tapi dokumen users belum ada (pendaftaran terputus), izinkan lanjut tanpa buat akun baru
  useEffect(() => {
    if (loading) return;
    if (user && appUser) {
      setHasDoc(true);
    } else if (user && !appUser) {
      setHasDoc(false);
      setForm((f) => ({ ...f, email: user.email || '' }));
    } else {
      setHasDoc(null);
    }
  }, [loading, user, appUser]);

  // Sudah terdaftar (punya dokumen) -> jika status menunggu/ditolak tampilkan layar status via route guard
  useEffect(() => {
    if (hasDoc && appUser && appUser.role === 'musyrif') {
      router.replace('/musyrif');
    }
  }, [hasDoc, appUser, router]);

  const set = (k: keyof RegForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError('Nama lengkap wajib diisi.');
    if (!form.email.trim()) return setError('Email wajib diisi.');
    if (!hasDoc) {
      if (form.password.length < 8) return setError('Kata sandi minimal 8 karakter.');
      if (form.password !== form.password2) return setError('Konfirmasi kata sandi tidak sama.');
    }
    if (!form.phone.trim()) return setError('Nomor telepon wajib diisi.');

    setBusy(true);
    try {
      const { auth } = getFirebase();
      let idToken: string;
      if (user && !hasDoc) {
        idToken = await user.getIdToken(true);
      } else if (!user) {
        const cred = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password);
        idToken = await cred.user.getIdToken(true);
      } else {
        throw new Error('Akun sudah terdaftar.');
      }
      await apiSend('/api/register', {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        gender: form.gender,
        address: form.address.trim()
      });
      try {
        localStorage.removeItem('ajm-draft-register');
      } catch {
        /* abaikan */
      }
      setDone(true);
      await logout();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setError((err as Error).message || AUTH_ERRORS[code] || 'Gagal mendaftar. Coba lagi.');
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
            <h1>Pendaftaran Terkirim</h1>
            <p>Data Anda sedang menunggu persetujuan administrator.</p>
          </div>
          <Alert tone="info" title="Langkah selanjutnya">
            Administrator akan memeriksa data pendaftaran Anda. Setelah disetujui, Anda dapat masuk menggunakan email dan
            kata sandi yang sudah dibuat.
          </Alert>
          <button type="button" className="btn btn-primary btn-block" onClick={() => router.replace('/login')}>
            Kembali ke Halaman Masuk
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ maxWidth: 460 }}>
        <div className="auth-brand">
          <div className="auth-logo">
            <Icon name="user-check" size={30} />
          </div>
          <h1>Pendaftaran Musyrif</h1>
          <p>Isi data diri untuk mendaftar sebagai musyrif</p>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}
        {!hasDoc ? (
          <Alert tone="info" title="Catatan">
            Pendaftaran harus disetujui administrator sebelum akun dapat digunakan.
          </Alert>
        ) : (
          <Alert tone="warn" title="Melanjutkan pendaftaran">
            Akun email sudah dibuat sebelumnya tetapi data pendaftaran belum lengkap. Lengkapi data di bawah tanpa perlu
            membuat akun baru.
          </Alert>
        )}

        <form onSubmit={submit} className="stack">
          <Field label="Nama Lengkap" required>
            <input type="text" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder="Nama lengkap sesuai identitas" />
          </Field>
          <Field label="Email" required>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={form.email}
              disabled={Boolean(user && !hasDoc)}
              onChange={(e) => set('email', e.target.value)}
              placeholder="nama@email.com"
            />
          </Field>
          {!hasDoc ? (
            <div className="form-grid">
              <Field label="Kata Sandi" required hint="Minimal 8 karakter">
                <input type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} />
              </Field>
              <Field label="Ulangi Kata Sandi" required>
                <input type="password" autoComplete="new-password" value={form.password2} onChange={(e) => set('password2', e.target.value)} />
              </Field>
            </div>
          ) : null}
          <div className="form-grid">
            <Field label="Nomor Telepon" required>
              <input type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="08xxxxxxxxxx" />
            </Field>
            <Field label="Jenis Kelamin" hint="Opsional">
              <select value={form.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">- Pilih (opsional) -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </Field>
          </div>
          <Field label="Alamat / Informasi Tambahan" hint="Opsional">
            <textarea value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Alamat domisili atau keterangan lain" />
          </Field>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? <Spinner size={18} /> : <Icon name="user-check" size={18} />} Kirim Pendaftaran
          </button>
        </form>

        <p className="auth-foot">
          Sudah punya akun? <Link href="/login">Masuk</Link>
        </p>
      </div>
    </div>
  );
}
