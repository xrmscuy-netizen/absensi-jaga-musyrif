'use client';

// ============================================================
// Profil Musyrif: informasi pribadi, ubah kontak, tema, keluar
// ============================================================

import React, { useState } from 'react';
import { PageHeader, KeyVal, Badge, Field, Spinner, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { apiSend } from '@/lib/client/api';
import { useRouter } from 'next/navigation';
import { promptInstall, isInstallable } from '@/components/InstallPrompt';
import { useEffect } from 'react';
import { fmtDateOnly } from '@/lib/jam';

export default function ProfilPage() {
  const toast = useToast();
  const { appUser, profile, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [busy, setBusy] = useState(false);
  const [installable, setInstallable] = useState(false);

  useEffect(() => {
    setPhone(profile?.phone || '');
    setAddress(profile?.address || '');
  }, [profile]);

  useEffect(() => {
    const t = setInterval(() => setInstallable(isInstallable()), 1500);
    setInstallable(isInstallable());
    return () => clearInterval(t);
  }, []);

  async function saveContact(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiSend('/api/musyrif/profil', { phone, address }, 'PATCH');
      toast.success('Kontak berhasil diperbarui.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return <div className="loading-page"><Spinner /></div>;

  const roomNames = (profile.managedRoomIds || []).join(', ');

  return (
    <>
      <PageHeader title="Profil" desc="Informasi akun dan kontak pribadi Anda" />

      <div className="card">
        <div className="card-title">
          <h2><Icon name="user" size={18} /> Informasi Akun</h2>
          <Badge status={profile.status} />
        </div>
        <KeyVal
          items={[
            { label: 'Nama lengkap', value: profile.fullName },
            { label: 'Email', value: profile.email },
            { label: 'Nomor telepon', value: profile.phone || '-' },
            { label: 'Jenis kelamin', value: profile.gender === 'L' ? 'Laki-laki' : profile.gender === 'P' ? 'Perempuan' : '-' },
            { label: 'Alamat', value: profile.address || '-' },
            { label: 'Kamar tanggung jawab', value: roomNames || 'belum ada' },
            { label: 'Tanggal pendaftaran', value: fmtDateOnly(profile.registeredAt as never) || '-' }
          ]}
        />
      </div>

      <div className="card">
        <div className="card-title"><h2><Icon name="edit" size={18} /> Ubah Kontak Pribadi</h2></div>
        <form onSubmit={saveContact} className="stack">
          <Field label="Nomor Telepon" required>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Alamat / Informasi Tambahan">
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner size={16} /> : <Icon name="check" size={17} />} Simpan Kontak
          </button>
        </form>
        <p className="muted small mt-8">Data lain (nama, email, kamar tanggung jawab) hanya dapat diubah oleh administrator.</p>
      </div>

      <div className="card">
        <div className="card-title"><h2><Icon name="sun" size={18} /> Tampilan</h2></div>
        <Field label="Tema">
          <select value={mode} onChange={(e) => setMode(e.target.value as 'light' | 'dark' | 'system')}>
            <option value="system">Mengikuti Sistem</option>
            <option value="light">Terang (Light Mode)</option>
            <option value="dark">Gelap (Dark Mode)</option>
          </select>
        </Field>
        <p className="muted small mt-8">Preferensi tema tersimpan di perangkat ini.</p>
      </div>

      {installable ? (
        <Alert tone="info" title="Pasang aplikasi di layar utama">
          <button
            type="button"
            className="btn btn-outline btn-sm mt-8"
            onClick={async () => {
              const ok = await promptInstall();
              if (ok) toast.success('Aplikasi dipasang di layar utama.');
            }}
          >
            <Icon name="download" size={16} /> Pasang Sekarang
          </button>
        </Alert>
      ) : null}

      <div className="card">
        <button
          type="button"
          className="btn btn-danger btn-block"
          onClick={async () => {
            await logout();
            router.replace('/login');
          }}
        >
          <Icon name="logout" size={18} /> Keluar dari Akun
        </button>
      </div>
    </>
  );
}
