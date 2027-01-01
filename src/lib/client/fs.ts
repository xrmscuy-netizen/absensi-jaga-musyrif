// ============================================================
// Helper klien Firestore: memetakan dokumen ke objek ber-tipe
// ============================================================

'use client';

import { getFirebase } from '../firebase';
import { collection, doc, getDoc, getDocs, limit, query, Query, where } from 'firebase/firestore';

export async function fetchList<T>(q: Query): Promise<T[]> {
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as unknown as T);
}

export async function fetchOne<T>(col: string, id: string): Promise<T | null> {
  const { db } = getFirebase();
  const snap = await getDoc(doc(db, col, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as object) } as unknown as T;
}

export async function listAll<T>(col: string, max = 500): Promise<T[]> {
  const { db } = getFirebase();
  return fetchList<T>(query(collection(db, col), limit(max)));
}

export function colRef(col: string) {
  const { db } = getFirebase();
  return collection(db, col);
}

/** Query berbasis rentang tanggal pada field `date` (YYYY-MM-DD) */
export function rangeQuery(col: string, from: string, to: string, max = 500) {
  return query(colRef(col), where('date', '>=', from), where('date', '<=', to), limit(max));
}

export function sortByField<T, K extends keyof T>(arr: T[], field: K, dir: 'asc' | 'desc' = 'desc'): T[] {
  return [...arr].sort((a, b) => {
    const av = a[field];
    const bv = b[field];
    if (av === bv) return 0;
    const cmp = av > bv ? 1 : -1;
    return dir === 'asc' ? cmp : -cmp;
  });
}
