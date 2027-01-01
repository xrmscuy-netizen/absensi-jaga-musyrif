'use client';

// ============================================================
// Data Musyrif: daftar, tambah, ubah, aktif/nonaktif, reset sandi
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader, Empty, Modal, Field, Badge, Confirm, Spinner, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { fmtDateOnly } from '@/lib/jam';
import type { MusyrifProfile, Room } from '@/lib/types';

interface MusyrifForm {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  gender: '' | 'L' | 'P';
  address: string;
  roomIds: string[];
}

const EMPTY_FORM: MusyrifForm = { fullName: '', email: '', password: '', phone: '', gender: '', address: '', roomIds: [] };

export default function MusyrifPage() {
  const toast = useToast();
  const [profiles, setProfiles] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{ open: boolean; profile: MusyrifProfile & { id: string } | null }>({ open: false, profile: null });
  const [form, setForm] = useState<MusyrifForm>(EMPTY_FORM);
  const [resetPass, setResetPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [p, r] = await Promise.all([
        listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500),
        listAll<Room & { id: string }>('rooms', 300)
      ]);
      setProfiles(sortByField(p, 'fullName', 'asc'));
      setRooms(r);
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
    return profiles.filter((p) => {
      if (statusFilter !== 'semua' && p.status !== statusFilter) return false;
      if (!q) return true;
      return p.fullName.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || (p.phone || '').includes(q);
    });
  }, [profiles, search, statusFilter]);

  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name || '?';
  const activeRooms = rooms.filter((r) => r.status === 'aktif' && !r.roomManagerId);

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim() || !form.email.trim()) return setError('Nama dan email wajib diisi.');
    if (form.password.length < 8) return setError('Kata sandi minimal 8 karakter.');
    setBusy(true);
    try {
      await apiSend('/api/admin/musyrif', { ...form, password: form.password });
      toast.success(`Musyrif "${form.fullName}" berhasil ditambahkan.`);
      setAddOpen(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmState.profile) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/musyrif/${confirmState.profile.id}`, { action: 'update', fullName: form.fullName, phone: form.phone, gender: form.gender, address: form.address }, 'PATCH');
      toast.success('Data musyrif diperbarui.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmState.profile) return;
    if (resetPass.length < 8) return setError('Kata sandi minimal 8 karakter.');
    setBusy(true);
    try {
      await apiSend(`/api/admin/musyrif/${confirmState.profile.id}`, { action: 'reset-password', password: resetPass }, 'PATCH');
      toast.success('Kata sandi berhasil direset.');
      setResetOpen(false);
      setResetPass('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(p: MusyrifProfile & { id: string }) {
    setBusy(true);
    try {
      await apiSend(`/api/admin/musyrif/${p.id}`, { action: p.status === 'aktif' ? 'deactivate' : 'activate' }, 'PATCH');
      toast.success(p.status === 'aktif' ? 'Akun dinonaktifkan.' : 'Akun diaktifkan kembali.');
      setConfirmState({ open: false, profile: null });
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
        title="Data Musyrif"
        desc="Kelola data dan status akun musyrif"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setForm(EMPTY_FORM); setError(null); setAddOpen(true); }}>
            <Icon name="plus" size={18} /> Tambah Musyrif
          </button>
        }
      />

      <div className="filter-bar">
        <input type="text" placeholder="Cari nama, email, atau telepon..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        <div className="chip-row" style={{ marginBottom: 0 }}>
          {['semua', 'aktif', 'menunggu', 'ditolak', 'nonaktif'].map((s) => (
            <button key={s} type="button" className={`chip${statusFilter === s ? ' chip-active' : ''}`} onClick={() => setStatusFilter(s)}>
              {s === 'semua' ? 'Semua' : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : filtered.length === 0 ? (
        <Empty title="Belum ada data" desc={profiles.length === 0 ? 'Belum ada musyrif terdaftar. Tambahkan atau tunggu pendaftaran mandiri.' : 'Tidak ada yang cocok dengan pencarian/filter.'} icon="users" />
      ) : (
        <div className="list">
          {filtered.map((p) => (
            <div key={p.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{p.fullName}</span>
                  <span className="list-row-sub">
                    {p.email}
                    {p.phone ? ` • ${p.phone}` : ''}
                  </span>
                  <span className="list-row-sub">
                    Kamar: {p.managedRoomIds?.length ? p.managedRoomIds.map(roomName).join(', ') : 'belum ada'}
                  </span>
                  <span className="list-row-sub">Terdaftar: {fmtDateOnly(p.registeredAt as never) || '-'}</span>
                </div>
                <Badge status={p.status} />
              </div>
              <div className="list-row-actions">
                <Link href={`/admin/musyrif/${p.id}`} className="btn btn-outline btn-sm">Detail</Link>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                  setConfirmState({ open: false, profile: p });
                  setForm({ ...EMPTY_FORM, fullName: p.fullName, phone: p.phone || '', gender: (p.gender as '' | 'L' | 'P') || '', address: p.address || '', email: p.email, roomIds: p.managedRoomIds || [] });
                  setEditOpen(true);
                }}>
                  <Icon name="edit" size={15} /> Ubah
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setConfirmState({ open: false, profile: p }); setResetPass(''); setError(null); setResetOpen(true); }}>
                  <Icon name="lock" size={15} /> Reset Sandi
                </button>
                {p.status === 'aktif' ? (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmState({ open: true, profile: p })}>
                    Nonaktifkan
                  </button>
                ) : p.status === 'nonaktif' ? (
                  <button type="button" className="btn btn-success btn-sm" onClick={() => toggleActive(p)}>Aktifkan Kembali</button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={addOpen} title="Tambah Musyrif" onClose={() => setAddOpen(false)}>
        <form onSubmit={submitAdd} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Nama Lengkap" required>
            <input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="Email" required>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Kata Sandi Awal" required hint="Minimal 8 karakter. Sampaikan langsung kepada musyrif.">
            <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="off" />
          </Field>
          <div className="form-grid">
            <Field label="Nomor Telepon">
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Jenis Kelamin" hint="Opsional">
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as '' | 'L' | 'P' })}>
                <option value="">- Pilih (opsional) -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </Field>
          </div>
          <Field label="Alamat / Informasi Tambahan" hint="Opsional">
            <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label="Kamar Tanggung Jawab" hint="Hanya kamar yang belum memiliki penanggung jawab aktif">
            {activeRooms.length === 0 ? (
              <p className="muted small">Tidak ada kamar aktif tanpa penanggung jawab. Kamar dapat ditetapkan nanti melalui menu Data Kamar.</p>
            ) : (
              <div className="chip-row" style={{ marginBottom: 0 }}>
                {activeRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`chip${form.roomIds.includes(r.id) ? ' chip-active' : ''}`}
                    onClick={() =>
                      setForm((f) => ({ ...f, roomIds: f.roomIds.includes(r.id) ? f.roomIds.filter((x) => x !== r.id) : [...f.roomIds, r.id] }))
                    }
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            )}
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} title="Ubah Data Musyrif" onClose={() => setEditOpen(false)}>
        <form onSubmit={submitEdit} className="stack">
          <Field label="Nama Lengkap" required>
            <input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <div className="form-grid">
            <Field label="Nomor Telepon">
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Jenis Kelamin">
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as '' | 'L' | 'P' })}>
                <option value="">- Pilih (opsional) -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </Field>
          </div>
          <Field label="Alamat / Informasi Tambahan">
            <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={resetOpen} title={`Reset Kata Sandi - ${confirmState.profile?.fullName || ''}`} onClose={() => setResetOpen(false)}>
        <form onSubmit={submitReset} className="stack">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Kata Sandi Baru" required hint="Minimal 8 karakter. Sampaikan langsung kepada musyrif.">
            <input type="text" value={resetPass} onChange={(e) => setResetPass(e.target.value)} autoComplete="off" />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setResetOpen(false)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Memproses...' : 'Reset'}</button>
          </div>
        </form>
      </Modal>

      <Confirm
        open={confirmState.open}
        title="Nonaktifkan Akun?"
        message={`Akun "${confirmState.profile?.fullName}" akan dinonaktifkan dan tidak dapat mengakses aplikasi. Kamar tanggung jawabnya juga akan dilepas.`}
        confirmLabel="Nonaktifkan"
        danger
        busy={busy}
        onConfirm={() => confirmState.profile && toggleActive(confirmState.profile)}
        onCancel={() => setConfirmState({ open: false, profile: null })}
      />
    </>
  );
}
