'use client';

// ============================================================
// Jadwal Jaga (musyrif): hanya melihat jadwal yang diberikan.
// Tidak ada tombol ubah - perubahan hanya oleh administrator.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Badge, Spinner, KeyVal } from '@/components/ui';
import { Modal } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ScheduleHistoryList } from '@/components/ScheduleHistory';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { jakartaDateString, isScheduleActiveNow, fmtDate, addDaysStr } from '@/lib/jam';
import type { DutySchedule } from '@/lib/types';

export default function JadwalMusyrifPage() {
  const [schedules, setSchedules] = useState<(DutySchedule & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<(DutySchedule & { id: string }) | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const uid = getFirebase().auth.currentUser?.uid;
        if (!uid) return;
        const snap = await getDocs(query(collection(getFirebase().db, 'duty_schedules'), where('musyrifId', '==', uid), limit(200)));
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[];
        rows.sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));
        setSchedules(rows);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const today = jakartaDateString();
  const yesterday = addDaysStr(today, -1);
  const grouped = useMemo(() => {
    const now = new Date();
    const aktif = schedules.filter((s) => (s.date >= yesterday && s.date <= today) && isScheduleActiveNow(s, now));
    const mendatang = schedules.filter((s) => s.date > today || (s.date === today && !aktif.includes(s) && isScheduleActiveNow(s, now) === false && s.status === 'aktif'));
    const lampau = schedules.filter((s) => !aktif.includes(s) && !mendatang.includes(s));
    return { aktif, mendatang: mendatang.sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)).slice(0, 20), lampau: lampau.slice(0, 30) };
  }, [schedules, today, yesterday]);

  function Section({ title, items, empty }: { title: string; items: (DutySchedule & { id: string })[]; empty: string }) {
    return (
      <div className="card">
        <div className="card-title"><h2><Icon name="calendar" size={18} /> {title}</h2></div>
        {items.length === 0 ? (
          <Empty title="Belum ada data" desc={empty} icon="calendar" />
        ) : (
          <div className="list">
            {items.map((s) => (
              <div key={s.id} className="list-row">
                <div className="list-row-head">
                  <div>
                    <span className="list-row-title">{s.name}</span>
                    <span className="list-row-sub">
                      {fmtDate(s.date)} • {s.startTime} - {s.endTime}
                      {s.crossesMidnight ? ' (melewati tengah malam)' : ''}
                    </span>
                    <span className="list-row-sub">Toleransi: {s.toleranceMinutes} menit{s.history?.length ? ` • telah diubah ${s.history.length}x oleh administrator` : ''}</span>
                  </div>
                  <div className="row" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    {s.status === 'dibatalkan' ? <Badge status="dibatalkan" /> : aktifNow(s) ? <Badge status="aktif" text="Sedang Jaga" /> : null}
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetail(s)}>Detail</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function aktifNow(s: DutySchedule) {
    return isScheduleActiveNow(s, new Date());
  }

  if (loading) return <div className="loading-page"><Spinner /></div>;

  return (
    <>
      <PageHeader title="Jadwal Jaga" desc="Jadwal yang ditetapkan administrator untuk Anda. Perubahan hanya dapat dilakukan administrator." />
      <Section title="Sedang Berlangsung" items={grouped.aktif} empty="Tidak ada jadwal yang sedang berlangsung." />
      <Section title="Jadwal Mendatang" items={grouped.mendatang} empty="Belum ada jadwal mendatang." />
      <Section title="Riwayat Jadwal" items={grouped.lampau} empty="Belum ada riwayat jadwal." />

      <Modal open={Boolean(detail)} title="Detail Jadwal" onClose={() => setDetail(null)}>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Nama jadwal', value: detail.name },
                { label: 'Tanggal', value: fmtDate(detail.date) },
                { label: 'Jam jaga', value: `${detail.startTime} - ${detail.endTime}${detail.crossesMidnight ? ' (melewati tengah malam)' : ''}` },
                { label: 'Toleransi keterlambatan', value: `${detail.toleranceMinutes} menit` },
                { label: 'Status', value: <Badge status={detail.status} /> },
                { label: 'Catatan', value: detail.notes || '-' }
              ]}
            />
            <h3 className="mt-16">Informasi Perubahan dari Administrator</h3>
            <ScheduleHistoryList history={detail.history || []} />
          </>
        ) : null}
      </Modal>
    </>
  );
}
