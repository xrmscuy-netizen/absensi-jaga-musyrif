// ============================================================
// Layar status akun: menunggu persetujuan / ditolak / nonaktif
// ============================================================

'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Icon } from './Icon';
import { Alert } from './ui';

export function AccountStatusScreen() {
  const { appUser, logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const status = appUser?.status;

  const title =
    status === 'menunggu'
      ? 'Pendaftaran Menunggu Persetujuan'
      : status === 'ditolak'
        ? 'Pendaftaran Ditolak'
        : status === 'nonaktif'
          ? 'Akun Dinonaktifkan'
          : 'Status Akun';

  const desc =
    status === 'menunggu'
      ? 'Akun Anda sudah terdaftar dan sedang menunggu diperiksa oleh administrator. Anda akan dapat menggunakan aplikasi setelah pendaftaran disetujui.'
      : status === 'ditolak'
        ? 'Mohon maaf, pendaftaran akun Anda ditolak administrator.'
        : status === 'nonaktif'
          ? 'Akun Anda sedang dinonaktifkan. Silakan hubungi administrator untuk mengaktifkan kembali.'
          : '';

  return (
    <div className="status-screen">
      <div className="status-card card">
        <div className={`status-ico status-ico-${status || 'default'}`}>
          <Icon name={status === 'ditolak' || status === 'nonaktif' ? 'lock' : 'clock'} size={30} />
        </div>
        <h1>{title}</h1>
        <p>{desc}</p>
        {appUser?.rejectionReason ? (
          <Alert tone="error" title="Keterangan administrator:">
            {appUser.rejectionReason}
          </Alert>
        ) : null}
        <div className="status-meta">
          <span>Akun: {appUser?.email}</span>
          <span>Nama: {appUser?.displayName || '-'}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-block"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await logout();
            router.replace('/login');
          }}
        >
          <Icon name="logout" size={18} /> Keluar dari akun ini
        </button>
      </div>
    </div>
  );
}
