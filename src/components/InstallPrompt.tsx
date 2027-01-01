// ============================================================
// PWA: mendorong pengguna memasang aplikasi di layar utama HP
// ============================================================

'use client';

import React, { useEffect, useState } from 'react';
import { Icon } from './Icon';

interface BIPEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

let deferredPrompt: BIPEvent | null = null;

export function isInstallable(): boolean {
  return deferredPrompt !== null;
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return choice.outcome === 'accepted';
}

export function InstallBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BIPEvent;
      try {
        if (localStorage.getItem('ajm-install-dismissed') === '1') return;
      } catch {
        /* abaikan */
      }
      setShow(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', () => setShow(false));
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!show) return null;

  return (
    <div className="install-banner">
      <div>
        <strong>Pasang aplikasi</strong>
        <span>Tambahkan ke layar utama HP agar lebih cepat diakses.</span>
      </div>
      <div className="install-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={async () => {
            await promptInstall();
            setShow(false);
          }}
        >
          Pasang
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            try {
              localStorage.setItem('ajm-install-dismissed', '1');
            } catch {
              /* abaikan */
            }
            setShow(false);
          }}
        >
          Nanti
        </button>
      </div>
      <span className="install-ico">
        <Icon name="download" size={20} />
      </span>
    </div>
  );
}
