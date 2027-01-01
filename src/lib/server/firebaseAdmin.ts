// ============================================================
// Firebase Admin SDK - HANYA untuk lingkungan server (API routes)
// Kredensial dibaca dari environment variables, tidak pernah
// disimpan dalam kode atau repository.
// ============================================================

import { createPrivateKey } from 'crypto';
import { cert, getApps, getApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';

export class EnvAdminMissingError extends Error {
  code = 'ENV_ADMIN_MISSING';
  missing: string[];
  constructor(missing: string[] = []) {
    super('ENV_ADMIN_MISSING');
    this.missing = missing;
  }
}

export class FirebaseAdminConfigError extends Error {
  code: string;
  detail: string;
  constructor(code: string, detail: string, message?: string) {
    super(message || code);
    this.code = code;
    this.detail = detail;
  }
}

/** Bersihkan nilai env dari spasi, BOM, dan tanda kutip pembungkus yang sering ikut tersalin di Vercel. */
export function cleanEnvValue(raw: string | undefined): string {
  let v = (raw ?? '').replace(/^\uFEFF/, '').trim();
  for (let i = 0; i < 3; i++) {
    const quoted =
      v.length >= 2 &&
      ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")));
    if (!quoted) break;
    v = v.slice(1, -1).trim();
  }
  return v;
}

const PEM_BLOCK = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/;

/**
 * Normalkan FIREBASE_PRIVATE_KEY menjadi PEM utuh:
 * - buang tanda kutip/spasi pembungkus,
 * - ubah literal "\n" (dua karakter) menjadi baris baru,
 * - susun ulang body base64 per 64 kolom (aman untuk paste satu baris),
 * - validasi hasilnya benar-benar kunci privat RSA.
 */
export function normalizePrivateKey(raw: string | undefined): string {
  let v = cleanEnvValue(raw);
  v = v
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\r\n?/g, '\n');

  const m = v.match(PEM_BLOCK);
  if (!m) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_PRIVATE_KEY_INVALID',
      'pem_markers_missing',
      'FIREBASE_PRIVATE_KEY tidak memiliki penanda -----BEGIN PRIVATE KEY----- / -----END PRIVATE KEY-----.'
    );
  }
  const label = m[1];
  const body = m[2].replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body) || body.length < 100) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_PRIVATE_KEY_INVALID',
      'pem_body_not_base64',
      'Isi FIREBASE_PRIVATE_KEY bukan data base64 yang valid.'
    );
  }
  const wrapped = (body.match(/.{1,64}/g) || [body]).join('\n');
  const pem = `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----\n`;

  try {
    const key = createPrivateKey({ key: pem, format: 'pem' });
    if (key.asymmetricKeyType !== 'rsa') {
      throw new FirebaseAdminConfigError(
        'FIREBASE_PRIVATE_KEY_INVALID',
        `unsupported_key_type_${key.asymmetricKeyType || 'unknown'}`,
        'FIREBASE_PRIVATE_KEY bukan kunci RSA yang dipakai service account Firebase.'
      );
    }
  } catch (e) {
    if (e instanceof FirebaseAdminConfigError) throw e;
    throw new FirebaseAdminConfigError(
      'FIREBASE_PRIVATE_KEY_INVALID',
      'pem_parse_failed',
      'FIREBASE_PRIVATE_KEY terbaca sebagai PEM tetapi gagal diurai sebagai kunci privat.'
    );
  }
  return pem;
}

export interface AdminCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function readCreds(): AdminCreds {
  const projectId = cleanEnvValue(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = cleanEnvValue(process.env.FIREBASE_CLIENT_EMAIL);
  const rawKey = cleanEnvValue(process.env.FIREBASE_PRIVATE_KEY);

  const missing: string[] = [];
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!clientEmail) missing.push('FIREBASE_CLIENT_EMAIL');
  if (!rawKey) missing.push('FIREBASE_PRIVATE_KEY');
  if (missing.length) throw new EnvAdminMissingError(missing);

  if (!/^[a-z0-9][a-z0-9-]*$/.test(projectId)) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_CONFIG_INVALID',
      'project_id_format',
      'FIREBASE_PROJECT_ID bukan format project ID Firebase yang valid.'
    );
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clientEmail)) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_CONFIG_INVALID',
      'client_email_format',
      'Format FIREBASE_CLIENT_EMAIL tidak valid.'
    );
  }
  if (!clientEmail.endsWith('gserviceaccount.com')) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_CREDENTIAL_MISMATCH',
      'client_email_not_service_account',
      'FIREBASE_CLIENT_EMAIL bukan email service account (harus berakhiran gserviceaccount.com).'
    );
  }
  const emailProject = clientEmail.split('@')[1].split('.')[0];
  if (emailProject !== projectId) {
    throw new FirebaseAdminConfigError(
      'FIREBASE_CREDENTIAL_MISMATCH',
      'project_id_mismatch',
      'FIREBASE_CLIENT_EMAIL berasal dari project Firebase yang berbeda dengan FIREBASE_PROJECT_ID.'
    );
  }

  const privateKey = normalizePrivateKey(rawKey);
  return { projectId, clientEmail, privateKey };
}

export function getAdminApp(): App {
  if (getApps().length) return getApp();
  const creds = readCreds();
  try {
    return initializeApp({
      credential: cert(creds),
      projectId: creds.projectId
    });
  } catch (e) {
    if (e instanceof FirebaseAdminConfigError) throw e;
    const msg = e instanceof Error ? e.message.toLowerCase() : '';
    const detail = /pem|private key|decoder/.test(msg) ? 'cert_parse_failed' : 'initialize_failed';
    throw new FirebaseAdminConfigError(
      detail === 'cert_parse_failed' ? 'FIREBASE_PRIVATE_KEY_INVALID' : 'FIREBASE_INIT_FAILED',
      detail,
      'Firebase Admin gagal diinisialisasi dengan kredensial saat ini.'
    );
  }
}

/**
 * Uji tukar JWT service account menjadi access token Google.
 * Memisahkan masalah kredensial (invalid_grant / kunci dicabut) dari masalah Firestore.
 */
export async function probeAdminCredential(): Promise<void> {
  const credential = getAdminApp().options.credential as unknown as {
    getAccessToken?: () => Promise<{ access_token?: string }>;
  };
  if (!credential || typeof credential.getAccessToken !== 'function') return;
  await credential.getAccessToken();
}

export function adb(): Firestore {
  return getFirestore(getAdminApp());
}

export function aauth(): Auth {
  return getAuth(getAdminApp());
}

export function adminConfigured(): boolean {
  try {
    readCreds();
    return true;
  } catch {
    return false;
  }
}

export interface AdminConfigCheck {
  configured: boolean;
  envPresent: { projectId: boolean; clientEmail: boolean; privateKey: boolean };
  issue: { code: string; detail: string; message: string } | null;
}

/** Pemeriksaan konfigurasi yang aman ditampilkan (hanya status hadir/tidak & kode, tanpa nilai rahasia). */
export function adminConfigCheck(): AdminConfigCheck {
  const envPresent = {
    projectId: Boolean(cleanEnvValue(process.env.FIREBASE_PROJECT_ID)),
    clientEmail: Boolean(cleanEnvValue(process.env.FIREBASE_CLIENT_EMAIL)),
    privateKey: Boolean(cleanEnvValue(process.env.FIREBASE_PRIVATE_KEY))
  };
  try {
    readCreds();
    return { configured: true, envPresent, issue: null };
  } catch (e) {
    if (e instanceof EnvAdminMissingError) {
      return {
        configured: false,
        envPresent,
        issue: {
          code: 'ENV_ADMIN_MISSING',
          detail: e.missing.join(','),
          message: `Variabel environment Firebase Admin belum lengkap: ${e.missing.join(', ') || 'FIREBASE_*'}.`
        }
      };
    }
    if (e instanceof FirebaseAdminConfigError) {
      return {
        configured: false,
        envPresent,
        issue: { code: e.code, detail: e.detail, message: e.message }
      };
    }
    return {
      configured: false,
      envPresent,
      issue: {
        code: 'FIREBASE_CONFIG_INVALID',
        detail: 'unknown',
        message: 'Konfigurasi Firebase Admin tidak dapat dibaca.'
      }
    };
  }
}
