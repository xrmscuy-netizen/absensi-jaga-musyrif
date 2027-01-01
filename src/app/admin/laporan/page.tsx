'use client';

// ============================================================
// Laporan & Rekapitulasi
// 8 jenis laporan berbasis data asli + filter + ekspor Excel/PDF
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Field, Spinner } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { listAll } from '@/lib/client/fs';
import { addDaysStr, jakartaDateString, fmtDate } from '@/lib/jam';
import { PRESENCE_LABEL } from '@/lib/constants';
import type { AttendanceRecord, MusyrifProfile, Room, RoomAttendance, DutySchedule, ActivityLog } from '@/lib/types';

type ReportId = 'absensi-musyrif' | 'keterlambatan' | 'checkinout' | 'absensi-kamar' | 'kehadiran-harian' | 'rentang-waktu' | 'aktivitas' | 'perubahan-jadwal';

const REPORTS: { id: ReportId; label: string; needMusyrif?: boolean; needRoom?: boolean; needStatus?: boolean; singleDate?: boolean }[] = [
  { id: 'absensi-musyrif', label: '1. Absensi Musyrif', needMusyrif: true, needStatus: true },
  { id: 'keterlambatan', label: '2. Keterlambatan Musyrif' },
  { id: 'checkinout', label: '3. Check-in & Check-out' },
  { id: 'absensi-kamar', label: '4. Absensi Santri per Kamar', needRoom: true },
  { id: 'kehadiran-harian', label: '5. Kehadiran Santri per Tanggal', needRoom: true, singleDate: true },
  { id: 'rentang-waktu', label: '6. Kehadiran Santri per Rentang Waktu', needRoom: true },
  { id: 'aktivitas', label: '7. Aktivitas Administrator' },
  { id: 'perubahan-jadwal', label: '8. Perubahan Jadwal' }
];

interface ReportResult {
  title: string;
  columns: string[];
  rows: string[][];
}

export default function LaporanPage() {
  const toast = useToast();
  const [type, setType] = useState<ReportId>('absensi-musyrif');
  const [fromDate, setFromDate] = useState(addDaysStr(jakartaDateString(), -30));
  const [toDate, setToDate] = useState(jakartaDateString());
  const [singleDate, setSingleDate] = useState(jakartaDateString());
  const [musyrifFilter, setMusyrifFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [musyrifList, setMusyrifList] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [roomList, setRoomList] = useState<(Room & { id: string })[]>([]);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    (async () => {
      const [m, r] = await Promise.all([
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500),
        listAll<Room & { id: string }>('rooms', 300)
      ]);
      setMusyrifList(m.sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setRoomList(r.sort((a, b) => a.name.localeCompare(b.name)));
    })();
  }, []);

  const conf = REPORTS.find((r) => r.id === type)!;

  async function generate() {
    setBusy(true);
    setResult(null);
    try {
      const res = await buildReport(type, {
        from: conf.singleDate ? singleDate : fromDate,
        to: conf.singleDate ? singleDate : toDate,
        musyrifId: musyrifFilter,
        roomId: roomFilter,
        status: statusFilter
      });
      setResult(res);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function exportExcel() {
    if (!result) return;
    setExporting('xlsx');
    try {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.aoa_to_sheet([result.columns, ...result.rows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
      XLSX.writeFile(wb, `laporan-${type}-${jakartaDateString()}.xlsx`);
    } finally {
      setExporting('');
    }
  }

  async function exportPdf() {
    if (!result) return;
    setExporting('pdf');
    try {
      const { jsPDF } = await import('jspdf');
      const autoTable = (await import('jspdf-autotable')).default;
      const doc = new jsPDF({ orientation: result.columns.length > 6 ? 'landscape' : 'portrait' });
      autoTable(doc, {
        head: [result.columns],
        body: result.rows,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [11, 47, 94] },
        margin: { top: 22 }
      });
      // Header manual
      doc.setFontSize(12);
      doc.text(result.title, 14, 12);
      doc.setFontSize(9);
      doc.text(`Periode: ${fmtDate(conf.singleDate ? singleDate : fromDate)} - ${fmtDate(conf.singleDate ? singleDate : toDate)} • Dicetak: ${fmtDate(jakartaDateString())}`, 14, 17);
      doc.save(`laporan-${type}-${jakartaDateString()}.pdf`);
    } finally {
      setExporting('');
    }
  }

  function printReport() {
    if (!result) return;
    window.print();
  }

  return (
    <>
      <PageHeader title="Laporan" desc="Laporan berbasis data asli yang tersimpan di database" />

      <div className="filter-bar" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <Field label="Jenis Laporan">
          <select value={type} onChange={(e) => setType(e.target.value as ReportId)}>
            {REPORTS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </Field>
        <div className="filter-grid">
          {conf.singleDate ? (
            <Field label="Tanggal">
              <input type="date" value={singleDate} onChange={(e) => setSingleDate(e.target.value)} />
            </Field>
          ) : (
            <>
              <Field label="Dari tanggal">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              </Field>
              <Field label="Sampai tanggal">
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </Field>
            </>
          )}
          {conf.needMusyrif ? (
            <Field label="Musyrif">
              <select value={musyrifFilter} onChange={(e) => setMusyrifFilter(e.target.value)}>
                <option value="">Semua musyrif</option>
                {musyrifList.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </Field>
          ) : null}
          {conf.needRoom ? (
            <Field label="Kamar">
              <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)}>
                <option value="">Semua kamar</option>
                {roomList.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </Field>
          ) : null}
          {conf.needStatus ? (
            <Field label="Status kehadiran">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Semua status</option>
                <option value="tepat_waktu">Tepat waktu</option>
                <option value="terlambat">Terlambat</option>
              </select>
            </Field>
          ) : null}
        </div>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={generate} disabled={busy}>
            {busy ? <Spinner size={16} /> : <Icon name="report" size={17} />} Tampilkan Laporan
          </button>
          {result ? (
            <>
              <button type="button" className="btn btn-outline" onClick={exportExcel} disabled={exporting !== ''}>
                {exporting === 'xlsx' ? <Spinner size={16} /> : <Icon name="download" size={17} />} Excel
              </button>
              <button type="button" className="btn btn-outline" onClick={exportPdf} disabled={exporting !== ''}>
                {exporting === 'pdf' ? <Spinner size={16} /> : <Icon name="download" size={17} />} PDF
              </button>
              <button type="button" className="btn btn-ghost" onClick={printReport}>Cetak</button>
            </>
          ) : null}
        </div>
      </div>

      {busy ? <div className="loading-page"><Spinner /></div> : null}

      {result && !busy ? (
        <div className="card">
          <div className="card-title">
            <h2>{result.title}</h2>
            <span className="muted small">{result.rows.length} baris</span>
          </div>
          {result.rows.length === 0 ? (
            <Empty title="Tidak ada data" desc="Tidak ada data yang sesuai filter pada periode ini." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>{result.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {result.rows.map((row, i) => (
                    <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {!result && !busy ? (
        <Empty title="Pilih jenis laporan dan filter" desc="Klik Tampilkan Laporan untuk melihat data, lalu unduh sebagai Excel atau PDF." icon="report" />
      ) : null}
    </>
  );
}

// ---------------- Pembangun laporan ----------------

async function buildReport(
  type: ReportId,
  f: { from: string; to: string; musyrifId?: string; roomId?: string; status?: string }
): Promise<ReportResult> {
  const { db } = getFirebase();

  const musyrifNameMap = new Map<string, string>();
  for (const m of await listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500)) {
    musyrifNameMap.set(m.id, m.fullName);
  }

  if (type === 'absensi-musyrif' || type === 'keterlambatan' || type === 'checkinout') {
    const snap = f.musyrifId
      ? await getDocs(query(collection(db, 'attendance_records'), where('musyrifId', '==', f.musyrifId), limit(500)))
      : await getDocs(query(collection(db, 'attendance_records'), where('date', '>=', f.from), where('date', '<=', f.to), limit(500)));
    let recs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })).filter((r) => (r as AttendanceRecord).deleted !== true) as (AttendanceRecord & { id: string })[];
    recs = recs.filter((r) => r.date >= f.from && r.date <= f.to);
    if (type === 'keterlambatan') recs = recs.filter((r) => r.status === 'terlambat');
    if (type === 'absensi-musyrif' && f.status) recs = recs.filter((r) => r.status === f.status);
    recs.sort((a, b) => (b.date + (b.checkIn?.timeStr || '')).localeCompare(a.date + (a.checkIn?.timeStr || '')));

    if (type === 'absensi-musyrif') {
      return {
        title: 'Laporan Absensi Musyrif',
        columns: ['Tanggal', 'Musyrif', 'Jadwal', 'Jam Mulai', 'Check-in', 'Status', 'Telat (menit)', 'Check-out'],
        rows: recs.map((r) => [
          fmtDate(r.date),
          r.musyrifName,
          r.scheduleName,
          r.scheduledStart,
          r.checkIn?.timeStr || '-',
          r.status === 'terlambat' ? 'Terlambat' : r.checkIn ? 'Tepat Waktu' : '-',
          String(r.lateMinutes || 0),
          r.checkOut?.timeStr || '-'
        ])
      };
    }
    if (type === 'keterlambatan') {
      return {
        title: 'Laporan Keterlambatan Musyrif',
        columns: ['Tanggal', 'Musyrif', 'Jadwal', 'Jam Mulai Jadwal', 'Jam Check-in', 'Telat (menit)', 'Toleransi (menit)'],
        rows: recs.map((r) => [fmtDate(r.date), r.musyrifName, r.scheduleName, r.scheduledStart, r.checkIn?.timeStr || '-', String(r.lateMinutes || 0), String(r.toleranceMinutes ?? '-')])
      };
    }
    return {
      title: 'Laporan Check-in & Check-out',
      columns: ['Tanggal', 'Musyrif', 'Jadwal', 'Check-in', 'Check-out', 'Keterangan'],
      rows: recs.map((r) => {
        let ket = '';
        if (r.checkIn && r.checkOut) {
          const dur = Math.round(((r.checkOut.at?.toDate?.() ?? new Date()).getTime() - (r.checkIn.at?.toDate?.() ?? new Date()).getTime()) / 60000);
          ket = `Durasi ${Math.floor(dur / 60)} jam ${dur % 60} mnt${r.checkOut.earlyMinutes ? ` (checkout ${r.checkOut.earlyMinutes} mnt lebih awal)` : ''}`;
        } else if (r.checkIn) ket = 'Belum check-out';
        return [fmtDate(r.date), r.musyrifName, r.scheduleName, r.checkIn?.timeStr || '-', r.checkOut?.timeStr || '-', ket];
      })
    };
  }

  if (type === 'absensi-kamar' || type === 'kehadiran-harian' || type === 'rentang-waktu') {
    const snap = f.roomId
      ? await getDocs(query(collection(db, 'room_attendance'), where('roomId', '==', f.roomId), limit(500)))
      : await getDocs(query(collection(db, 'room_attendance'), where('date', '>=', f.from), where('date', '<=', f.to), limit(500)));
    let recs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (RoomAttendance & { id: string })[];
    recs = recs.filter((r) => r.date >= f.from && r.date <= f.to);
    recs.sort((a, b) => (b.date + b.roomName).localeCompare(a.date + a.roomName));

    if (type === 'absensi-kamar') {
      return {
        title: 'Laporan Absensi Santri per Kamar',
        columns: ['Tanggal', 'Kamar', 'Musyrif', 'Hadir', 'Izin', 'Sakit', 'Tidak Hadir', 'Total', 'Dikirim Pukul'],
        rows: recs.map((r) => [
          fmtDate(r.date),
          r.roomName,
          r.musyrifName,
          String(r.summary.hadir),
          String(r.summary.izin),
          String(r.summary.sakit),
          String(r.summary.tidakHadir),
          String(r.summary.total),
          (r as unknown as Record<string, unknown>).submittedTimeStr ? String((r as unknown as Record<string, unknown>).submittedTimeStr) : '-'
        ])
      };
    }

    if (type === 'kehadiran-harian') {
      const rows: string[][] = [];
      for (const r of recs) {
        for (const e of r.entries) {
          rows.push([fmtDate(r.date), r.roomName, e.nis || '-', e.name, PRESENCE_LABEL[e.status], e.status === 'hadir' ? '-' : e.note || '-']);
        }
      }
      rows.sort((a, b) => `${a[0]}|${a[1]}|${a[3]}`.localeCompare(`${b[0]}|${b[1]}|${b[3]}`));
      return {
        title: `Laporan Kehadiran Santri per Tanggal (${fmtDate(f.from)})`,
        columns: ['Tanggal', 'Kamar', 'NIS', 'Nama Santri', 'Status', 'Keterangan'],
        rows
      };
    }

    // rentang-waktu: agregasi per santri
    const agg = new Map<string, { name: string; room: string; hadir: number; izin: number; sakit: number; alpa: number }>();
    for (const r of recs) {
      for (const e of r.entries) {
        const key = `${r.roomId}|${e.studentId}`;
        const cur = agg.get(key) || { name: e.name, room: r.roomName, hadir: 0, izin: 0, sakit: 0, alpa: 0 };
        if (e.status === 'hadir') cur.hadir++;
        else if (e.status === 'izin') cur.izin++;
        else if (e.status === 'sakit') cur.sakit++;
        else cur.alpa++;
        agg.set(key, cur);
      }
    }
    const rows = [...agg.entries()]
      .map(([key, v]) => {
        const total = v.hadir + v.izin + v.sakit + v.alpa;
        const persen = total ? Math.round((v.hadir / total) * 100) : 0;
        return { key, row: [v.name, v.room, String(total), String(v.hadir), String(v.izin), String(v.sakit), String(v.alpa), `${persen}%`] };
      })
      .sort((a, b) => a.row[1].localeCompare(b.row[1]) || a.row[0].localeCompare(b.row[0]))
      .map((x) => x.row);
    return {
      title: 'Laporan Kehadiran Santri per Rentang Waktu',
      columns: ['Nama Santri', 'Kamar', 'Total Absensi', 'Hadir', 'Izin', 'Sakit', 'Tidak Hadir', '% Kehadiran'],
      rows
    };
  }

  if (type === 'aktivitas') {
    const snap = await getDocs(query(collection(db, 'activity_logs'), limit(500)));
    const logs = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as object) })) as (ActivityLog & { id: string })[];
    const filtered = logs
      .filter((l) => {
        if (!l.createdAt) return true;
        const ds = new Date(l.createdAt.toDate().getTime() + 7 * 3600000).toISOString().slice(0, 10);
        return ds >= f.from && ds <= f.to;
      })
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return {
      title: 'Laporan Aktivitas Administrator & Pengguna',
      columns: ['Waktu (WIB)', 'Aktor', 'Peran', 'Aktivitas', 'Detail'],
      rows: filtered.slice(0, 300).map((l) => [
        l.createdAt ? fmtTsWIB(l.createdAt) : '-',
        l.actorName,
        l.actorRole,
        l.description,
        l.detail || ''
      ])
    };
  }

  // perubahan-jadwal
  const snap = await getDocs(query(collection(db, 'duty_schedules'), where('date', '>=', f.from), where('date', '<=', f.to), limit(500)));
  const rows: string[][] = [];
  for (const docu of snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[]) {
    for (const h of docu.history || []) {
      const prev = h.previous as Record<string, unknown> | undefined;
      const after = h.after as Record<string, unknown> | undefined;
      const changes: string[] = [];
      const labels: Record<string, string> = { name: 'nama', date: 'tanggal', startTime: 'jam mulai', endTime: 'jam selesai', musyrifName: 'musyrif', toleranceMinutes: 'toleransi', status: 'status', notes: 'catatan' };
      for (const k of Object.keys(labels)) {
        const b = prev?.[k];
        const a = after?.[k];
        if (a !== undefined && String(b ?? '') !== String(a ?? '')) changes.push(`${labels[k]}: ${b ?? '-'} → ${a}`);
      }
      rows.push([
        fmtDate(docu.date),
        docu.name,
        docu.musyrifName,
        h.action || 'Perubahan',
        h.atStr || (h.at ? fmtTsWIB(h.at as never) : '-'),
        h.byName,
        changes.join('; ') || (h.reason || ''),
        h.reason && changes.length ? `Alasan: ${h.reason}` : ''
      ]);
    }
  }
  rows.sort((a, b) => (b[4] || '').localeCompare(a[4] || ''));
  return {
    title: 'Laporan Perubahan Jadwal Jaga',
    columns: ['Tanggal Jadwal', 'Jadwal', 'Musyrif', 'Aksi', 'Waktu Perubahan', 'Oleh', 'Perubahan', 'Keterangan'],
    rows
  };
}

function fmtTsWIB(ts: { toDate(): Date }): string {
  const d = ts.toDate();
  const j = new Date(d.getTime() + 7 * 3600000);
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${j.getUTCFullYear()}-${p(j.getUTCMonth() + 1)}-${p(j.getUTCDate())} ${p(j.getUTCHours())}:${p(j.getUTCMinutes())}`;
}
