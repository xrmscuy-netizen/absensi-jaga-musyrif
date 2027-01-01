'use client';

// ============================================================
// Usulan Santri (musyrif): ajukan penambahan santri baru.
// Masuk data resmi HANYA setelah disetujui administrator.
// ============================================================

import React, { useEffect, useState } from 'react';
import { PageHeader, Empty, Badge, Spinner, Field, Alert } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { apiSend } from '@/lib/client/api';
import { useFormDraft } from '@/lib/client/hooks';
import { listAll, sortByField } from '@/lib/client/fs';
import { fmtDateOnly } from '@/lib/jam';
import { useAuth } from '@/context/AuthContext';
import type { StudentProposal, Room } from '@/lib/types';

interface UsulanForm {
  fullName: string;
  nis: string;
  formalClass: string;
  madrasahClass: string;
  targetRoomId: string;
  notes: string;
}
const EMPTY: UsulanForm = { fullName: '', nis: '', formalClass: '', madrasahClass: '', targetRoomId: '', notes: '' };

export default function UsulanMusyrifPage() {
  const toast = useToast();
  const { profile } = useAuth();
  const { draft, loaded } = useFormDraft<UsulanForm>('usulan-santri');
  const [form, setForm] = useState<UsulanForm>(EMPTY);
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [proposals, setProposals] = useState<(StudentProposal & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loaded && draft) setForm((f) => ({ ...f, ...draft }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  useEffect(() => {
    if (loaded) {
      try {
        localStorage.setItem('ajm-draft-usulan-santri', JSON.stringify(form));
      } catch {
        /* abaikan */
      }
    }
  }, [form, loaded]);

  useEffect(() => {
    void (async () => {
      try {
        const [r, p] = await Promise.all([
          listAll<Room & { id: string }>('rooms', 300),
          listAll<StudentProposal & { id: string }>('student_proposals', 300)
        ]);
        const uid = (await import('@/lib/firebase')).getFirebase().auth.currentUser?.uid || '';
        setRooms(sortByField(r, 'name', 'asc'));
        setProposals(p.filter((x) => x.proposedBy === uid));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const managedRooms = rooms.filter((r) => r.status === 'aktif' && (profile?.managedRoomIds || []).includes(r.id));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError('Nama santri wajib diisi.');
    if (!form.targetRoomId) return setError('Kamar tujuan wajib dipilih.');
    setBusy(true);
    try {
      await apiSend('/api/musyrif/usulan', form);
      toast.success('Usulan terkirim dan menunggu persetujuan administrator.');
      setForm(EMPTY);
      try {
        localStorage.removeItem('ajm-draft-usulan-santri');
      } catch {
        /* abaikan */
      }
      void (async () => {
        const { listAll: la, sortByField: sb } = await import('@/lib/client/fs');
        const p = await la<StudentProposal & { id: string }>('student_proposals', 300);
        const uid = (await import('@/lib/firebase')).getFirebase().auth.currentUser?.uid || '';
        setProposals(sb(p.filter((x) => x.proposedBy === uid), 'fullName', 'asc'));
      })();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Usulan Santri" desc="Ajukan penambahan santri baru - menunggu persetujuan administrator" />

      <div className="card">
        <div className="card-title"><h2><Icon name="file-plus" size={18} /> Formulir Usulan</h2></div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <form onSubmit={submit} className="stack">
          <div className="form-grid">
            <Field label="Nama Santri" required>
              <input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
            <Field label="NIS" hint="Kosongkan bila belum tersedia">
              <input type="text" inputMode="numeric" value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Kelas Formal">
              <input type="text" value={form.formalClass} onChange={(e) => setForm({ ...form, formalClass: e.target.value })} placeholder="Contoh: VII B" />
            </Field>
            <Field label="Kelas Madrasah Diniyah">
              <input type="text" value={form.madrasahClass} onChange={(e) => setForm({ ...form, madrasahClass: e.target.value })} placeholder="Contoh: MD 2 Wustha" />
            </Field>
          </div>
          <Field label="Kamar Tujuan" required hint="Kamar yang menjadi tanggung jawab Anda">
            <select value={form.targetRoomId} onChange={(e) => setForm({ ...form, targetRoomId: e.target.value })}>
              <option value="">- Pilih kamar -</option>
              {managedRooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Keterangan Tambahan" hint="Opsional">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Contoh: santri baru asal MTs X, sudah wali kelas..." />
          </Field>
          <p className="muted small">Isian tersimpan otomatis sebagai draf di perangkat ini hingga berhasil dikirim.</p>
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? <Spinner size={18} /> : <Icon name="file-plus" size={18} />} Kirim Usulan
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-title"><h2><Icon name="history" size={18} /> Usulan Saya</h2></div>
        {loading ? (
          <div className="loading-page"><Spinner /></div>
        ) : proposals.length === 0 ? (
          <Empty title="Belum ada data" desc="Usulan yang Anda kirim akan tampil di sini beserta statusnya." icon="file-plus" />
        ) : (
          <div className="list">
            {proposals.map((p) => (
              <div key={p.id} className="list-row">
                <div className="list-row-head">
                  <div>
                    <span className="list-row-title">{p.fullName}</span>
                    <span className="list-row-sub">Kamar {p.targetRoomName} • dikirim {fmtDateOnly(p.createdAt as never) || '-'}</span>
                    {p.rejectionReason ? <span className="list-row-sub">Alasan penolakan: {p.rejectionReason}</span> : null}
                    {p.status === 'disetujui' ? <span className="list-row-sub">Santri telah dimasukkan ke data resmi oleh administrator.</span> : null}
                  </div>
                  <Badge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
