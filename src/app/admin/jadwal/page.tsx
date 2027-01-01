'use client';

// ============================================================
// Jadwal Jaga: dibuat & diatur sepenuhnya oleh administrator.
// Setiap perubahan menyimpan jadwal sebelumnya + terbaru dalam
// riwayat; musyrif melihat pemberitahuan perubahan.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Modal, Field, Badge, Confirm, Spinner, Alert, KeyVal } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { ScheduleHistoryList } from '@/components/ScheduleHistory';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs, orderBy } from 'firebase/firestore';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { jakartaDateString, addDaysStr, fmtDate } from '@/lib/jam';
import type { DutySchedule, MusyrifProfile } from '@/lib/types';

interface ScheduleForm {
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  musyrifId: string;
  toleranceMinutes: string;
  notes: string;
}
const EMPTY_SCH: ScheduleForm = { name: '', date: '', startTime: '', endTime: '', musyrifId: '', toleranceMinutes: '', notes: '' };

export default function JadwalPage() {
  const toast = useToast();
  const [schedules, setSchedules] = useState<(DutySchedule & { id: string })[]>([]);
  const [musyrifList, setMusyrifList] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);

  const [fromDate, setFromDate] = useState(addDaysStr(jakartaDateString(), -14));
  const [toDate, setToDate] = useState(addDaysStr(jakartaDateString(), 30));
  const [musyrifFilter, setMusyrifFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [expandId, setExpandId] = useState<string | null>(null);
  const [detail, setDetail] = useState<(DutySchedule & { id: string }) | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [selected, setSelected] = useState<(DutySchedule & { id: string }) | null>(null);
  const [form, setForm] = useState<ScheduleForm>(EMPTY_SCH);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const { db } = getFirebase();
      const [schedulesSnap, musyrif] = await Promise.all([
        musyrifFilter
          ? getDocs(query(collection(db, 'duty_schedules'), where('musyrifId', '==', musyrifFilter), limit(300)))
          : getDocs(query(collection(db, 'duty_schedules'), where('date', '>=', fromDate), where('date', '<=', toDate), limit(300))),
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500)
      ]);
      setSchedules(sortByField(schedulesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[], 'date', 'desc'));
      setMusyrifList(musyrif.filter((m) => m.status === 'aktif').sort((a, b) => a.fullName.localeCompare(b.fullName)));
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
      schedules.filter((s) => {
        if (statusFilter !== 'semua' && s.status !== statusFilter) return false;
        if (!musyrifFilter && (s.date < fromDate || s.date > toDate)) return false;
        return true;
      }),
    [schedules, statusFilter, fromDate, toDate, musyrifFilter]
  );

  const crossesMidnightPreview = form.startTime && form.endTime && form.endTime <= form.startTime;

  function openEdit(s: DutySchedule & { id: string }) {
    setSelected(s);
    setForm({
      name: s.name,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      musyrifId: s.musyrifId,
      toleranceMinutes: String(s.toleranceMinutes ?? ''),
      notes: s.notes || ''
    });
    setError(null);
    setEditOpen(true);
  }

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.date || !form.startTime || !form.endTime || !form.musyrifId) {
      return setError('Lengkapi nama jadwal, tanggal, jam mulai/selesai, dan musyrif.');
    }
    setBusy(true);
    try {
      await apiSend('/api/admin/jadwal', { ...form, toleranceMinutes: form.toleranceMinutes === '' ? undefined : Number(form.toleranceMinutes) });
      toast.success('Jadwal jaga dibuat. Musyrif dapat melihat jadwal terbaru di aplikasinya.');
      setAddOpen(false);
      setForm(EMPTY_SCH);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/jadwal/${selected.id}`, { action: 'update', ...form, toleranceMinutes: form.toleranceMinutes === '' ? undefined : Number(form.toleranceMinutes) }, 'PATCH');
      toast.success('Jadwal diubah. Riwayat perubahan tersimpan dan musyrif akan melihat pemberitahuan.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/jadwal/${selected.id}`, { action: 'cancel', reason: cancelReason.trim() }, 'PATCH');
      toast.success('Jadwal dibatalkan.');
      setCancelOpen(false);
      setCancelReason('');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reactivate(s: DutySchedule & { id: string }) {
    setBusy(true);
    try {
      await apiSend(`/api/admin/jadwal/${s.id}`, { action: 'reactivate' }, 'PATCH');
      toast.success('Jadwal diaktifkan kembali.');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Jadwal Jaga"
        desc="Hanya administrator yang dapat membuat dan mengubah jadwal jaga"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setForm(EMPTY_SCH); setError(null); setAddOpen(true); }}>
            <Icon name="plus" size={18} /> Buat Jadwal
          </button>
        }
      />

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
            <option value="aktif">Aktif</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </Field>
        <button type="button" className="btn btn-outline" onClick={() => void load()}>Terapkan</button>
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : shown.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada jadwal jaga pada rentang ini. Buat jadwal untuk musyrif Anda." icon="calendar" />
      ) : (
        <div className="list">
          {shown.map((s) => (
            <div key={s.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{s.name}</span>
                  <span className="list-row-sub">
                    {fmtDate(s.date)} • {s.startTime} - {s.endTime} ({s.crossesMidnight ? 'melewati tengah malam' : 'hari yang sama'})
                  </span>
                  <span className="list-row-sub">
                    Musyrif: {s.musyrifName} • Toleransi: {s.toleranceMinutes} menit
                  </span>
                  <span className="list-row-sub">
                    Dibuat oleh {s.createdByName || '-'}{s.history?.length ? ` • telah diubah ${s.history.length}x` : ''}
                  </span>
                </div>
                <Badge status={s.status} />
              </div>
              <div className="list-row-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetail(s)}>Detail & Riwayat</button>
                {s.status === 'aktif' ? (
                  <>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(s)}>
                      <Icon name="edit" size={15} /> Ubah
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => { setSelected(s); setCancelReason(''); setCancelOpen(true); }}>
                      Batalkan
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-success btn-sm" disabled={busy} onClick={() => reactivate(s)}>Aktifkan Kembali</button>
                )}
              </div>
              {expandId === s.id ? (
                <div className="mt-8">
                  <ScheduleHistoryList history={s.history || []} />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Modal open={addOpen} title="Buat Jadwal Jaga" onClose={() => setAddOpen(false)}>
        <form onSubmit={submitAdd} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Nama / Identitas Jadwal" required>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: Jaga Malam Ramadan Hari ke-3" />
          </Field>
          <div className="form-grid">
            <Field label="Tanggal Jaga" required>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Musyrif yang Bertugas" required>
              <select value={form.musyrifId} onChange={(e) => setForm({ ...form, musyrifId: e.target.value })}>
                <option value="">- Pilih musyrif -</option>
                {musyrifList.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Jam Mulai" required>
              <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </Field>
            <Field label="Jam Selesai" required hint={crossesMidnightPreview ? 'Jadwal melewati tengah malam - selesai pada hari berikutnya' : undefined}>
              <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </Field>
          </div>
          {crossesMidnightPreview ? <Alert tone="info" title="Jadwal melewati tengah malam">Sistem akan menghitung rentang waktu secara benar (contoh: 20:00 - 05:00 berakhir keesokan hari).</Alert> : null}
          <div className="form-grid">
            <Field label="Toleransi Keterlambatan (menit)" hint="Kosongkan untuk memakai nilai default pengaturan">
              <input type="number" min={0} max={180} value={form.toleranceMinutes} onChange={(e) => setForm({ ...form, toleranceMinutes: e.target.value })} placeholder="Contoh: 5" />
            </Field>
            <Field label="Catatan" hint="Opsional">
              <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Buat Jadwal'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} title="Ubah Jadwal Jaga" onClose={() => setEditOpen(false)}>
        <form onSubmit={submitEdit} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Nama / Identitas Jadwal" required>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <div className="form-grid">
            <Field label="Tanggal Jaga" required>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Musyrif yang Bertugas" required>
              <select value={form.musyrifId} onChange={(e) => setForm({ ...form, musyrifId: e.target.value })}>
                <option value="">- Pilih musyrif -</option>
                {musyrifList.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Jam Mulai" required>
              <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </Field>
            <Field label="Jam Selesai" required>
              <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Toleransi Keterlambatan (menit)">
              <input type="number" min={0} max={180} value={form.toleranceMinutes} onChange={(e) => setForm({ ...form, toleranceMinutes: e.target.value })} />
            </Field>
            <Field label="Catatan">
              <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <Alert tone="info" title="Musyrif akan diberi tahu">
            Perubahan tersimpan dalam riwayat jadwal (sebelumnya & terbaru) dan musyrif melihat pemberitahuan perubahan di aplikasinya.
          </Alert>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={cancelOpen} title={`Batalkan Jadwal - ${selected?.name || ''}`} onClose={() => setCancelOpen(false)}>
        <form onSubmit={cancelSchedule} className="stack">
          <Field label="Keterangan pembatalan" hint="Opsional">
            <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setCancelOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? 'Memproses...' : 'Batalkan Jadwal'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} title={`Detail Jadwal`} onClose={() => setDetail(null)} wide>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Nama jadwal', value: detail.name },
                { label: 'Tanggal', value: fmtDate(detail.date) },
                { label: 'Jam jaga', value: `${detail.startTime} - ${detail.endTime}${detail.crossesMidnight ? ' (melewati tengah malam)' : ''}` },
                { label: 'Musyrif', value: detail.musyrifName },
                { label: 'Toleransi keterlambatan', value: `${detail.toleranceMinutes} menit` },
                { label: 'Status', value: <Badge status={detail.status} /> },
                { label: 'Catatan', value: detail.notes || '-' },
                { label: 'Administrator pembuat', value: detail.createdByName || '-' }
              ]}
            />
            <h3 className="mt-16 mb-16">Riwayat Perubahan</h3>
            <ScheduleHistoryList history={detail.history || []} />
          </>
        ) : null}
      </Modal>
    </>
  );
}
