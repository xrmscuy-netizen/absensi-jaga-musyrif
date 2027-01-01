// ============================================================
// Inisialisasi Firebase SDK (client/browser)
// Kredensial client aman untuk dipublikasikan (dilindungi
// Firestore Security Rules, bukan kerahasiaan).
// ============================================================

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || ''
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

function init(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!firebaseConfigured) {
    throw new Error(
      'Konfigurasi Firebase belum lengkap. Isi variabel NEXT_PUBLIC_FIREBASE_* pada lingkungan (Vercel > Settings > Environment Variables), lalu deploy ulang.'
    );
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return { app, auth: getAuth(app), db: getFirestore(app) };
}

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

export function getFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!cached) cached = init();
  return cached;
}
