// ============================================================
// Helper keamanan untuk API routes: verifikasi token, kontrol
// role, dan format respons. SETIAP operasi tulis divalidasi
// ulang di sini (backend), tidak cukup hanya menyembunyikan menu.
// ============================================================

import { NextRequest } from 'next/server';
import { aauth, adb } from './firebaseAdmin';
import { classifyAdminError, describeErrorForLog } from './firebaseErrors';
import type { Role, UserStatus } from '../types';

export interface Caller {
  uid: string;
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
}

export class ApiError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function fail(status: number, code: string, message: string, extra?: Record<string, unknown>): Response {
  return Response.json({ ok: false, code, message, ...(extra || {}) }, { status });
}

export function ok(data: Record<string, unknown> = {}): Response {
  return Response.json({ ok: true, ...data });
}

/** Verifikasi ID token Firebase dari header Authorization dan muat dokumen users/{uid}. */
export async function getCaller(req: NextRequest): Promise<Caller | null> {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  let decoded;
  try {
    decoded = await aauth().verifyIdToken(token);
  } catch {
    return null;
  }
  if (!decoded?.uid) return null;
  const snap = await adb().collection('users').doc(decoded.uid).get();
  if (!snap.exists) return null;
  const d = snap.data() as Record<string, unknown>;
  return {
    uid: decoded.uid,
    email: String(d.email || ''),
    name: String(d.displayName || ''),
    role: d.role === 'admin' ? 'admin' : 'musyrif',
    status: (d.status as UserStatus) || 'menunggu'
  };
}

export async function requireAdmin(req: NextRequest): Promise<Caller> {
  const c = await getCaller(req);
  if (!c) throw new ApiError(401, 'UNAUTHENTICATED', 'Sesi tidak valid. Silakan login kembali.');
  if (c.role !== 'admin' || c.status !== 'aktif') {
    throw new ApiError(403, 'FORBIDDEN', 'Operasi ini khusus administrator yang aktif.');
  }
  return c;
}

export async function requireMusyrif(req: NextRequest): Promise<Caller> {
  const c = await getCaller(req);
  if (!c) throw new ApiError(401, 'UNAUTHENTICATED', 'Sesi tidak valid. Silakan login kembali.');
  if (c.role !== 'musyrif' || c.status !== 'aktif') {
    throw new ApiError(
      403,
      c.status === 'menunggu' ? 'PENDING' : 'FORBIDDEN',
      c.status === 'menunggu'
        ? 'Akun Anda masih menunggu persetujuan administrator.'
        : 'Akun Anda tidak aktif. Hubungi administrator.'
    );
  }
  return c;
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message, e.extra);
    const adminError = classifyAdminError(e);
    if (adminError) {
      console.error('[API] admin error:', describeErrorForLog(e, adminError));
      return fail(
        adminError.status,
        adminError.code,
        adminError.message,
        adminError.detail ? { detail: adminError.detail } : undefined
      );
    }
    console.error('[API] unexpected error:', describeErrorForLog(e, null));
    return fail(500, 'SERVER_ERROR', 'Terjadi kesalahan pada server. Coba lagi beberapa saat.');
  }
}

// ---------------- Validasi input dasar ----------------

export function str(v: unknown, maxLen = 500): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

export function num(v: unknown): number | undefined {
  if (v === '' || v === null || v === undefined) return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : undefined;
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function requireStr(v: unknown, fieldLabel: string, maxLen = 500): string {
  const s = str(v, maxLen);
  if (!s) throw new ApiError(400, 'VALIDATION', `${fieldLabel} wajib diisi.`);
  return s;
}
