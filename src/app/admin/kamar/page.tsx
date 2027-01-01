'use client';

// ============================================================
// Data Kamar: tambah, ubah, penanggung jawab, nonaktif, hapus
// Setiap kamar hanya memiliki satu penanggung jawab aktif.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Modal, Field, Badge, Confirm, Spinner, Alert, KeyVal } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import type { Room, MusyrifProfile, Student } from '@/lib/types';

interface RoomForm { name: string; location: string; notes: string }
const EMPTY_ROOM: RoomForm = { name: '', location: '', notes: '' };

export default function KamarPage() {
  const toast = useToast();
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [profiles, setProfiles] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [students, setStudents] = useState<(Student & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [detail, setDetail] = useState<(Room & { id: string }) | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [form, setForm] = useState<RoomForm>(EMPTY_ROOM);
  const [selectedRoom, setSelectedRoom] = useState<(Room & { id: string }) | null>(null);
  const [managerUid, setManagerUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [r, p, s] = await Promise.all([
        listAll<Room & { id: string }>('rooms', 300),
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500),
        listAll<Student & { id: string }>('students', 2000)
      ]);
      setRooms(sortByField(r, 'name', 'asc'));
      setProfiles(p.filter((x) => x.status === 'aktif'));
      setStudents(s);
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
    return rooms.filter((r) => !q || r.name.toLowerCase().includes(q));
  }, [rooms, search]);

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError('Nama kamar wajib diisi.');
    setBusy(true);
    try {
      await apiSend('/api/admin/kamar', form);
      toast.success(`Kamar "${form.name}" ditambahkan.`);
      setAddOpen(false);
      setForm(EMPTY_ROOM);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/kamar/${selectedRoom.id}`, { action: 'update', ...form }, 'PATCH');
      toast.success('Data kamar diperbarui.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitManager(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/kamar/${selectedRoom.id}`, { action: 'set-manager', managerUid: managerUid || null }, 'PATCH');
      toast.success(managerUid ? 'Penanggung jawab kamar ditetapkan.' : 'Penanggung jawab dilepas.');
      setManagerOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function setRoomStatus(room: Room & { id: string }, status: 'aktif' | 'nonaktif') {
    setBusy(true);
    try {
      await apiSend(`/api/admin/kamar/${room.id}`, { action: status === 'aktif' ? 'activate' : 'deactivate' }, 'PATCH');
      toast.success(status === 'aktif' ? 'Kamar diaktifkan.' : 'Kamar dinonaktifkan.');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteRoom() {
    if (!selectedRoom) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/kamar/${selectedRoom.id}`, {}, 'DELETE');
      toast.success('Kamar dihapus.');
      setConfirmDel(false);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
      setConfirmDel(false);
    } finally {
      setBusy(false);
    }
  }

  const aktifMusyrif = profiles; // sudah difilter aktif

  return (
    <>
      <PageHeader
        title="Data Kamar"
        desc="Kelola kamar santri dan penanggung jawabnya"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setForm(EMPTY_ROOM); setError(null); setAddOpen(true); }}>
            <Icon name="plus" size={18} /> Tambah Kamar
          </button>
        }
      />

      <div className="filter-bar">
        <input type="text" placeholder="Cari nama kamar..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : filtered.length === 0 ? (
        <Empty title="Belum ada data" desc="Belum ada kamar terdaftar. Tambahkan kamar untuk mulai mengelola santri." icon="door" />
      ) : (
        <div className="list">
          {filtered.map((r) => (
            <div key={r.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{r.name}</span>
                  <span className="list-row-sub">
                    PJ: {r.roomManagerName || 'belum ditetapkan'} • {r.studentCount} santri aktif
                    {r.location ? ` • ${r.location}` : ''}
                  </span>
                </div>
                <Badge status={r.status} />
              </div>
              <div className="list-row-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetail(r)}>Detail</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSelectedRoom(r); setManagerUid(r.roomManagerId || ''); setManagerOpen(true); }}>
                  <Icon name="user" size={15} /> Penanggung Jawab
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSelectedRoom(r); setForm({ name: r.name, location: r.location || '', notes: r.notes || '' }); setEditOpen(true); }}>
                  <Icon name="edit" size={15} /> Ubah
                </button>
                {r.status === 'aktif' ? (
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => setRoomStatus(r, 'nonaktif')}>Nonaktifkan</button>
                ) : (
                  <button type="button" className="btn btn-success btn-sm" disabled={busy} onClick={() => setRoomStatus(r, 'aktif')}>Aktifkan</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={addOpen} title="Tambah Kamar" onClose={() => setAddOpen(false)}>
        <form onSubmit={submitAdd} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Nama Kamar" required>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: Kamar 3 - Lantai 1" />
          </Field>
          <Field label="Lokasi / Bangunan" hint="Opsional">
            <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
          <Field label="Keterangan" hint="Opsional">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} title="Ubah Kamar" onClose={() => setEditOpen(false)}>
        <form onSubmit={submitEdit} className="stack">
          <Field label="Nama Kamar" required>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Lokasi / Bangunan" hint="Opsional">
            <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
          <Field label="Keterangan" hint="Opsional">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={managerOpen} title={`Penanggung Jawab - ${selectedRoom?.name || ''}`} onClose={() => setManagerOpen(false)}>
        <form onSubmit={submitManager} className="stack">
          <Field label="Musyrif Penanggung Jawab">
            <select value={managerUid} onChange={(e) => setManagerUid(e.target.value)}>
              <option value="">- Tanpa penanggung jawab -</option>
              {aktifMusyrif.map((m) => (
                <option key={m.id} value={m.id}>{m.fullName}</option>
              ))}
            </select>
          </Field>
          <p className="muted small">Setiap kamar hanya memiliki satu musyrif penanggung jawab aktif. Penetapan ulang akan menggantikan penanggung jawab sebelumnya dan tercatat dalam riwayat aktivitas.</p>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setManagerOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} title={`Detail ${detail?.name || ''}`} onClose={() => setDetail(null)}>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Nama kamar', value: detail.name },
                { label: 'Lokasi', value: detail.location || '-' },
                { label: 'Keterangan', value: detail.notes || '-' },
                { label: 'Penanggung jawab', value: detail.roomManagerName || 'belum ditetapkan' },
                { label: 'Jumlah santri aktif', value: detail.studentCount },
                { label: 'Status', value: <Badge status={detail.status} /> }
              ]}
            />
            <div className="modal-foot">
              {detail.status === 'nonaktif' && detail.studentCount === 0 ? (
                <button type="button" className="btn btn-danger" onClick={() => setConfirmDel(true)} disabled={busy}>
                  <Icon name="trash" size={16} /> Hapus Kamar
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </Modal>

      <Confirm
        open={confirmDel}
        title="Hapus Kamar?"
        message={`Kamar "${selectedRoom?.name}" akan dihapus permanen. Hanya kamar tanpa keterkaitan data yang dapat dihapus; jika terdapat riwayat data, gunakan nonaktifkan.`}
        confirmLabel="Hapus"
        danger
        busy={busy}
        onConfirm={deleteRoom}
        onCancel={() => setConfirmDel(false)}
      />
    </>
  );
}
