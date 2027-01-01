// ============================================================
// Pengaturan aplikasi (app_settings/app) - sisi server
// ============================================================

import { FieldValue } from 'firebase-admin/firestore';
import { adb } from './firebaseAdmin';
import { ApiError } from './api';
import { historyEntry } from './logs';
import { jakartaDateTimeString } from '../jam';
import type { AppSettings } from '../types';

export const SETTINGS_ID = 'app';

export async function getSettings(): Promise<AppSettings | null> {
  const snap = await adb().collection('app_settings').doc(SETTINGS_ID).get();
  if (!snap.exists) return null;
  return snap.data() as AppSettings;
}

export async function requireSettings(): Promise<AppSettings> {
  const s = await getSettings();
  if (!s) {
    throw new ApiError(400, 'SETTINGS_MISSING', 'Pengaturan aplikasi belum dilakukan. Minta administrator melengkapi menu Pengaturan.');
  }
  return s;
}

export async function ensureSettingsBase(): Promise<AppSettings> {
  const existing = await getSettings();
  if (existing) return existing;
  const base: Record<string, unknown> = {
    appName: 'Absensi Jaga Musyrif',
    pesantrenName: '',
    pesantrenAddress: '',
    timezone: 'Asia/Jakarta',
    gpsRadiusMeters: 150,
    gpsAccuracyMeters: 50,
    defaultToleranceMinutes: 5,
    scheduleChangeNotices: true,
    defaultTheme: 'system',
    setupCompleted: false,
    updatedAt: FieldValue.serverTimestamp(),
    updatedByName: 'Sistem Setup',
    history: []
  };
  await adb().collection('app_settings').doc(SETTINGS_ID).set(base);
  return base as unknown as AppSettings;
}

export interface SettingsPatch {
  [key: string]: unknown;
}

/** Simpan perubahan pengaturan + riwayat perubahan. */
export async function updateSettings(
  patch: SettingsPatch,
  actor: { uid: string; name: string },
  note?: string
): Promise<AppSettings> {
  const current = await ensureSettingsBase();
  const changes: Record<string, { before: unknown; after: unknown }> = {};
  for (const [k, v] of Object.entries(patch)) {
    const before = (current as unknown as Record<string, unknown>)[k];
    if (JSON.stringify(before) !== JSON.stringify(v)) {
      changes[k] = { before: before ?? null, after: v };
    }
  }
  const history = [
    historyEntry(actor, 'Perubahan pengaturan', { reason: note, after: changes }),
    ...(current.history || [])
  ].slice(0, 10);
  await adb()
    .collection('app_settings')
    .doc(SETTINGS_ID)
    .set(
      {
        ...patch,
        updatedAt: FieldValue.serverTimestamp(),
        updatedByName: actor.name,
        history: history.map((h) => ({
          ...h,
          atStr: jakartaDateTimeString()
        }))
      },
      { merge: true }
    );
  return (await getSettings()) as AppSettings;
}
