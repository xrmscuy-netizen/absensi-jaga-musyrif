'use client';

// ============================================================
// Absensi Kamar (admin): lihat rekap per kamar + koreksi entri
// dengan alasan wajib; revisi tersimpan dalam riwayat.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Modal, Field, Badge, Spinner, KeyVal, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { AttendanceEditor, summarize } from '@/components/AttendanceEditor';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { rangeQuery, listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { addDaysStr, jakartaDateString, fmtDate } from '@/lib/jam';
import type { RoomAttendance, Room, Student, RoomAttendanceEntry } from '@/lib/types';

export default function AbsensiKamarAdminPage() {
  const toast = useToast();
  const [records, setRecords] = useState<(RoomAttendance & { id: string })[]>([]);
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState(addDaysStr(jakartaDateString(), -7));
  const [toDate, setToDate] = useState(jakartaDateString());
  const [roomFilter, setRoomFilter] = useState('');
  const [detail, setDetail] = useState<(RoomAttendance & { id: string }) | null>(null);
  const [entries, setEntries] = useState<Record<string, RoomAttendanceEntry>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const { db } = getFirebase();
      const recSnap = roomFilter
        ? await getDocs(query(collection(db, 'room_attendance'), where('roomId', '==', roomFilter), limit(300)))
        : await getDocs(rangeQuery('room_attendance', fromDate, toDate, 300));
      const [recs, rm] = await Promise.all([
        Promise.resolve(recSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (RoomAttendance & { id: string })[]),
        listAll<Room & { id: string }>('rooms', 300)
      ]);
      setRecords(sortByField(recs, 'date', 'desc'));
      setRooms(sortByField(rm, 'name', 'asc'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomFilter]);

  const shown = useMemo(
    () => records.filter((r) => (!roomFilter && (r.date < fromDate || r.date > toDate) ? false : true)),
    [records, fromDate, toDate, roomFilter]
  );

  async function openDetail(r: RoomAttendance & { id: string }) {
    setDetail(r);
    setEditOpen(false);
    setReason('');
  }

  async function openEdit(r: RoomAttendance & { id: string }) {
    setDetail(r);
    setDetailLoading(true);
    setReason('');
    try {
      const { db } = getFirebase();
      const stSnap = await getDocs(query(collection(db, 'students'), where('roomId', '==', r.roomId), where('status', '==', 'aktif'), limit(500)));
      const students = stSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as object) }))
        .sort((a, b) => String((a as Student).fullName).localeCompare(String((b as Student).fullName))) as (Student & { id: string })[];
      const map: Record<string, RoomAttendanceEntry> = {};
      for (const s of students) {
        const cur = r.entries.find((e) => e.studentId === s.id);
        map[s.id] = cur ? { ...cur } : { studentId: s.id, nis: s.nis, name: s.fullName, status: 'hadir', note: '' };
      }
      setEntries(map);
      setEditOpen(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const list = Object.values(entries);
    if (list.length === 0) return;
    if (!reason.trim()) {
      toast.error('Alasan koreksi wajib diisi.');
      return;
    }
    const needNote = list.filter((x) => x.status !== 'hadir' && !(x.note || '').trim());
    if (needNote.length) {
      toast.error(`Keterangan wajib untuk: ${needNote.slice(0, 3).map((n) => n.name).join(', ')}${needNote.length > 3 ? '...' : ''}`);
      return;
    }
    setBusy(true);
    try {
      await apiSend(`/api/admin/absensi-kamar/${detail.id}/koreksi`, { entries: list, reason: reason.trim() });
      toast.success('Absensi kamar dikoreksi. Revisi tersimpan dalam riwayat.');
      setEditOpen(false);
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
      <PageHeader title="Absensi Kamar" desc="Rekap kehadiran santri setiap kamar yang dikirim musyrif" />

      <div className="filter-bar">
        <div className="filter-grid" style={{ flex: 1 }}>
          <Field label="Dari tanggal">
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="Sampai tanggal">
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Kamar">
          <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} style={{ minWidth: 180 }}>
            <option value="">Semua kamar</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <button type="button" className="btn btn-outline" onClick={() => void load()}>Terapkan</button>
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : shown.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada catatan absensi kamar pada rentang/filter ini." icon="clipboard" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Kamar</th>
                <th>Musyrif</th>
                <th>Hadir</th>
                <th>Izin</th>
                <th>Sakit</th>
                <th>Tidak Hadir</th>
                <th>Revisi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td><strong>{r.roomName}</strong></td>
                  <td>{r.musyrifName}</td>
                  <td>{r.summary.hadir}</td>
                  <td>{r.summary.izin}</td>
                  <td>{r.summary.sakit}</td>
                  <td>{r.summary.tidakHadir}</td>
                  <td>{r.revisions?.length ? `${r.revisions.length}x` : '-'}</td>
                  <td>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => openDetail(r)}>Detail</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(detail) && !editOpen} title={`Absensi ${detail?.roomName || ''} - ${detail ? fmtDate(detail.date) : ''}`} onClose={() => setDetail(null)} wide>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Kamar', value: detail.roomName },
                { label: 'Tanggal', value: fmtDate(detail.date) },
                { label: 'Dikirim oleh', value: detail.musyrifName },
                { label: 'Rekap', value: `${detail.summary.hadir} hadir • ${detail.summary.izin} izin • ${detail.summary.sakit} sakit • ${detail.summary.tidakHadir} tidak hadir` }
              ]}
            />
            <div className="table-wrap mt-16">
              <table>
                <thead>
                  <tr><th>Santri</th><th>NIS</th><th>Status</th><th>Keterangan</th></tr>
                </thead>
                <tbody>
                  {detail.entries.map((e) => (
                    <tr key={e.studentId}>
                      <td><strong>{e.name}</strong></td>
                      <td className="mono">{e.nis || '-'}</td>
                      <td><Badge status={e.status} /></td>
                      <td>{e.status === 'hadir' ? '-' : e.note || <span className="muted">(kosong)</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {detail.revisions?.length ? (
              <>
                <h3 className="mt-16">Riwayat Revisi ({detail.revisions.length})</h3>
                <ul className="history-list mt-8">
                  {detail.revisions.map((rev, i) => (
                    <li key={i} className="history-item">
                      <div className="history-head">
                        <strong style={{ fontSize: '0.84rem' }}>{rev.byName}</strong>
                        <span className="history-meta">{rev.atStr || '-'}</span>
                      </div>
                      <p className="history-reason">Alasan: {rev.reason}</p>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <div className="modal-foot">
              <button type="button" className="btn btn-primary" onClick={() => openEdit(detail)}>
                <Icon name="edit" size={16} /> Koreksi Absensi
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={editOpen} title={`Koreksi Absensi - ${detail?.roomName || ''}`} onClose={() => setEditOpen(false)} wide>
        {detailLoading ? (
          <div className="loading-page"><Spinner /></div>
        ) : (
          <form onSubmit={submitCorrection} className="stack">
            <Alert tone="warn" title="Koreksi administrator">
              Perubahan akan memperbarui catatan utama tanggal {detail ? fmtDate(detail.date) : ''} dan menyimpan salinan
              sebelumnya ke riwayat revisi.
            </Alert>
            <AttendanceEditor students={Object.values(entries).map((e) => ({ id: e.studentId, nis: e.nis, fullName: e.name }))} entries={entries} onChange={setEntries} />
            <Field label="Alasan Koreksi" required>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wajib diisi, contoh: santri X tercatat hadir namun ternyata izin" />
            </Field>
            <div className="modal-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Koreksi'}</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
