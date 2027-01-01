'use client';

// ============================================================
// Absensi Saya (musyrif): riwayat check-in/check-out pribadi
// ============================================================

import React, { useEffect, useState } from 'react';
import { PageHeader, Empty, Badge, Spinner } from '@/components/ui';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { fmtDate, fmtFullOfTs } from '@/lib/jam';
import { fmtDistance } from '@/lib/geo';
import type { AttendanceRecord } from '@/lib/types';

export default function AbsensiSayaPage() {
  const [records, setRecords] = useState<(AttendanceRecord & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const uid = getFirebase().auth.currentUser?.uid;
        if (!uid) return;
        const snap = await getDocs(query(collection(getFirebase().db, 'attendance_records'), where('musyrifId', '==', uid), limit(200)));
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as object) }))
          .filter((r) => (r as AttendanceRecord).deleted !== true)
          .sort((a, b) => String((b as AttendanceRecord).date).localeCompare(String((a as AttendanceRecord).date)));
        setRecords(rows as (AttendanceRecord & { id: string })[]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="loading-page"><Spinner /></div>;

  return (
    <>
      <PageHeader title="Absensi Saya" desc="Riwayat check-in dan check-out jaga Anda" />

      {records.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada catatan absensi. Lakukan check-in saat tugas jaga dimulai." icon="clock" />
      ) : (
        <div className="list">
          {records.map((r) => (
            <div key={r.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{fmtDate(r.date)} • {r.scheduleName}</span>
                  <span className="list-row-sub">
                    Check-in {r.checkIn?.timeStr || '-'} → Check-out {r.checkOut?.timeStr || 'belum'}
                  </span>
                  {r.lateMinutes > 0 ? <span className="list-row-sub">Terlambat {r.lateMinutes} menit (toleransi {r.toleranceMinutes} menit)</span> : null}
                  {r.corrections?.length ? <span className="list-row-sub">Telah dikoreksi {r.corrections.length}x oleh administrator</span> : null}
                </div>
                {r.checkIn ? <Badge status={r.status} /> : <Badge status="menunggu" text="Tidak Lengkap" />}
              </div>
              <div className="list-row-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                  {expanded === r.id ? 'Sembunyikan Detail' : 'Detail'}
                </button>
              </div>
              {expanded === r.id ? (
                <div className="small muted" style={{ marginTop: 8 }}>
                  {r.checkIn ? (
                    <p>Check-in: {r.checkIn.timeStr} WIB • {fmtDistance(r.checkIn.distanceM || 0)} dari titik • akurasi ±{r.checkIn.accuracy} m • {r.checkIn.dateStr}</p>
                  ) : null}
                  {r.checkOut ? (
                    <p>Check-out: {r.checkOut.timeStr} WIB • {fmtDistance(r.checkOut.distanceM || 0)} dari titik • akurasi ±{r.checkOut.accuracy} m{r.checkOut.earlyMinutes ? ` • ${r.checkOut.earlyMinutes} menit lebih awal` : ''}</p>
                  ) : null}
                  {r.corrections?.map((c, i) => (
                    <p key={i}>Koreksi {c.atStr || (c.at ? fmtFullOfTs(c.at as never) : '')} oleh {c.byName}: {c.summary} (alasan: {c.reason})</p>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
