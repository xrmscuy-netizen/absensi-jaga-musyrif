// ============================================================
// Registrasi Service Worker untuk PWA (hanya produksi)
// ============================================================

'use client';

import React, { useEffect } from 'react';

export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* SW opsional - abaikan kegagalan */
      });
    }
  }, []);
  return null;
}
