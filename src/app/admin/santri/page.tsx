'use client';

// ============================================================
// Data Santri: tambah, ubah, pindah kamar, nonaktif/aktif,
// pencarian & filter, serta impor massal Excel/CSV.
// ============================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader, Empty, Modal, Field, Badge, Spinner, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend, apiUpload } from '@/lib/client/api';
import type { Student, Room } from '@/lib/types';

interface StudentForm {
  nis: string;
  fullName: string;
  gender: '' | 'L' | 'P';
  roomId: string;
  formalClass: string;
  madrasahClass: string;
  notes: string;
}
const EMPTY_STUDENT: StudentForm = { nis: '', fullName: '', gender: '', roomId: '', formalClass: '', madrasahClass: '', notes: '' };

interface ImportResult {
  created: number;
  failed: { row: number; reason: string }[];
  message?: string;
}

export default function SantriPage() {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [students, setStudents] = useState<(Student & { id: string })[]>([]);
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('aktif');

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [selected, setSelected] = useState<(Student & { id: string }) | null>(null);
  const [form, setForm] = useState<StudentForm>(EMPTY_STUDENT);
  const [moveRoom, setMoveRoom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([
        listAll<Student & { id: string }>('students', 2000),
        listAll<Room & { id: string }>('rooms', 300)
      ]);
      setStudents(sortByField(s, 'fullName', 'asc'));
      setRooms(sortByField(r, 'name', 'asc'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (roomFilter && s.roomId !== roomFilter) return false;
      if (statusFilter !== 'semua' && s.status !== statusFilter) return false;
      if (!q) return true;
      return s.fullName.toLowerCase().includes(q) || (s.nis || '').includes(q);
    });
  }, [students, search, roomFilter, statusFilter]);

  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name || '?';
  const activeRooms = rooms.filter((r) => r.status === 'aktif');

  // Draf form tersimpan agar input bertahap tidak hilang
  useEffect(() => {
    try {
      const raw = localStorage.getItem('ajm-draft-santri');
      if (raw) setForm((f) => ({ ...f, ...JSON.parse(raw) }));
    } catch { /* abaikan */ }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('ajm-draft-santri', JSON.stringify(form));
    } catch { /* abaikan */ }
  }, [form]);

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError('Nama santri wajib diisi.');
    if (!form.roomId) return setError('Kamar wajib dipilih.');
    setBusy(true);
    try {
      await apiSend('/api/admin/santri', form);
      toast.success(`Santri "${form.fullName}" ditambahkan.`);
      setAddOpen(false);
      setForm(EMPTY_STUDENT);
      try { localStorage.removeItem('ajm-draft-santri'); } catch { /* abaikan */ }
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
      await apiSend(`/api/admin/santri/${selected.id}`, { action: 'update', ...form }, 'PATCH');
      toast.success('Data santri diperbarui.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMove(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !moveRoom) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/santri/${selected.id}`, { action: 'move', roomId: moveRoom }, 'PATCH');
      toast.success('Santri dipindahkan kamar.');
      setMoveOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(s: Student & { id: string }) {
    setBusy(true);
    try {
      await apiSend(`/api/admin/santri/${s.id}`, { action: s.status === 'aktif' ? 'deactivate' : 'activate' }, 'PATCH');
      toast.success(s.status === 'aktif' ? 'Data santri dinonaktifkan.' : 'Data santri diaktifkan kembali.');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    const csv = 'NIS,Nama Lengkap,Jenis Kelamin,Kamar,Kelas Formal,Kelas Madrasah Diniyah,Keterangan\n';
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'template-impor-santri.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function onImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiUpload<ImportResult>('/api/admin/santri/import', fd);
      setImportResult(res);
      toast.success(`${res.created} santri berhasil diimpor.`);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <>
      <PageHeader
        title="Data Santri"
        desc="Kelola data santri dan kaitkan dengan kamar"
        actions={
          <>
            <button type="button" className="btn btn-outline" onClick={downloadTemplate}>
              <Icon name="download" size={18} /> Template CSV
            </button>
            <label className="btn btn-outline" style={{ position: 'relative', overflow: 'hidden' }}>
              {importing ? <Spinner size={16} /> : <Icon name="report" size={18} />} Impor Excel/CSV
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={onImportFile} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} disabled={importing} />
            </label>
            <button type="button" className="btn btn-primary" onClick={() => { setForm(EMPTY_STUDENT); setError(null); setAddOpen(true); }}>
              <Icon name="plus" size={18} /> Tambah Santri
            </button>
          </>
        }
      />

      {importResult ? (
        <Alert tone={importResult.failed.length ? 'warn' : 'success'} title={`Impor selesai: ${importResult.created} santri ditambahkan`}>
          {importResult.failed.length ? (
            <>
              {importResult.failed.length} baris gagal:
              <ul style={{ marginTop: 4, paddingLeft: 18 }}>
                {importResult.failed.slice(0, 10).map((f, i) => (
                  <li key={i}>Baris {f.row}: {f.reason}</li>
                ))}
              </ul>
              {importResult.failed.length > 10 ? <span>...dan {importResult.failed.length - 10} lainnya.</span> : null}
            </>
          ) : (
            'Semua baris berhasil diimpor.'
          )}
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => setImportResult(null)}>Tutup</button>
        </Alert>
      ) : null}

      <div className="filter-bar">
        <input type="text" placeholder="Cari nama atau NIS..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="filter-grid">
          <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)}>
            <option value="">Semua Kamar</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="aktif">Santri Aktif</option>
            <option value="nonaktif">Santri Nonaktif</option>
            <option value="semua">Semua Status</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : filtered.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada santri sesuai filter. Tambahkan manual atau impor dari file Excel." icon="student" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>NIS</th>
                <th>Nama Santri</th>
                <th>Kamar</th>
                <th>Kelas Formal</th>
                <th>Kelas Madrasah</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 200).map((s) => (
                <tr key={s.id}>
                  <td className="mono">{s.nis || '-'}</td>
                  <td><strong>{s.fullName}</strong></td>
                  <td>{s.roomName}</td>
                  <td>{s.formalClass || '-'}</td>
                  <td>{s.madrasahClass || '-'}</td>
                  <td><Badge status={s.status} /></td>
                  <td>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                        setSelected(s);
                        setForm({ nis: s.nis || '', fullName: s.fullName, gender: (s.gender as '' | 'L' | 'P') || '', roomId: s.roomId, formalClass: s.formalClass || '', madrasahClass: s.madrasahClass || '', notes: s.notes || '' });
                        setEditOpen(true);
                      }}>
                        <Icon name="edit" size={15} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" title="Pindah kamar" onClick={() => { setSelected(s); setMoveRoom(s.roomId); setMoveOpen(true); }}>
                        <Icon name="door" size={15} />
                      </button>
                      <button type="button" className={`btn btn-sm ${s.status === 'aktif' ? 'btn-danger' : 'btn-success'}`} disabled={busy} onClick={() => toggleStatus(s)}>
                        {s.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > 200 ? <p className="muted small mt-8">Menampilkan 200 dari {filtered.length} santri. Gunakan filter untuk mempersempit.</p> : null}

      <Modal open={addOpen} title="Tambah Santri" onClose={() => setAddOpen(false)}>
        <form onSubmit={submitAdd} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="form-grid">
            <Field label="NIS" hint="Kosongkan bila belum ada">
              <input type="text" inputMode="numeric" value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} />
            </Field>
            <Field label="Nama Lengkap" required>
              <input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Jenis Kelamin" hint="Opsional">
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as '' | 'L' | 'P' })}>
                <option value="">- Pilih (opsional) -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </Field>
            <Field label="Kamar" required>
              <select value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })}>
                <option value="">- Pilih kamar -</option>
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Kelas Formal" hint="Opsional">
              <input type="text" value={form.formalClass} onChange={(e) => setForm({ ...form, formalClass: e.target.value })} placeholder="Contoh: VIII A" />
            </Field>
            <Field label="Kelas Madrasah Diniyah" hint="Opsional">
              <input type="text" value={form.madrasahClass} onChange={(e) => setForm({ ...form, madrasahClass: e.target.value })} placeholder="Contoh: MD 3 Ula" />
            </Field>
          </div>
          <Field label="Keterangan Tambahan" hint="Opsional">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <p className="muted small">Isian tersimpan otomatis sebagai draf di perangkat ini hingga berhasil disimpan.</p>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} title="Ubah Data Santri" onClose={() => setEditOpen(false)}>
        <form onSubmit={submitEdit} className="stack">
          <div className="form-grid">
            <Field label="NIS">
              <input type="text" value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} />
            </Field>
            <Field label="Nama Lengkap" required>
              <input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Jenis Kelamin">
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as '' | 'L' | 'P' })}>
                <option value="">- Pilih (opsional) -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </Field>
            <Field label="Kamar (pindah kamar melalui tombol di tabel)">
              <input type="text" value={roomName(form.roomId)} disabled />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Kelas Formal">
              <input type="text" value={form.formalClass} onChange={(e) => setForm({ ...form, formalClass: e.target.value })} />
            </Field>
            <Field label="Kelas Madrasah Diniyah">
              <input type="text" value={form.madrasahClass} onChange={(e) => setForm({ ...form, madrasahClass: e.target.value })} />
            </Field>
          </div>
          <Field label="Keterangan Tambahan">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={moveOpen} title={`Pindah Kamar - ${selected?.fullName || ''}`} onClose={() => setMoveOpen(false)}>
        <form onSubmit={submitMove} className="stack">
          <Field label="Kamar Tujuan" required>
            <select value={moveRoom} onChange={(e) => setMoveRoom(e.target.value)}>
              <option value="">- Pilih kamar -</option>
              {activeRooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setMoveOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Memproses...' : 'Pindahkan'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
