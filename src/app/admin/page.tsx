'use client';

// ============================================================
// Dashboard Administrator
// Semua angka dihitung dari data asli Firestore. Bila belum ada
// data, ditampilkan angka nol dan keterangan yang sesuai.
// ============================================================

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { PageHeader, StatCard, Empty, Alert, Badge } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { listAll, rangeQuery } from '@/lib/client/fs';
import { jakartaDateString, addDaysStr, fmtDate, fmtTimeOfTs, isScheduleActiveNow } from '@/lib/jam';
import type { MusyrifProfile, Room, DutySchedule, AttendanceRecord, RoomAttendance, ActivityLog } from '@/lib/types';

export default function AdminDashboard() {
  const [data, setData] = useState<{
    musyrifAktif: number;
    musyrifMenunggu: number;
    kamarAktif: number;
    santriAktif: number;
    proposalsMenunggu: number;
    schedulesToday: (DutySchedule & { id: string })[];
    activeScheduleIds: Set<string>;
    records: (AttendanceRecord & { id: string })[];
    roomAttToday: (RoomAttendance & { id: string })[];
    rooms: (Room & { id: string })[];
    logs: ActivityLog[];
    loading: boolean;
  }>({
    musyrifAktif: 0,
    musyrifMenunggu: 0,
    kamarAktif: 0,
    santriAktif: 0,
    proposalsMenunggu: 0,
    schedulesToday: [],
    activeScheduleIds: new Set(),
    records: [],
    roomAttToday: [],
    rooms: [],
    logs: [],
    loading: true
  });
  const [warnLocation, setWarnLocation] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const now = new Date();
      const today = jakartaDateString(now);
      const yesterday = addDaysStr(today, -1);
      const { db } = getFirebase();

      const [profiles, rooms, students, schedules, records, roomAtt, proposals, logs, settingsSnap] = await Promise.all([
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500),
        listAll<Room & { id: string }>('rooms', 300),
        getDocs(query(collection(db, 'students'), where('status', '==', 'aktif'), limit(2000))),
        getDocs(query(collection(db, 'duty_schedules'), where('date', '>=', yesterday), where('date', '<=', addDaysStr(today, 7)), limit(200))),
        getDocs(rangeQuery('attendance_records', yesterday, addDaysStr(today, 7), 300)),
        getDocs(rangeQuery('room_attendance', today, today, 300)),
        getDocs(query(collection(db, 'student_proposals'), where('status', '==', 'menunggu'), limit(200))),
        getDocs(query(collection(db, 'activity_logs'), limit(8))),
        getDocs(query(collection(db, 'app_settings'), limit(1)))
      ]);
      if (cancelled) return;

      const todaySchedules = schedules.docs
        .map((d) => ({ id: d.id, ...(d.data() as object) }))
        .filter((s) => (s as DutySchedule & { id: string }).date === today) as (DutySchedule & { id: string })[];
      const activeScheduleIds = new Set(
        schedules.docs
          .map((d) => ({ id: d.id, ...(d.data() as object) }))
          .filter((s) => isScheduleActiveNow(s as DutySchedule, now))
          .map((s) => (s as DutySchedule & { id: string }).id)
      );
      const recs = records.docs.map((d) => ({ id: d.id, ...(d.data() as object) })).filter((r) => (r as AttendanceRecord).deleted !== true) as (AttendanceRecord & { id: string })[];

      const settings = settingsSnap.docs[0]?.data() as Record<string, unknown> | undefined;
      const locSet = settings && typeof settings.latitude === 'number' && typeof settings.longitude === 'number';

      setData({
        musyrifAktif: profiles.filter((p) => p.status === 'aktif').length,
        musyrifMenunggu: profiles.filter((p) => p.status === 'menunggu').length,
        kamarAktif: rooms.filter((r) => r.status === 'aktif').length,
        santriAktif: students.size,
        proposalsMenunggu: proposals.size,
        schedulesToday: todaySchedules.sort((a, b) => a.startTime.localeCompare(b.startTime)),
        activeScheduleIds,
        records: recs,
        roomAttToday: roomAtt.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (RoomAttendance & { id: string })[],
        rooms: rooms.filter((r) => r.status === 'aktif'),
        logs: logs.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as ActivityLog[],
        loading: false
      });
      setWarnLocation(!locSet);
    })().catch((e) => {
      console.error(e);
      if (!cancelled) setData((d) => ({ ...d, loading: false }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const recordsBySchedule = new Map(data.records.map((r) => [r.scheduleId, r]));
  const checkedIn = data.schedulesToday.filter((s) => recordsBySchedule.get(s.id)?.checkIn);
  const late = checkedIn.filter((s) => recordsBySchedule.get(s.id)?.status === 'terlambat');
  const checkedOut = checkedIn.filter((s) => recordsBySchedule.get(s.id)?.checkOut);
  const belumCheckIn = data.schedulesToday.length - checkedIn.length;

  return (
    <>
      <PageHeader title="Dashboard" desc={`Ringkasan data aktual per ${fmtDate(jakartaDateString())} (zona waktu Asia/Jakarta)`} />

      {warnLocation ? (
        <Alert tone="warn" title="Titik lokasi GPS pesantren belum diatur">
          Absensi check-in musyrif membutuhkan koordinat lokasi. Lengkapi di <Link href="/admin/pengaturan" style={{ textDecoration: 'underline' }}>Pengaturan</Link>.
        </Alert>
      ) : null}

      <div className="stat-grid">
        <Link href="/admin/musyrif" style={{ textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Musyrif Aktif" value={data.musyrifAktif} hint={data.musyrifMenunggu ? `${data.musyrifMenunggu} pendaftaran menunggu` : undefined} />
        </Link>
        <Link href="/admin/kamar" style={{ textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Kamar Aktif" value={data.kamarAktif} />
        </Link>
        <Link href="/admin/santri" style={{ textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Santri Aktif" value={data.santriAktif} />
        </Link>
        <Link href="/admin/persetujuan" style={{ textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Pendaftaran Menunggu" value={data.musyrifMenunggu} tone={data.musyrifMenunggu ? 'orange' : undefined} />
        </Link>
      </div>

      <div className="card">
        <div className="card-title">
          <h2><Icon name="clock" size={18} /> Jadwal Jaga Hari Ini</h2>
          <Link href="/admin/jadwal" className="btn btn-ghost btn-sm">Kelola Jadwal</Link>
        </div>
        {data.schedulesToday.length === 0 ? (
          <Empty title="Belum ada jadwal jaga hari ini" desc="Jadwal dibuat oleh administrator melalui menu Jadwal Jaga." icon="calendar" />
        ) : (
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <StatCard label="Sudah Check-in" value={checkedIn.length} tone="green" hint={`dari ${data.schedulesToday.length} jadwal`} />
            <StatCard label="Belum Check-in" value={belumCheckIn > 0 ? belumCheckIn : 0} tone={belumCheckIn > 0 ? 'orange' : undefined} />
            <StatCard label="Terlambat" value={late.length} tone={late.length ? 'red' : undefined} />
            <StatCard label="Sudah Check-out" value={checkedOut.length} tone="blue" />
          </div>
        )}
        {data.schedulesToday.length > 0 ? (
          <div className="table-wrap mt-16">
            <table>
              <thead>
                <tr>
                  <th>Jadwal</th>
                  <th>Musyrif</th>
                  <th>Jam Jaga</th>
                  <th>Status</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                </tr>
              </thead>
              <tbody>
                {data.schedulesToday.map((s) => {
                  const rec = recordsBySchedule.get(s.id);
                  const active = data.activeScheduleIds.has(s.id);
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                        {s.crossesMidnight ? <span className="badge badge-blue" style={{ marginLeft: 6 }}>Lewat tengah malam</span> : null}
                      </td>
                      <td>{s.musyrifName}</td>
                      <td className="mono">{s.startTime} - {s.endTime}</td>
                      <td>{s.status === 'dibatalkan' ? <Badge status="dibatalkan" /> : active ? <Badge status="aktif" text="Sedang Jaga" /> : <Badge text="Belum Mulai" />}</td>
                      <td>{rec?.checkIn ? <><span className="mono">{rec.checkIn.timeStr}</span> <Badge status={rec.status} /></> : <span className="muted">-</span>}</td>
                      <td>{rec?.checkOut ? <span className="mono">{rec.checkOut.timeStr}</span> : <span className="muted">-</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <h2><Icon name="clipboard" size={18} /> Rekap Absensi Kamar Malam Ini</h2>
            <Link href="/admin/absensi-kamar" className="btn btn-ghost btn-sm">Detail</Link>
          </div>
          {data.rooms.length === 0 ? (
            <Empty title="Belum ada data" desc="Belum ada kamar aktif terdaftar." icon="door" />
          ) : (
            <div className="list">
              {data.rooms.map((r) => {
                const att = data.roomAttToday.find((x) => x.roomId === r.id);
                return (
                  <div key={r.id} className="list-row">
                    <div className="list-row-head">
                      <div>
                        <span className="list-row-title">{r.name}</span>
                        <span className="list-row-sub">PJ: {r.roomManagerName || 'belum ditetapkan'}</span>
                      </div>
                      {att ? (
                        <span className="row small">
                          <span className="badge badge-green">H {att.summary.hadir}</span>
                          <span className="badge badge-blue">I {att.summary.izin}</span>
                          <span className="badge badge-orange">S {att.summary.sakit}</span>
                          <span className="badge badge-red">A {att.summary.tidakHadir}</span>
                        </span>
                      ) : (
                        <Badge status="menunggu" text="Belum Diisi" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <h2><Icon name="history" size={18} /> Aktivitas Terbaru</h2>
            <Link href="/admin/laporan" className="btn btn-ghost btn-sm">Laporan</Link>
          </div>
          {data.logs.length === 0 ? (
            <Empty title="Belum ada aktivitas" desc="Aktivitas administrator dan musyrif akan muncul di sini." icon="history" />
          ) : (
            <ul className="history-list">
              {data.logs.map((l) => (
                <li key={l.id} className="history-item">
                  <div className="history-head">
                    <strong style={{ fontSize: '0.86rem' }}>{l.description}</strong>
                  </div>
                  <span className="history-meta">
                    {l.actorName} • {fmtTimeOfTs(l.createdAt) || '-'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {data.proposalsMenunggu > 0 ? (
        <Alert tone="info" title={`${data.proposalsMenunggu} usulan santri menunggu persetujuan`}>
          Tinjau di menu <Link href="/admin/usulan" style={{ textDecoration: 'underline' }}>Usulan Santri</Link>.
        </Alert>
      ) : null}
    </>
  );
}
