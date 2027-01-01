'use client';

// ============================================================
// Riwayat (musyrif): gabungan aktivitas - absensi jaga, absensi
// kamar yang dikirim, usulan santri, dan perubahan jadwal.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Badge, Spinner } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { fmtDateOnly, fmtFullOfTs } from '@/lib/jam';
import { useAuth } from '@/context/AuthContext';
import type { AttendanceRecord, RoomAttendance, StudentProposal, DutySchedule } from '@/lib/types';

interface Item {
  ts: number;
  kind: 'jaga' | 'kamar' | 'usulan' | 'jadwal';
  title: string;
  detail: string;
  status?: string;
}

export default function RiwayatPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const { profile } = useAuth();

  useEffect(() => {
    void (async () => {
      try {
        const { db, auth } = getFirebase();
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        const out: Item[] = [];

        const [recs, roomAtt, props, scheds] = await Promise.all([
          getDocs(query(collection(db, 'attendance_records'), where('musyrifId', '==', uid), limit(100))),
          profile?.managedRoomIds?.length
            ? Promise.all(
                profile.managedRoomIds.slice(0, 5).map((rid) => getDocs(query(collection(db, 'room_attendance'), where('roomId', '==', rid), limit(50))))
              )
            : Promise.resolve([]),
          getDocs(query(collection(db, 'student_proposals'), where('proposedBy', '==', uid), limit(100))),
          getDocs(query(collection(db, 'duty_schedules'), where('musyrifId', '==', uid), limit(100)))
        ]);

        recs.docs.forEach((d) => {
          const r = d.data() as AttendanceRecord;
          if (r.deleted === true) return;
          out.push({
            ts: r.checkIn?.at?.toDate?.().getTime() || 0,
            kind: 'jaga',
            title: `Jaga "${r.scheduleName}" - ${fmtDateOnly(r.date as never)}`,
            detail: `Check-in ${r.checkIn?.timeStr || '-'}${r.checkOut ? ` • Check-out ${r.checkOut.timeStr}` : ' • belum check-out'}`,
            status: r.checkIn ? r.status : undefined
          });
        });

        (Array.isArray(roomAtt) ? roomAtt : []).forEach((snap) => {
          snap.docs.forEach((d) => {
            const r = d.data() as RoomAttendance;
            out.push({
              ts: r.updatedAt?.toDate?.().getTime() || r.createdAt?.toDate?.().getTime() || 0,
              kind: 'kamar',
              title: `Absensi kamar ${r.roomName} - ${fmtDateOnly(r.date as never)}`,
              detail: `${r.summary.hadir} hadir, ${r.summary.izin} izin, ${r.summary.sakit} sakit, ${r.summary.tidakHadir} tidak hadir${r.revisions?.length ? ` • ${r.revisions.length} revisi` : ''}`,
              status: 'aktif'
            });
          });
        });

        props.docs.forEach((d) => {
          const p = d.data() as StudentProposal;
          out.push({
            ts: p.createdAt?.toDate?.().getTime() || 0,
            kind: 'usulan',
            title: `Usulan santri "${p.fullName}"`,
            detail: `Kamar tujuan ${p.targetRoomName}${p.rejectionReason ? ` • alasan penolakan: ${p.rejectionReason}` : ''}`,
            status: p.status
          });
        });

        scheds.docs.forEach((d) => {
          const s = d.data() as DutySchedule;
          for (const h of s.history || []) {
            out.push({
              ts: h.at?.toDate?.().getTime() || 0,
              kind: 'jadwal',
              title: `Jadwal "${s.name}" ${h.action || 'diubah'}`,
              detail: `${h.atStr || ''} oleh ${h.byName}${h.reason ? ` • keterangan: ${h.reason}` : ''}`
            });
          }
        });

        out.sort((a, b) => b.ts - a.ts);
        setItems(out.slice(0, 60));
      } finally {
        setLoading(false);
      }
    })();
  }, [profile]);

  const ICONS: Record<Item['kind'], string> = { jaga: 'clock', kamar: 'clipboard', usulan: 'file-plus', jadwal: 'calendar' };

  const grouped = useMemo(() => items, [items]);

  if (loading) return <div className="loading-page"><Spinner /></div>;

  return (
    <>
      <PageHeader title="Riwayat" desc="Gabungan aktivitas Anda: absensi jaga, absensi kamar, usulan, dan perubahan jadwal" />
      {grouped.length === 0 ? (
        <Empty title="Belum ada data" desc="Aktivitas Anda akan muncul di sini." icon="history" />
      ) : (
        <div className="list">
          {grouped.map((it, i) => (
            <div key={i} className="list-row">
              <div className="list-row-head">
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <span className="empty-icon" style={{ width: 38, height: 38, margin: 0 }}>
                    <Icon name={ICONS[it.kind]} size={18} />
                  </span>
                  <div>
                    <span className="list-row-title">{it.title}</span>
                    <span className="list-row-sub">{it.detail}</span>
                    <span className="list-row-sub muted">{it.ts ? fmtFullOfTs(new Date(it.ts) as never) : '-'}</span>
                  </div>
                </div>
                {it.status ? <Badge status={it.status} /> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
