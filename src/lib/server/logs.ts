// ============================================================
// Pencatatan aktivitas penting ke koleksi activity_logs
// ============================================================

import { FieldValue } from 'firebase-admin/firestore';
import { adb } from './firebaseAdmin';
import { MAX_CORRECTIONS, MAX_HISTORY_ENTRIES } from '../constants';
import { jakartaDateTimeString } from '../jam';
import type { Caller } from './api';

export interface LogEntry {
  type: string;
  action: string;
  actor: { uid: string; name: string; role: string };
  description: string;
  targetId?: string;
  detail?: string;
}

export async function logActivity(entry: LogEntry): Promise<void> {
  try {
    await adb().collection('activity_logs').add({
      type: entry.type,
      action: entry.action,
      actorUid: entry.actor.uid,
      actorName: entry.actor.name,
      actorRole: entry.actor.role,
      description: entry.description,
      targetId: entry.targetId || '',
      detail: entry.detail || '',
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (e) {
    // Pencatatan log tidak boleh menggagalkan operasi utama
    console.error('[logActivity]', e);
  }
}

/** Entri riwayat lengkap dengan waktu server terformat. */
export function historyEntry(
  actor: { uid: string; name: string },
  action: string,
  detail: { previous?: unknown; after?: unknown; reason?: string }
): Record<string, unknown> {
  return {
    at: FieldValue.serverTimestamp(),
    atStr: jakartaDateTimeString(),
    byUid: actor.uid,
    byName: actor.name,
    action,
    previous: detail.previous ?? null,
    after: detail.after ?? null,
    reason: detail.reason || ''
  };
}

/** Batasi jumlah entri riwayat yang disimpan (paling baru di awal). */
export function capHistory<T>(list: T[], max = MAX_HISTORY_ENTRIES): T[] {
  return [list[0], ...list.slice(1)].filter(Boolean).slice(0, max) as T[];
}

export function capCorrections<T>(list: T[], max = MAX_CORRECTIONS): T[] {
  return [list[0], ...list.slice(1)].filter(Boolean).slice(0, max) as T[];
}

/** Batasi jumlah elemen daftar apa pun (revisi dsb.), paling baru di awal. */
export function capList<T>(list: T[], max: number): T[] {
  return list.slice(0, max);
}

export type { Caller };
