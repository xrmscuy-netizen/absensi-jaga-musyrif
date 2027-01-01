// ============================================================
// Helper klien untuk memanggil API server dengan autentikasi
// ============================================================

'use client';

import { getFirebase } from '../firebase';

export class ApiClientError extends Error {
  code: string;
  extra: Record<string, unknown>;
  constructor(message: string, code: string, extra: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.extra = extra;
  }
}

async function token(): Promise<string> {
  try {
    const { auth } = getFirebase();
    if (auth.currentUser) return await auth.currentUser.getIdToken();
  } catch {
    /* belum login */
  }
  return '';
}

export async function apiGet<T = Record<string, unknown>>(path: string): Promise<T> {
  const t = await token();
  const res = await fetch(path, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok === false) {
    throw new ApiClientError(String(data.message || 'Terjadi kesalahan'), String(data.code || ''), data);
  }
  return data as T;
}

export async function apiSend<T = Record<string, unknown>>(
  path: string,
  body: object,
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'POST'
): Promise<T> {
  const t = await token();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: JSON.stringify(body)
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok === false) {
    throw new ApiClientError(String(data.message || 'Terjadi kesalahan'), String(data.code || ''), data);
  }
  return data as T;
}

export async function apiUpload<T = Record<string, unknown>>(path: string, formData: FormData): Promise<T> {
  const t = await token();
  const res = await fetch(path, {
    method: 'POST',
    headers: t ? { Authorization: `Bearer ${t}` } : {},
    body: formData
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok === false) {
    throw new ApiClientError(String(data.message || 'Terjadi kesalahan'), String(data.code || ''), data);
  }
  return data as T;
}
