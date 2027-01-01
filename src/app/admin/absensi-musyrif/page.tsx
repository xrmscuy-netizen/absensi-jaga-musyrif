'use client';

// ============================================================
// Absensi Musyrif: pantau check-in/out + koreksi administrator
// (alasan koreksi wajib dicatat)
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Modal, Field, Badge, Spinner, Alert, KeyVal, Confirm } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { rangeQuery, listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { addDaysStr, jakartaDateString, fmtDate, fmtFullOfTs } from '@/lib/jam';
import { fmtDistance } from '@/lib/geo';
import type { AttendanceRecord, MusyrifProfile } from '@/lib/types';

export default function AbsensiMusyrifPage() {
  const toast = useToast();
  const [records, setRecords] = useState<(AttendanceRecord & { id: string })[]>([]);
  const [musyrifList, setMusyrifList] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);

  const [fromDate, setFromDate] = useState(addDaysStr(jakartaDateString(), -7));
  const [toDate, setToDate] = useState(jakartaDateString());
  const [musyrifFilter, setMusyrifFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [detail, setDetail] = useState<(AttendanceRecord & { id: string }) | null>(null);

  const [correction, setCorrection] = useState(false);
  const [ciTime, setCiTime] = useState('');
  const [coTime, setCoTime] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delReason, setDelReason] = useState('');

  async function load() {
    setLoading(true);
    try {
      const { db } = getFirebase();
      const recSnap = musyrifFilter
        ? await getDocs(query(collection(db, 'attendance_records'), where('musyrifId', '==', musyrifFilter), limit(300)))
        : await getDocs(rangeQuery('attendance_records', fromDate, toDate, 300));
      const [recs, mus] = await Promise.all([
        Promise.resolve(recSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })).filter((r) => (r as AttendanceRecord).deleted !== true) as (AttendanceRecord & { id: string })[]),
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500)
      ]);
      setRecords(sortByField(recs, 'date', 'desc'));
      setMusyrifList(mus.sort((a, b) => a.fullName.localeCompare(b.fullName)));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musyrifFilter]);

  const shown = useMemo(
    () =>
      records.filter((r) => {
        if (statusFilter !== 'semua' && r.status !== statusFilter) return false;
        if (!musyrifFilter && (r.date < fromDate || r.date > toDate)) return false;
        return true;
      }),
    [records, statusFilter, fromDate, toDate, musyrifFilter]
  );

  function openCorrection(r: AttendanceRecord & { id: string }) {
    setDetail(r);
    setCiTime('');
    setCoTime('');
    setReason('');
    setCorrection(true);
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    try {
      await apiSend(
        `/api/admin/absensi/${detail.id}/koreksi`,
        { action: 'edit-waktu', checkInTime: ciTime ? `${jakartaDateString()} ${ciTime}` : '', checkOutTime: coTime ? `${jakartaDateString()} ${coTime}` : '', reason: reason.trim() },
        'POST'
      );
      toast.success('Absensi dikoreksi. Alasan tercatat dalam riwayat.');
      setCorrection(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/absensi/${detail.id}/koreksi`, { action: 'hapus-catatan', reason: delReason.trim() });
      toast.success('Catatan absensi dihapus (dengan alasan tercatat).');
      setDelOpen(false);
      setDelReason('');
      setDetail(null);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Absensi Musyrif" desc="Pantau check-in/check-out dan lakukan koreksi dengan alasan yang tercatat" />

      <div className="filter-bar">
        <div className="filter-grid" style={{ flex: 1 }}>
          <Field label="Dari tanggal">
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="Sampai tanggal">
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Musyrif">
          <select value={musyrifFilter} onChange={(e) => setMusyrifFilter(e.target.value)} style={{ minWidth: 180 }}>
            <option value="">Semua musyrif</option>
            {musyrifList.map((m) => (
              <option key={m.id} value={m.id}>{m.fullName}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="semua">Semua</option>
            <option value="tepat_waktu">Tepat Waktu</option>
            <option value="terlambat">Terlambat</option>
          </select>
        </Field>
        <button type="button" className="btn btn-outline" onClick={() => void load()}>Terapkan</button>
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : shown.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada catatan absensi pada rentang/filter ini." icon="clock" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Musyrif</th>
                <th>Jadwal</th>
                <th>Check-in</th>
                <th>Status</th>
                <th>Telat</th>
                <th>Check-out</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td><strong>{r.musyrifName}</strong></td>
                  <td>{r.scheduleName}</td>
                  <td className="mono">{r.checkIn?.timeStr || '-'}</td>
                  <td>{r.checkIn ? <Badge status={r.status} /> : '-'}</td>
                  <td className="mono">{r.checkIn ? `${r.lateMinutes > 0 ? r.lateMinutes : 0} mnt` : '-'}</td>
                  <td className="mono">{r.checkOut?.timeStr || '-'}</td>
                  <td>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetail(r)}>Detail</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(detail) && !correction && !delOpen} title="Detail Absensi" onClose={() => setDetail(null)}>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Musyrif', value: detail.musyrifName },
                { label: 'Tanggal', value: fmtDate(detail.date) },
                { label: 'Jadwal', value: `${detail.scheduleName} (${detail.scheduledStart} - )` },
                { label: 'Check-in', value: detail.checkIn ? `${detail.checkIn.timeStr} WIB • ${fmtDistance(detail.checkIn.distanceM || 0)} dari titik • akurasi ±${detail.checkIn.accuracy} m` : '-' },
                { label: 'Status check-in', value: detail.checkIn ? <Badge status={detail.status} /> : '-' },
                { label: 'Keterlambatan', value: `${detail.lateMinutes || 0} menit` },
                { label: 'Check-out', value: detail.checkOut ? `${detail.checkOut.timeStr} WIB${detail.checkOut.earlyMinutes ? ` (${detail.checkOut.earlyMinutes} mnt lebih awal)` : ''}` : '-' },
                { label: 'Dibuat', value: fmtFullOfTs(detail.createdAt as never) || '-' }
              ]}
            />
            <h3 className="mt-16">Riwayat Koreksi</h3>
            {detail.corrections?.length ? (
              <ul className="history-list mt-8">
                {detail.corrections.map((c, i) => (
                  <li key={i} className="history-item">
                    <div className="history-head">
                      <strong style={{ fontSize: '0.84rem' }}>{c.byName}</strong>
                      <span className="history-meta">{c.atStr || fmtFullOfTs(c.at as never)}</span>
                    </div>
                    <p className="small">{c.summary}</p>
                    <p className="history-reason">Alasan: {c.reason}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Belum ada koreksi.</p>
            )}
            <div className="modal-foot">
              <button type="button" className="btn btn-danger" onClick={() => { setDelReason(''); setDelOpen(true); }}>
                Hapus Catatan
              </button>
              <button type="button" className="btn btn-primary" onClick={() => openCorrection(detail)}>
                <Icon name="edit" size={16} /> Koreksi Waktu
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={correction} title="Koreksi Waktu Absensi" onClose={() => setCorrection(false)}>
        <form onSubmit={submitCorrection} className="stack">
          <Alert tone="warn" title="Koreksi administrator">
            Waktu baru dihitung terhadap tanggal catatan ({fmtDate(detail?.date || '')}). Status dan keterlambatan dihitung ulang
            otomatis bila jadwal masih tersedia.
          </Alert>
          <Field label="Jam check-in baru" hint="Kosongkan bila tidak diubah (format HH:MM)">
            <input type="time" value={ciTime} onChange={(e) => setCiTime(e.target.value)} />
          </Field>
          <Field label="Jam check-out baru" hint="Kosongkan bila tidak diubah">
            <input type="time" value={coTime} onChange={(e) => setCoTime(e.target.value)} />
          </Field>
          <Field label="Alasan Koreksi" required>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wajib diisi, contoh: GPS perangkat musyrif bermasalah, dikonfirmasi petugas piket" />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setCorrection(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Koreksi'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={delOpen} title="Hapus Catatan Absensi" onClose={() => setDelOpen(false)}>
        <form onSubmit={submitDelete} className="stack">
          <Alert tone="error" title="Tindakan tercatat">
            Catatan akan ditandai terhapus. Alasan penghapusan wajib dicatat dan disimpan dalam riwayat koreksi.
          </Alert>
          <Field label="Alasan Penghapusan" required>
            <textarea value={delReason} onChange={(e) => setDelReason(e.target.value)} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setDelOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? 'Memproses...' : 'Hapus Catatan'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
