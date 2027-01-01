// ============================================================
// Klasifikasi error Firebase/Google API menjadi kode aman yang
// boleh ditampilkan ke pengguna, tanpa membocorkan rahasia.
// ============================================================

import { EnvAdminMissingError, FirebaseAdminConfigError } from './firebaseAdmin';

export interface AdminErrorInfo {
  status: number;
  code: string;
  message: string;
  detail: string;
}

const GRPC_NAMES: Record<number, string> = {
  3: 'INVALID_ARGUMENT',
  4: 'DEADLINE_EXCEEDED',
  5: 'NOT_FOUND',
  7: 'PERMISSION_DENIED',
  8: 'RESOURCE_EXHAUSTED',
  14: 'UNAVAILABLE',
  16: 'UNAUTHENTICATED'
};

function sanitizeCode(value: string): string {
  return value.replace(/[^A-Za-z0-9/_.-]/g, '').slice(0, 64);
}

/** Buang kunci/PEM/token panjang dari teks sebelum dicatat ke log. */
export function redactSecrets(text: string): string {
  return text
    .replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '[PEM_REDACTED]')
    .replace(/[A-Za-z0-9+/=_-]{80,}/g, '[BLOB_REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

function readSignals(e: unknown) {
  const err = (e || {}) as Record<string, unknown>;
  const info = (err.errorInfo || {}) as Record<string, unknown>;
  const response = (err.response || {}) as Record<string, unknown>;
  const data = (typeof response.data === 'object' && response.data ? response.data : {}) as Record<string, unknown>;

  const numCode = typeof err.code === 'number' ? err.code : undefined;
  const grpc = numCode !== undefined ? GRPC_NAMES[numCode] || '' : '';
  const candidates = [info.code, err.status, typeof err.code === 'string' ? err.code : '', data.error]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => sanitizeCode(v.trim()));
  const raw = candidates[0] || grpc || '';

  const text = [
    err.code,
    err.status,
    err.name,
    err.message,
    info.code,
    info.message,
    info.reason,
    typeof response.data === 'string' ? response.data : '',
    data.error,
    data.error_description
  ]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join(' ')
    .toLowerCase();

  const looksFirebase =
    Boolean(grpc) ||
    Boolean(info.code || info.reason) ||
    /firebase|firestore|googleapis|google api|gaxios|service account|auth\/|datastore|metadata server/.test(text);

  return { raw, text, grpc, looksFirebase };
}

export function classifyAdminError(e: unknown): AdminErrorInfo | null {
  if (e instanceof EnvAdminMissingError) {
    const list = e.missing.join(', ') || 'FIREBASE_*';
    return {
      status: 500,
      code: 'ENV_ADMIN_MISSING',
      detail: e.missing.join(','),
      message: `Kredensial Firebase Admin belum diatur di server (${list}).`
    };
  }
  if (e instanceof FirebaseAdminConfigError) {
    return { status: 500, code: e.code, detail: e.detail, message: e.message };
  }
  if (!e || typeof e !== 'object') return null;

  const { raw, text, grpc, looksFirebase } = readSignals(e);
  if (!raw && !text) return null;

  if (/email-already-exists/.test(text)) {
    return {
      status: 409,
      code: 'EMAIL_EXISTS',
      detail: raw || 'auth/email-already-exists',
      message: 'Salah satu email sudah terdaftar di Firebase Authentication. Gunakan email lain.'
    };
  }
  if (
    /failed to parse private key|decoder routines|invalid pem|invalid private key|unsupported private key|invalid_key|error:1e08010c/.test(
      text
    )
  ) {
    return {
      status: 500,
      code: 'FIREBASE_PRIVATE_KEY_INVALID',
      detail: raw || 'pem_parse_failed',
      message: 'FIREBASE_PRIVATE_KEY ditolak saat dibaca sebagai kunci privat.'
    };
  }
  if (/invalid_grant|invalid_client|unauthorized_client|invalid jwt|invalid signature|account not found|invalid_rapt/.test(text)) {
    const detail = text.includes('invalid_grant')
      ? raw && !raw.includes('invalid_grant')
        ? `${raw} (invalid_grant)`
        : raw || 'invalid_grant'
      : raw || 'invalid_grant';
    return {
      status: 500,
      code: 'FIREBASE_CREDENTIAL_REJECTED',
      detail,
      message:
        'Firebase menolak kredensial service account (invalid_grant). Kunci kemungkinan sudah dicabut/dihapus atau tidak cocok dengan FIREBASE_CLIENT_EMAIL.'
    };
  }
  if (!looksFirebase) return null;

  if (/service_disabled|service has been disabled|api has not been used|it may have been disabled/.test(text)) {
    return {
      status: 500,
      code: 'FIRESTORE_API_DISABLED',
      detail: raw || 'SERVICE_DISABLED',
      message: 'Cloud Firestore API belum diaktifkan untuk project Firebase ini.'
    };
  }
  if (raw.toUpperCase() === 'NOT_FOUND' || grpc === 'NOT_FOUND' || /database.*does not exist/.test(text)) {
    return {
      status: 500,
      code: 'FIRESTORE_NOT_FOUND',
      detail: 'NOT_FOUND',
      message: 'Database Firestore (default) tidak ditemukan di project Firebase ini.'
    };
  }
  if (
    raw.toUpperCase() === 'PERMISSION_DENIED' ||
    grpc === 'PERMISSION_DENIED' ||
    /permission_denied|missing or insufficient permissions/.test(text)
  ) {
    return {
      status: 500,
      code: 'FIRESTORE_PERMISSION_DENIED',
      detail: 'PERMISSION_DENIED',
      message: 'Service account tidak memiliki izin untuk mengakses Firestore project ini.'
    };
  }
  if (
    raw.toUpperCase() === 'UNAUTHENTICATED' ||
    grpc === 'UNAUTHENTICATED' ||
    /unauthenticated|invalid authentication credentials/.test(text)
  ) {
    return {
      status: 500,
      code: 'FIREBASE_AUTH_FAILED',
      detail: 'UNAUTHENTICATED',
      message: 'Autentikasi service account ke Google API gagal.'
    };
  }
  if (grpc === 'UNAVAILABLE' || /unavailable|econnrefused|etimedout|enotfound|eai_again|socket hang up|fetch failed|network/.test(text)) {
    return {
      status: 503,
      code: 'FIREBASE_UNREACHABLE',
      detail: raw || 'UNAVAILABLE',
      message: 'Server tidak dapat menjangkau layanan Firebase/Google API.'
    };
  }
  if (grpc === 'DEADLINE_EXCEEDED' || /deadline_exceeded|timed out|timeout/.test(text)) {
    return {
      status: 504,
      code: 'FIREBASE_TIMEOUT',
      detail: raw || 'DEADLINE_EXCEEDED',
      message: 'Permintaan ke Firebase melewati batas waktu.'
    };
  }
  if (grpc === 'RESOURCE_EXHAUSTED' || /resource_exhausted|quota|rate limit|too many requests/.test(text)) {
    return {
      status: 429,
      code: 'FIREBASE_QUOTA_EXCEEDED',
      detail: raw || 'RESOURCE_EXHAUSTED',
      message: 'Kuota atau batas laju Firebase/Firestore terlampaui.'
    };
  }
  if (raw || grpc) {
    return {
      status: 500,
      code: 'FIREBASE_UNKNOWN',
      detail: raw || grpc || 'unknown',
      message: 'Terjadi kesalahan Firebase yang belum dikenali.'
    };
  }
  return null;
}

export function describeErrorForLog(e: unknown, info?: AdminErrorInfo | null): Record<string, string> {
  const err = (e || {}) as Record<string, unknown>;
  return {
    name: typeof err.name === 'string' ? err.name : 'Error',
    code: info?.code || (typeof err.code === 'string' || typeof err.code === 'number' ? String(err.code) : ''),
    detail: info?.detail || '',
    message: redactSecrets(typeof err.message === 'string' ? err.message : String(e ?? ''))
  };
}
