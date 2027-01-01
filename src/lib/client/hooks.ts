// ============================================================
// Hook klien: draft formulir (localStorage), geolokasi, aksi async
// ============================================================

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Simpan draf formulir di localStorage agar penginputan bertahap tidak hilang. */
export function useFormDraft<T extends object>(key: string) {
  const storageKey = `ajm-draft-${key}`;
  const [draft, setDraft] = useState<Partial<T> | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setDraft(JSON.parse(raw) as Partial<T>);
    } catch {
      /* abaikan */
    }
    setLoaded(true);
  }, [storageKey]);

  const save = useCallback(
    (data: Partial<T>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch {
        /* abaikan */
      }
    },
    [storageKey]
  );

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* abaikan */
    }
    setDraft(null);
  }, [storageKey]);

  return { draft, save, clear, loaded };
}

export interface GeoResult {
  lat: number;
  lng: number;
  accuracy: number;
  takenAt: Date;
}

/** Mengambil posisi GPS perangkat dengan akurasi tinggi. */
export function getLocation(): Promise<GeoResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Perangkat tidak mendukung geolokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 0,
          takenAt: new Date()
        });
      },
      (err) => {
        const map: Record<number, string> = {
          1: 'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini di pengaturan browser, lalu coba lagi.',
          2: 'Lokasi tidak tersedia. Pastikan GPS aktif dan Anda berada di tempat terbuka.',
          3: 'Waktu pencarian lokasi habis. Coba lagi di tempat dengan sinyal lebih baik.'
        };
        reject(new Error(map[err.code] || 'Gagal mendapatkan lokasi.'));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  });
}

/** Hook aksi async dengan status loading dan error. */
export function useAction() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setLoading(true);
    setError(null);
    try {
      const result = await fn();
      return result;
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Terjadi kesalahan.');
      return null;
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  return { loading, error, setError, run };
}
