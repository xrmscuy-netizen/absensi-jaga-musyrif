'use client';

// ============================================================
// Beranda Musyrif: jadwal hari ini, check-in/check-out GPS
// (waktu server), status absensi kamar, pemberitahuan perubahan
// jadwal, dan riwayat terbaru.
// ============================================================

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet, apiSend } from '@/lib/client/api';
import { useToast } from '@/components/Toast';
import { Badge, Empty, Spinner, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { getLocation } from '@/lib/client/hooks';
import { haversineMeters, fmtDistance } from '@/lib/geo';
import { addDaysStr, fmtDate, fmtDateOnly, fmtFullOfTs, jakartaDateString } from '@/lib/jam';
import { useAuth } from '@/context/AuthContext';
import { firebaseConfigured } from '@/lib/firebase';
import type { DutySchedule, AttendanceRecord } from '@/lib/types';

interface StateData {
  serverTime: string;
  jakarta: { date: string; time: string };
  settings: { locationSet: boolean; radius: number; accuracyThreshold: number; pesantrenName: string };
  activeSchedule: (DutySchedule & { id: string }) | null;
  nextSchedule: (DutySchedule & { id: string }) | null;
  attendance: (AttendanceRecord & { id: string }) | null;
  lateMinutesNow: number | null;
  rooms: { id: string; name: string; submitted: boolean; summary: { hadir: number; izin: number; sakit: number; tidakHadir: number; total: number } | null }[];
  canCheckIn: boolean;
  canCheckOut: boolean;
  checkinBlockReason: string | null;
  serverDate: string;
  minutesNow: number;
}

interface RecentRecord {
  id: string;
  date: string;
  scheduleName: string;
  status: string;
  checkInTime?: string;
  checkOutTime?: string;
}

export default function MusyrifHome() {
  const toast = useToast();
  const { profile, settings } = useAuth();
  const [state, setState] = useState<StateData | null>(null);
  const [recent, setRecent] = useState<RecentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number; distance?: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const s = await apiGet<StateData>('/api/musyrif/state');
      setState(s);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) return;
    void loadState();
    void (async () => {
      try {
        const { collection, query, where, limit, getDocs } = await import('firebase/firestore');
        const { getFirebase } = await import('@/lib/firebase');
        const uid = getFirebase().auth.currentUser?.uid;
        if (!uid) return;
        const snap = await getDocs(query(collection(getFirebase().db, 'attendance_records'), where('musyrifId', '==', uid), limit(10)));
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as object) }))
          .filter((r) => (r as AttendanceRecord).deleted !== true)
          .sort((a, b) => String((b as AttendanceRecord).date).localeCompare(String((a as AttendanceRecord).date)))
          .slice(0, 4) as (AttendanceRecord & { id: string })[];
        setRecent(rows.map((r) => ({ id: r.id, date: r.date, scheduleName: r.scheduleName, status: r.status, checkInTime: r.checkIn?.timeStr, checkOutTime: r.checkOut?.timeStr })));
      } catch {
        /* abaikan */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ukur posisi perangkat (informasi pembantu, bukan keputusan absen)
  useEffect(() => {
    if (!state?.settings.locationSet) return;
    let cancelled = false;
    getLocation()
      .then((pos) => {
        if (cancelled) return;
        setGps({ lat: pos.lat, lng: pos.lng, accuracy: Math.round(pos.accuracy) });
      })
      .catch((e) => {
        if (!cancelled) setGpsMsg((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [state?.settings.locationSet]);

  // Ambil koordinat settings (client Firestore) untuk hitung jarak
  useEffect(() => {
    if (!gps || !state) return;
    void (async () => {
      try {
        const { doc, getDoc } = await import('firebase/firestore');
        const { getFirebase } = await import('@/lib/firebase');
        const snap = await getDoc(doc(getFirebase().db, 'app_settings', 'app'));
        if (!snap.exists()) return;
        const d = snap.data() as { latitude?: number; longitude?: number };
        if (typeof d.latitude === 'number' && typeof d.longitude === 'number') {
          const dist = haversineMeters(gps.lat, gps.lng, d.latitude, d.longitude);
          setGps((g) => (g ? { ...g, distance: dist } : g));
        }
      } catch {
        /* abaikan */
      }
    })();
  }, [gps, state]);

  async function doCheck(kind: 'in' | 'out') {
    setBusy(true);
    try {
      const pos = await getLocation();
      const payload = { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy };
      if (kind === 'in') {
        const res = await apiSend<{ status: string; lateMinutes: number; timeStr: string; scheduleName: string }>(
          '/api/musyrif/check-in',
          payload
        );
        toast.success(
          res.status === 'terlambat'
            ? `Check-in tercatat pukul ${res.timeStr} (terlambat ${res.lateMinutes} menit).`
            : `Check-in tepat waktu pukul ${res.timeStr}. Selamat menjalankan tugas!`
        );
      } else {
        const res = await apiSend<{ timeStr: string; earlyMinutes: number }>('/api/musyrif/check-out', payload);
        toast.success(`Check-out tercatat pukul ${res.timeStr}. Terima kasih atas tugasnya.`);
      }
      setGps(null);
      await loadState();
    } catch (e) {
      const err = e as Error & { extra?: Record<string, unknown> };
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading-page"><Spinner /></div>;
  if (!state) return <Empty title="Gagal memuat status" desc="Periksa koneksi lalu muat ulang halaman." />;

  const s = state;
  const att = s.attendance;

  return (
    <div className="stack">
      {s.settings.pesantrenName ? (
        <p className="muted small">{s.settings.pesantrenName}</p>
      ) : null}

      {!s.settings.locationSet ? (
        <Alert tone="warn" title="Titik lokasi GPS belum diatur">
          Administrator belum mengatur titik lokasi pesantren. Check-in tidak dapat dilakukan sampai pengaturan ini dilengkapi.
        </Alert>
      ) : null}

      <div className="card check-panel">
        <p className="check-time mono">{s.jakarta.time} WIB</p>
        <p className="check-date">Waktu server • {fmtDate(s.jakarta.date)}</p>

        {s.activeSchedule ? (
          <div className="row" style={{ justifyContent: 'center' }}>
            <Badge status="aktif" text="Sedang Jaga" />
            <strong>{s.activeSchedule.name}</strong>
          </div>
        ) : null}

        {att?.checkIn ? (
          <div className="mt-8 row" style={{ justifyContent: 'center', gap: 8 }}>
            <span className="small">Check-in <strong className="mono">{att.checkIn.timeStr}</strong></span>
            <Badge status={att.status} />
            {att.checkOut ? <span className="small">• Check-out <strong className="mono">{att.checkOut.timeStr}</strong></span> : null}
          </div>
        ) : null}

        <div className="check-btns">
          <button
            type="button"
            className="btn btn-success btn-lg"
            disabled={busy || !s.canCheckIn || !s.settings.locationSet}
            onClick={() => doCheck('in')}
          >
            {busy ? <Spinner size={18} /> : <Icon name="check" size={20} />} Check-in
          </button>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={busy || !s.canCheckOut || !s.settings.locationSet}
            onClick={() => doCheck('out')}
          >
            {busy ? <Spinner size={18} /> : <Icon name="logout" size={20} />} Check-out
          </button>
        </div>
        {s.checkinBlockReason && !att?.checkIn ? <p className="muted small mt-8">{s.checkinBlockReason}</p> : null}
        {att?.checkIn && !att.checkOut ? <p className="muted small mt-8">Selesai jaga? Tekan Check-out.</p> : null}

        <div className="gps-info">
          <span><strong>Posisi perangkat:</strong> {gps ? `${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}` : 'mengukur...'}</span>
          {gps ? <span>Akurasi: ±{gps.accuracy} m (maksimal ±{s.settings.accuracyThreshold} m)</span> : null}
          {gps?.distance !== undefined ? <span>Jarak ke titik pesantren: {fmtDistance(gps.distance)} (maksimal {fmtDistance(s.settings.radius)})</span> : null}
          {gpsMsg ? <span className="muted">{gpsMsg}</span> : null}
          <span className="muted">Tekan tombol absen untuk mengambil lokasi terbaru.</span>
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <h2><Icon name="calendar" size={18} /> Jadwal Jaga</h2>
          <Link href="/musyrif/jadwal" className="btn btn-ghost btn-sm">Semua</Link>
        </div>
        {s.activeSchedule || s.nextSchedule ? (
          <div className="list">
            {[s.activeSchedule, s.nextSchedule].filter((x, i, arr) => x && arr.findIndex((y) => y?.id === x!.id) === i).map((sch) => (
              <div key={sch!.id} className="list-row">
                <div className="list-row-head">
                  <div>
                    <span className="list-row-title">{sch!.name}</span>
                    <span className="list-row-sub">
                      {fmtDate(sch!.date)} • {sch!.startTime} - {sch!.endTime}
                      {sch!.crossesMidnight ? ' (melewati tengah malam)' : ''}
                    </span>
                    <span className="list-row-sub">Toleransi keterlambatan: {sch!.toleranceMinutes} menit {sch!.history?.length ? '• telah diubah oleh administrator' : ''}</span>
                  </div>
                  {s.activeSchedule?.id === sch!.id ? <Badge status="aktif" text="Sedang Jaga" /> : <Badge text="Akan Datang" />}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="Belum ada jadwal jaga" desc="Jadwal ditetapkan oleh administrator. Hubungi administrator bila Anda seharusnya memiliki jadwal." icon="calendar" />
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <h2><Icon name="clipboard" size={18} /> Absensi Kamar Malam Ini</h2>
          <Link href="/musyrif/absensi-kamar" className="btn btn-ghost btn-sm">Buka</Link>
        </div>
        {s.rooms.length === 0 ? (
          <Empty title="Belum ada kamar tanggung jawab" desc="Anda belum ditetapkan sebagai penanggung jawab kamar." icon="door" />
        ) : (
          <div className="list">
            {s.rooms.map((r) => (
              <div key={r.id} className="list-row">
                <div className="list-row-head">
                  <div>
                    <span className="list-row-title">{r.name}</span>
                    {r.submitted ? (
                      <span className="list-row-sub">
                        Terkirim: {r.summary?.hadir} hadir, {r.summary?.izin} izin, {r.summary?.sakit} sakit, {r.summary?.tidakHadir} tidak hadir
                      </span>
                    ) : (
                      <span className="list-row-sub">Belum diisi</span>
                    )}
                  </div>
                  {r.submitted ? <Badge status="aktif" text="Terkirim" /> : <Badge status="menunggu" text="Belum Diisi" />}
                </div>
              </div>
            ))}
          </div>
        )}
        {!att?.checkIn ? <p className="muted small mt-8">Absensi kamar dapat dikirim setelah Anda berhasil check-in.</p> : null}
      </div>

      {settings?.scheduleChangeNotices !== false ? (
        <ScheduleNotices />
      ) : null}

      <div className="card">
        <div className="card-title">
          <h2><Icon name="history" size={18} /> Riwayat Absensi Terbaru</h2>
          <Link href="/musyrif/absensi-saya" className="btn btn-ghost btn-sm">Semua</Link>
        </div>
        {recent.length === 0 ? (
          <Empty title="Belum ada data" desc="Riwayat check-in/check-out Anda akan muncul di sini." icon="clock" />
        ) : (
          <div className="list">
            {recent.map((r) => (
              <div key={r.id} className="list-row">
                <div className="list-row-head">
                  <div>
                    <span className="list-row-title">{fmtDateOnly(r.date as never)}</span>
                    <span className="list-row-sub">{r.scheduleName} • {r.checkInTime || '-'} → {r.checkOutTime || 'belum checkout'}</span>
                  </div>
                  <Badge status={r.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ScheduleNotices() {
  const [notices, setNotices] = useState<{ id: string; name: string; date: string; action: string; atStr: string; byName: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const { collection, query, where, limit, getDocs } = await import('firebase/firestore');
        const { getFirebase } = await import('@/lib/firebase');
        const uid = getFirebase().auth.currentUser?.uid;
        if (!uid) return;
        const snap = await getDocs(query(collection(getFirebase().db, 'duty_schedules'), where('musyrifId', '==', uid), limit(80)));
        const rows: { id: string; name: string; date: string; action: string; atStr: string; byName: string }[] = [];
        for (const docu of snap.docs) {
          const d = docu.data() as { name?: string; date?: string; history?: { action?: string; atStr?: string; byName?: string }[] };
          const h = d.history?.[0];
          if (h) rows.push({ id: docu.id, name: d.name || '', date: d.date || '', action: h.action || 'Diubah', atStr: h.atStr || '', byName: h.byName || '' });
        }
        rows.sort((a, b) => (b.atStr || '').localeCompare(a.atStr || ''));
        setNotices(rows.slice(0, 5));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return null;
  if (notices.length === 0) return null;

  return (
    <Alert tone="info" title="Informasi perubahan jadwal">
      Jadwal Anda pernah diubah administrator:
      <ul style={{ marginTop: 6, paddingLeft: 18 }}>
        {notices.map((n) => (
          <li key={n.id}>
            <strong>{n.name}</strong> ({fmtDateOnly(n.date as never)}) — {n.action} {n.atStr ? `pada ${n.atStr}` : ''} oleh {n.byName}
          </li>
        ))}
      </ul>
    </Alert>
  );
}
