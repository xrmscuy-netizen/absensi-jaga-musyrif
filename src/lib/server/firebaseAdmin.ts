// ============================================================
// Firebase Admin SDK - HANYA untuk lingkungan server (API routes)
// Kredensial dibaca dari environment variables, tidak pernah
// disimpan dalam kode atau repository.
// ============================================================

import { cert, getApps, getApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';

export class EnvAdminMissingError extends Error {
  constructor() {
    super('ENV_ADMIN_MISSING');
  }
}

function readCreds() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey || !privateKey.includes('PRIVATE KEY')) {
    throw new EnvAdminMissingError();
  }
  return { projectId, clientEmail, privateKey };
}

export function getAdminApp(): App {
  if (getApps().length) return getApp();
  const creds = readCreds();
  return initializeApp({
    credential: cert({
      projectId: creds.projectId,
      clientEmail: creds.clientEmail,
      privateKey: creds.privateKey
    })
  });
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
